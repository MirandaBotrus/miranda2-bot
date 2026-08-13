import { addEvent, listEvents, nextDailyAt, on } from '../scheduler.js';
import { getSock } from '../whatsapp.js';
import { getRangeTop, dayKeysBack } from '../statsStore.js';
import {
  isRatingEnabled,
  setRatingEnabled,
  addPoints,
  getRatingSettings
} from '../ratingStore.js';
import { isGroupAdmin } from '../groupUtils.js';

function mentionToken(jid) {
  return `@${jid.split('@')[0].split(':')[0]}`;
}

on('rating-periods', async (event) => {
  const { botId, groupJid } = event;

  if (!isRatingEnabled(botId, groupJid)) return;

  const sock = getSock(botId);
  if (!sock) return;

  const settings = getRatingSettings({ id: botId });
  const now = new Date();
  const lines = [];
  const mentions = [];

  // Лидер дня (вчера)
  const dayTop = getRangeTop(groupJid, dayKeysBack(1, 1));

  if (dayTop[0]) {
    const total = addPoints(botId, groupJid, dayTop[0].jid, settings.dayLeader);
    lines.push(
      `🏆 Лидер дня: ${mentionToken(dayTop[0].jid)} +${settings.dayLeader} (всего ${total})`
    );
    mentions.push(dayTop[0].jid);
  }

  // Лидер недели (по понедельникам)
  if (now.getDay() === 1) {
    const weekTop = getRangeTop(groupJid, dayKeysBack(7, 1));

    if (weekTop[0]) {
      const total = addPoints(botId, groupJid, weekTop[0].jid, settings.weekLeader);
      lines.push(
        `🥇 Лидер недели: ${mentionToken(weekTop[0].jid)} +${settings.weekLeader} (всего ${total})`
      );
      mentions.push(weekTop[0].jid);
    }
  }

  // Лидер месяца (1-го числа)
  if (now.getDate() === 1) {
    const monthTop = getRangeTop(groupJid, dayKeysBack(30, 1));

    if (monthTop[0]) {
      const total = addPoints(botId, groupJid, monthTop[0].jid, settings.monthLeader);
      lines.push(
        `👑 Лидер месяца: ${mentionToken(monthTop[0].jid)} +${settings.monthLeader} (всего ${total})`
      );
      mentions.push(monthTop[0].jid);
    }
  }

  if (lines.length > 0) {
    await sock.sendMessage(groupJid, {
      text: `⭐ *Рейтинг: начисления*\n${lines.join('\n')}`,
      mentions
    });
  }
});

export default {
  id: 'rating',
  name: 'Рейтинг вкл/выкл',
  description:
    'Включает систему рейтинга (старт 1000 баллов). Настройки баллов — здесь же в панели.',
  category: 'Рейтинг',
  defaultEnabled: true,

  settingsSchema: [
    { key: 'basePoints', type: 'number', label: 'Стартовые баллы', default: 1000 },
    { key: 'thankPoints', type: 'number', label: 'Баллы за «спасибо» с ответом', default: 5 },
    { key: 'dayLeader', type: 'number', label: 'Лидер дня', default: 50 },
    { key: 'weekLeader', type: 'number', label: 'Лидер недели', default: 500 },
    { key: 'monthLeader', type: 'number', label: 'Лидер месяца', default: 2500 },
    { key: 'complaintPenalty', type: 'number', label: 'Штраф за жалобу', default: 30 },
    { key: 'warnPenalty', type: 'number', label: 'Штраф за варн', default: 50 }
  ],

  menu: [
    { cmd: 'рейтинг вкл', desc: 'включить систему рейтинга', admin: true },
    { cmd: 'рейтинг выкл', desc: 'выключить систему рейтинга', admin: true }
  ],

  async execute(ctx) {
    const { sock, bot, message, command, args, chatJid, senderJid, api, isGroup } = ctx;

    if (!isGroup || command !== 'рейтинг') return;
    if (args[0] === 'мой') return; // это команда myrating

    if (!['вкл', 'выкл'].includes(args[0])) return;

    if (!(await isGroupAdmin(sock, chatJid, senderJid))) {
      return api.reply(message, 'Это команда только для админов группы.');
    }

    if (args[0] === 'вкл') {
      setRatingEnabled(bot.id, chatJid, true);

      const exists = listEvents(
        (e) =>
          e.botId === bot.id &&
          e.groupJid === chatJid &&
          e.type === 'rating-periods'
      );

      if (exists.length === 0) {
        addEvent({
          botId: bot.id,
          groupJid: chatJid,
          type: 'rating-periods',
          daily: '00:05',
          fireAt: nextDailyAt('00:05')
        });
      }

      return api.reply(
        message,
        '⭐ Рейтинг включён. Новые участники стартуют с 1000 баллов.'
      );
    }

    setRatingEnabled(bot.id, chatJid, false);
    return api.reply(message, '⭐ Рейтинг выключен.');
  }
};