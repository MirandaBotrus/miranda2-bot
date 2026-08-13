import {
  isRatingEnabled,
  addPoints,
  getTitle,
  getRatingSettings
} from '../ratingStore.js';

function mentionToken(jid) {
  return `@${jid.split('@')[0].split(':')[0]}`;
}

export default {
  id: 'thanks',
  name: 'Спасибо (+баллы)',
  description:
    'Слово «спасибо» с ответом на сообщение начисляет баллы автору сообщения.',
  category: 'Рейтинг',
  defaultEnabled: true,
    passive: true,

  menu: [
    { cmd: 'спасибо (ответ на сообщение)', desc: 'похвалить и начислить баллы', admin: false }
  ],

  async execute({ bot, message, text, chatJid, senderJid, api, isGroup }) {
    if (!isGroup) return;
    if (!/спасибо/i.test(text || '')) return;

    const quoted =
      message?.message?.extendedTextMessage?.contextInfo?.participant;

    if (!quoted || quoted === senderJid) return;
    if (!isRatingEnabled(bot.id, chatJid)) return;

    const settings = getRatingSettings(bot);
    const total = addPoints(bot.id, chatJid, quoted, settings.thankPoints);

    if (total === null) return;

    await api.reply(
      message,
      `👍 ${mentionToken(quoted)} похвалили: +${settings.thankPoints} баллов. Всего: ${total} (${getTitle(total)}).`,
      { mentions: [quoted] }
    );
  }
};