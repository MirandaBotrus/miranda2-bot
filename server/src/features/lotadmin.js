import { isGroupAdmin } from '../groupUtils.js';
import {
  getLotState,
  getLotByNum,
  closeLot,
  mutateLottery,
  renderLotTable,
  lotMentions
} from '../lotStore.js';

function mentionToken(jid) {
  return `@${jid.split('@')[0].split(':')[0]}`;
}

export default {
  id: 'lotadmin',
  name: 'Лотерея: админ лотов',
  description: '«лот 4 закрыть», «лот 3 номерок 2 бронь». Только админы.',
  category: 'Лотерея',
  defaultEnabled: true,

  menu: [
    { cmd: 'лот N закрыть', desc: 'закрыть лот вручную', admin: true },
    { cmd: 'лот N номерок S текст', desc: 'комментарий к номерку (бронь)', admin: true }
  ],

  async execute(ctx) {
    const { sock, bot, message, text, chatJid, senderJid, api, isGroup } = ctx;

    if (!isGroup) return;

    const closeMatch = /^(?:[#/!]\s*)?лот\s+(\d+)\s+закрыть/i.exec(
      (text || '').trim()
    );

    const commentMatch = /^(?:[#/!]\s*)?лот\s+(\d+)\s+номерок\s+(\d+)\s+(.+)$/i.exec(
      (text || '').trim()
    );

    if (!closeMatch && !commentMatch) return;

    if (!(await isGroupAdmin(sock, chatJid, senderJid))) {
      return api.reply(message, 'Это команда только для админов группы.');
    }

    if (closeMatch) {
      const state = getLotState(bot.id, chatJid);
      const lot = getLotByNum(state, closeMatch[1]);

      if (!lot) return api.reply(message, `Лот ${closeMatch[1]} не найден.`);

      const r = closeLot(bot.id, chatJid, lot.id);

      if (!r.ok) return api.reply(message, r.error);

      return api.reply(
        message,
        `🔒 Лот ${lot.num} закрыт по инициативе админа. Количество не разыгранных номерков: ${r.untaken}.`
      );
    }

    const state = getLotState(bot.id, chatJid);
    const lot = getLotByNum(state, commentMatch[1]);

    if (!lot) return api.reply(message, `Лот ${commentMatch[1]} не найден.`);

    const slot = Number(commentMatch[2]);
    const comment = commentMatch[3].trim();

    mutateLottery(bot.id, chatJid, (s) => {
      const target = s.lots[lot.id];
      target.comments = target.comments || {};
      target.comments[slot] = comment;
      return true;
    });

    const fresh = getLotState(bot.id, chatJid).lots[lot.id];

    await api.reply(message, renderLotTable(fresh, mentionToken), {
      mentions: lotMentions(fresh)
    });
  }
};