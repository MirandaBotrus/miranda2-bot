import {
  addEvent,
  listEvents,
  cancelEvent,
  nextDailyAt,
  on
} from '../scheduler.js';
import { getSock } from '../whatsapp.js';
import { getStats } from '../statsStore.js';
import { getGroupState } from '../groupStore.js';
import { isGroupAdmin, parseDailyTime } from '../groupUtils.js';

function mentionToken(jid) {
  return `@${jid.split('@')[0].split(':')[0]}`;
}

on('stats-daily', async (event) => {
  const sock = getSock(event.botId);
  if (!sock) return;

  const stats = getStats(event.groupJid);

  const top = Object.entries(stats.per || {})
    .map(([jid, p]) => ({
      jid,
      text: p.text || 0,
      voice: p.voice || 0,
      media: p.media || 0,
      total: (p.text || 0) + (p.voice || 0) + (p.media || 0)
    }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 5);

  const state = getGroupState(event.botId, event.groupJid);
  const violations = Object.values(state.warns || {}).reduce(
    (sum, w) => sum + (w.count || 0),
    0
  );

  const lines = ['📊 *Ежедневная статистика группы*'];

  if (top.length > 0) {
    lines.push('', '🏆 *Топ-5 активных:*');
    top.forEach((r, i) => {
      lines.push(
        `${i + 1}. ${mentionToken(r.jid)} — ${r.total} ` +
          `(текст ${r.text}, голос ${r.voice}, медиа ${r.media})`
      );
    });
  }

  lines.push(
    '',
    `📥 Пришло участников: ${stats.joins || 0}`,
    `📤 Ушло участников: ${stats.leaves || 0}`,
    `⚠️ Всего нарушений: ${violations}`
  );

  await sock.sendMessage(event.groupJid, {
    text: lines.join('\n'),
    mentions: top.map((r) => r.jid)
  });
});

export default {
  id: 'statsdaily',
  name: 'Статистика ежедневно',
  description:
    'Ежедневная статистика группы в заданное время. Только админы.',
  category: 'Группы',
  defaultEnabled: true,

  menu: [
    { cmd: 'статистика ежедневно в HH:MM', desc: 'включить ежедневную статистику', admin: true },
    { cmd: 'статистика ежедневно откл', desc: 'отключить ежедневную статистику', admin: true }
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

    if (!isGroup) return;
    if (!(command === 'статистика' && args[0] === 'ежедневно')) return;

    if (!(await isGroupAdmin(sock, chatJid, senderJid))) {
      return api.reply(message, 'Это команда только для админов группы.');
    }

    const existing = listEvents(
      (e) =>
        e.botId === bot.id &&
        e.groupJid === chatJid &&
        e.type === 'stats-daily'
    );

    if (args[1] === 'откл') {
      existing.forEach((e) => cancelEvent(e.id));
      return api.reply(message, '✅ Ежедневная статистика отключена.');
    }

    const time = parseDailyTime(args);

    if (!time) {
      return api.reply(message, 'Пример: статистика ежедневно в 20:00');
    }

    existing.forEach((e) => cancelEvent(e.id));

    addEvent({
      botId: bot.id,
      groupJid: chatJid,
      type: 'stats-daily',
      daily: time,
      fireAt: nextDailyAt(time)
    });

    return api.reply(message, `⏰ Ежедневная статистика в ${time}.`);
  }
};