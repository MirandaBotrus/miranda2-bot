import { isGroupAdmin, isOwnerSender } from '../groupUtils.js';
import { updateData } from '../storage.js';
import { config } from '../config.js';

export default {
  id: 'adminpanel',
  name: 'Панель админа группы',
  description:
    'Выдаёт админам группы персональную ссылку на веб-панель функций их группы.',
  category: 'Сервис',
  defaultEnabled: true,

  menu: [
    {
      cmd: 'панель',
      desc: 'ссылка на панель управления группой (только админам)',
      admin: true
    }
  ],

  async execute(ctx) {
    const {
      sock,
      bot,
      message,
      command,
      chatJid,
      senderJid,
      api,
      isGroup
    } = ctx;

    if (!isGroup || command !== 'панель') return;

    const isOwner = isOwnerSender(senderJid);

    if (!isOwner && !(await isGroupAdmin(sock, chatJid, senderJid))) {
      return api.reply(
        message,
        '🔒 Ссылка на панель управления доступна только админам группы.'
      );
    }

    const token =
      Math.random().toString(36).slice(2) + Date.now().toString(36);

    updateData((d) => {
      d.adminSessions = d.adminSessions || {};

      d.adminSessions[token] = {
        botId: bot.id,
        groupJid: chatJid,
        userJid: senderJid,
        createdAt: Date.now(),
        expiresAt: Date.now() + 24 * 3600 * 1000
      };
    });

    const link = `${config.clientUrl}/#/admin/${token}`;

    const text =
      `🎛 Твоя панель управления группой:\n${link}\n` +
      `⏳ Ссылка действует 24 часа. Доступ только у админов группы.`;

    try {
      await sock.sendMessage(senderJid, { text });
      await api.reply(message, '📨 Ссылка на панель отправлена тебе в ЛС.');
    } catch {
      await api.reply(message, text);
    }
  }
};