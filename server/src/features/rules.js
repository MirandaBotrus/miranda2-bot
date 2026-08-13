import { getGroupState } from '../groupStore.js';
import { isGroupAdmin } from '../groupUtils.js';

function mentionToken(jid) {
  return `@${jid.split('@')[0].split(':')[0]}`;
}

export default {
  id: 'rules',
  name: 'Правила',
  description:
    'Показывает правила группы. Объекты: @group, @user, @admins, @bot. Для всех.',
  category: 'Группы',
  defaultEnabled: true,

  menu: [
    { cmd: 'правила', desc: 'правила группы', admin: false }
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

    if (!isGroup || command !== 'правила') return;
    if (args[0] === 'задать') return; // это команда rulesset

    const state = getGroupState(bot.id, chatJid);
    const rules = (state.rules || '').trim();

    if (!rules) {
      const isAdmin = await isGroupAdmin(sock, chatJid, senderJid);

      if (isAdmin) {
        return api.reply(
          message,
          'Правила не заданы. Задай их командой: правила задать <текст> — или в веб-панели (вкладка «Группы»).'
        );
      }

      return api.reply(message, 'Правила группы ещё не заданы.');
    }

    let meta = null;
    try {
      meta = await sock.groupMetadata(chatJid);
    } catch {}

    const groupName = meta?.subject || 'группе';
    const admins = (meta?.participants || [])
      .filter((p) => p.admin)
      .map((p) => p.id);

    const out = rules
      .replaceAll('@group', `*${groupName}*`)
      .replaceAll('@bot', 'Миранда')
      .replaceAll('@user', mentionToken(senderJid))
      .replaceAll('@admins', admins.map(mentionToken).join(' '));

    await api.reply(message, `📜 *Правила группы:*\n${out}`, {
      mentions: [senderJid, ...admins]
    });
  }
};