import { getStats } from '../statsStore.js';
import { getGroupState } from '../groupStore.js';
import { mentionedJids, quotedParticipant } from '../groupUtils.js';

function mentionToken(jid) {
  return `@${jid.split('@')[0].split(':')[0]}`;
}

export default {
  id: 'profile',
  name: 'Профиль',
  description:
    'Карточка пользователя: роль, нарушения, сообщения, рейтинг. Для всех.',
  category: 'Группы',
  defaultEnabled: true,

  menu: [
    { cmd: 'профиль [@user/ответ]', desc: 'карточка пользователя', admin: false }
  ],

  async execute({ bot, sock, message, command, chatJid, senderJid, api, isGroup }) {
    if (!isGroup || command !== 'профиль') return;

    const target =
      mentionedJids(message)[0] || quotedParticipant(message) || senderJid;

    const meta = await sock.groupMetadata(chatJid);
    const participant = meta.participants.find((p) => p.id === target);

    const role = participant?.admin
      ? participant.admin === 'superadmin'
        ? '👑 создатель группы'
        : '🛡️ админ'
      : '👤 участник';

    const stats = getStats(chatJid);
    const p = stats.per[target] || { text: 0, voice: 0, media: 0 };
    const total = (p.text || 0) + (p.voice || 0) + (p.media || 0);

    const ranking = Object.entries(stats.per || {})
      .map(([jid, x]) => ({
        jid,
        total: (x.text || 0) + (x.voice || 0) + (x.media || 0)
      }))
      .sort((a, b) => b.total - a.total);

    const place = ranking.findIndex((r) => r.jid === target) + 1;

    const state = getGroupState(bot.id, chatJid);
    const warns = state.warns?.[target]?.count || 0;

    await api.reply(
      message,
      `┏━━ *ПРОФИЛЬ* ━━┓\n` +
        `┃ 🧑 ${mentionToken(target)}\n` +
        `┃ 🎖 Роль: ${role}\n` +
        `┃ ⚠️ Нарушений: ${warns}\n` +
        `┃ 💬 Сообщений: ${total} (текст ${p.text}, голос ${p.voice}, медиа ${p.media})\n` +
        `┃ 🏆 Рейтинг: ${place > 0 ? `#${place} в группе` : 'нет данных'}\n` +
        `┗━━━━━━━━━━━━┛`,
      { mentions: [target] }
    );
  }
};