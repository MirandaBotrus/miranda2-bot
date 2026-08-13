import {
  isRatingEnabled,
  getPoints,
  getTitle,
  getNextTitle,
  getRatingPlace
} from '../ratingStore.js';

function mentionToken(jid) {
  return `@${jid.split('@')[0].split(':')[0]}`;
}

export default {
  id: 'myrating',
  name: 'Мой рейтинг',
  description: 'Показывает баллы, звание и прогресс. Для всех.',
  category: 'Рейтинг',
  defaultEnabled: true,

  menu: [
    { cmd: 'мой рейтинг', desc: 'твои баллы и звание', admin: false }
  ],

  async execute({ bot, message, command, args, chatJid, senderJid, api, isGroup }) {
    if (!isGroup) return;
    if (!(command === 'мой' && args[0] === 'рейтинг')) return;

    if (!isRatingEnabled(bot.id, chatJid)) {
      return api.reply(message, '⭐ Рейтинг в этой группе выключен.');
    }

    const points = getPoints(bot.id, chatJid, senderJid);
    const title = getTitle(points);
    const next = getNextTitle(points);
    const place = getRatingPlace(bot.id, chatJid, senderJid);

    await api.reply(
      message,
      `┏━━ *МОЙ РЕЙТИНГ* ━━┓\n` +
        `┃ 🧑 ${mentionToken(senderJid)}\n` +
        `┃ ⭐ Баллов: ${points}\n` +
        `┃ 🎖 Звание: ${title}\n` +
        (next
          ? `┃ 📈 До «${next.name}»: ${next.min - points}\n`
          : '┃ 📈 Максимальное звание!\n') +
        (place ? `┃ 🏆 Место в группе: #${place}\n` : '') +
        `┗━━━━━━━━━━━━┛`,
      { mentions: [senderJid] }
    );
  }
};