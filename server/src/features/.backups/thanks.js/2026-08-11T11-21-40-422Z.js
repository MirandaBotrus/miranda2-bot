import { isRatingEnabled, addPoints } from '../ratingStore.js';

// Все варианты «спасибо» с учётом опечаток и сленга
const THANKS_RE =
  /(?<![а-яёa-z0-9])(спасиб[а-яё]*|пасиб[а-яё]*|пас[еи]б[а-яё]*|благодар[а-яё]*|сенкс|спс|сяп|мерси|thx|thanks?)(?![а-яёa-z0-9])/i;

const REPLIES = [
  '🥰 Всегда пожалуйста!',
  '💖 Обращайся!',
  '✨ Рада помочь!',
  '🤗 Не за что!',
  '😌 Пожалуйста-пожалуйста!',
  '🌟 На здоровье!'
];

// Кулдаун, чтобы не спамить ответами
const lastReplies = new Map();

export default {
  id: 'thanks',
  name: 'Реакция на спасибо',
  description:
    'Отвечает на благодарности (спасибо, спс, пасиба, благодарю...) и начисляет баллы за вежливость.',
  category: 'Рейтинг',
  defaultEnabled: true,

  settingsSchema: [
    {
      key: 'bonus',
      type: 'number',
      label: 'Баллов за благодарность (0 = без баллов)',
      default: 1
    },
    {
      key: 'cooldownSec',
      type: 'number',
      label: 'Пауза между ответами одному человеку (сек)',
      default: 30
    }
  ],

  menu: [],

  async execute(ctx) {
    const {
      sock,
      bot,
      message,
      text,
      chatJid,
      senderJid,
      api,
      isGroup,
      settings
    } = ctx;

    // Работаем только в группах и только с чужими сообщениями
    if (!isGroup) return;
    if (message.key?.fromMe) return;

    const body = text || '';

    if (!THANKS_RE.test(body)) return;

    // Кулдаун на одного отправителя
    const cd = (Number(settings.cooldownSec) || 30) * 1000;
    const last = lastReplies.get(senderJid) || 0;

    if (Date.now() - last < cd) return;

    lastReplies.set(senderJid, Date.now());

    // Случайный милый ответ
    const reply = REPLIES[Math.floor(Math.random() * REPLIES.length)];

    await api.reply(message, reply).catch(() => {});

    // Бонус за вежливость
    const bonus = Number(settings.bonus);

    if (bonus > 0 && isRatingEnabled(bot.id, chatJid)) {
      addPoints(bot.id, chatJid, senderJid, bonus);
    }
  }
};