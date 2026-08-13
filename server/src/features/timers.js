import { listEvents, cancelEvent } from '../scheduler.js';
import { isGroupAdmin } from '../groupUtils.js';

export default {
  id: 'timers',
  name: 'Таймеры',
  description: 'Список и отмена запланированных событий группы. Только админы.',
  category: 'Группы',
  defaultEnabled: true,

  menu: [
    { cmd: 'таймеры', desc: 'список запланированных событий', admin: true },
    { cmd: 'отмена N', desc: 'отменить событие по номеру', admin: true }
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
    if (!['таймеры', 'отмена'].includes(command)) return;

    if (!(await isGroupAdmin(sock, chatJid, senderJid))) {
      return api.reply(message, 'Это команда только для админов группы.');
    }

    const events = listEvents(
      (e) => e.botId === bot.id && e.groupJid === chatJid
    );

    if (command === 'таймеры') {
      if (events.length === 0) {
        return api.reply(message, 'Активных таймеров нет.');
      }

      const lines = events.map(
        (e, i) =>
          `${i + 1}. ${e.type} — ${new Date(e.fireAt).toLocaleString()}` +
          (e.daily ? ` (ежедневно в ${e.daily})` : '')
      );

      return api.reply(message, `⏰ Таймеры группы:\n${lines.join('\n')}`);
    }

    const num = Number(args[0]);
    const target = events[num - 1];

    if (!target) {
      return api.reply(message, 'Укажи номер события из списка «таймеры».');
    }

    cancelEvent(target.id);
    await api.reply(message, `✅ Событие ${num} отменено.`);
  }
};