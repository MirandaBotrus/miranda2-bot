import { addEvent, on } from '../scheduler.js';
import { getSock } from '../whatsapp.js';
import {
  isGroupAdmin,
  parseDurationMs,
  getAllParticipants
} from '../groupUtils.js';

function mentionToken(jid) {
  return `@${jid.split('@')[0].split(':')[0]}`;
}

async function sendSbor(botId, groupJid, adminJid) {
  const sock = getSock(botId);
  if (!sock) return;

  const participants = await getAllParticipants(sock, groupJid);

  await sock.sendMessage(groupJid, {
    text: `📢 ВНИМАНИЕ. ОБЩИЙ СБОР\nАдмин: ${mentionToken(adminJid)}`,
    mentions: [...new Set([...participants, adminJid])]
  });
}

on('sbor', async (event) => {
  await sendSbor(event.botId, event.groupJid, event.payload.adminJid);
});

export default {
  id: 'sbor',
  name: 'Сбор',
  description:
    'Вызов всех участников скрытым тегом. Можно запланировать: «сбор через 20 минут». Только админы.',
  category: 'Группы',
  defaultEnabled: true,

  menu: [
    { cmd: 'сбор [через X]', desc: 'общий сбор (скрытый вызов всех)', admin: true }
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

    if (!isGroup || command !== 'сбор') return;

    if (!(await isGroupAdmin(sock, chatJid, senderJid))) {
      return api.reply(message, 'Это команда только для админов группы.');
    }

    const duration = parseDurationMs(args);

    if (args.includes('через') && duration) {
      addEvent({
        botId: bot.id,
        groupJid: chatJid,
        type: 'sbor',
        fireAt: Date.now() + duration,
        payload: { adminJid: senderJid }
      });

      return api.reply(message, `⏰ Сбор будет объявлен ${args.join(' ')}.`);
    }

    await sendSbor(bot.id, chatJid, senderJid);
  }
};