import { getGroupState, setGroupState } from '../groupStore.js';
import {
  isGroupAdmin,
  mentionedJids,
  quotedParticipant,
  phoneToJid
} from '../groupUtils.js';
import {
  isRatingEnabled,
  addPoints,
  resetPoints,
  getRatingSettings
} from '../ratingStore.js';

function mentionToken(jid) {
  return `@${jid.split('@')[0].split(':')[0]}`;
}

export default {
  id: 'warn',
  name: 'Предупреждения (варны)',
  description:
    'Варны с лимитом: ЛС, список, автоудаление. Снимают баллы рейтинга. Только админы.',
  category: 'Группы',
  defaultEnabled: true,
    needsBotAdmin: true,

  menu: [
    { cmd: 'варн (@user/ответ/номер) [причина]', desc: 'выдать предупреждение', admin: true },
    { cmd: 'варн лимит N', desc: 'установить лимит варнов', admin: true },
    { cmd: 'варны', desc: 'список предупреждённых', admin: true }
  ],

  async execute(ctx) {
    const {
      sock,
      bot,
      message,
      command,
      args,
      chatJid,
      senderJid,
      api,
      isGroup
    } = ctx;

    if (!isGroup || (command !== 'варн' && command !== 'варны')) return;

    if (!(await isGroupAdmin(sock, chatJid, senderJid))) {
      return api.reply(message, 'Это команда только для админов группы.');
    }

    const state = getGroupState(bot.id, chatJid);
    const limit = state.warnLimit || 3;

    if (command === 'варны') {
      const warns = state.warns || {};
      const rows = Object.entries(warns);

      if (rows.length === 0) {
        return api.reply(message, 'Предупреждений нет.');
      }

      const lines = rows.map(
        ([jid, w]) => `${mentionToken(jid)} — ${w.count}/${limit}`
      );

      return api.reply(message, `⚠️ *Варны:*\n${lines.join('\n')}`, {
        mentions: rows.map(([jid]) => jid)
      });
    }

    if (args[0] === 'лимит') {
      const value = Number(args[1]);

      if (!value || value < 1) {
        return api.reply(message, 'Пример: варн лимит 5');
      }

      setGroupState(bot.id, chatJid, { warnLimit: value });
      return api.reply(message, `✅ Лимит варнов: ${value}.`);
    }

    const target =
      mentionedJids(message)[0] ||
      quotedParticipant(message) ||
      phoneToJid(args[0]);

    if (!target) {
      return api.reply(
        message,
        'Отметь участника через @, ответь на сообщение или укажи номер.'
      );
    }

    const reason = (
      phoneToJid(args[0]) === target ? args.slice(1) : args
    ).join(' ');

    const warns = state.warns || {};
    const count = ((warns[target] || {}).count || 0) + 1;
    warns[target] = { count };

    setGroupState(bot.id, chatJid, { warns });

    let groupName = 'группе';

    try {
      const meta = await sock.groupMetadata(chatJid);
      groupName = meta.subject || groupName;
    } catch {}

    let ratingLine = '';

    if (isRatingEnabled(bot.id, chatJid)) {
      const settings = getRatingSettings(bot);
      const total = addPoints(
        bot.id,
        chatJid,
        target,
        -settings.warnPenalty
      );
      ratingLine = ` ⭐ Баллы: -${settings.warnPenalty} (всего ${total}).`;
    }

    await api.reply(
      message,
      `⚠️ ${mentionToken(target)} выдано предупреждение (${count}/${limit}).` +
        (reason ? ` Причина: ${reason}` : '') +
        ratingLine,
      { mentions: [target] }
    );

    try {
      await sock.sendMessage(target, {
        text:
          `В группе «${groupName}» вам выдано предупреждение.` +
          (reason ? ` Причина: ${reason}.` : '') +
          ` Лимит (${count}/${limit}).`
      });
    } catch {}

    if (count >= limit) {
      if (isRatingEnabled(bot.id, chatJid)) {
        resetPoints(bot.id, chatJid, target);
      }

      try {
        await sock.groupParticipantsUpdate(chatJid, [target], 'remove');
        await api.reply(
          message,
          `🚫 ${mentionToken(target)} удалён из группы: лимит варнов. Баллы обнулены.`,
          { mentions: [target] }
        );
      } catch {}
    }
  }
};