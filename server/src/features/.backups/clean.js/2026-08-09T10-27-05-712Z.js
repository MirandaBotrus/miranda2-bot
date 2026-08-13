import { isGroupAdmin } from '../groupUtils.js';

export default {
  id: 'clean',
  name: 'Почисти',
  description:
    'Удаляет отвеченное сообщение и саму команду. Только админы.',
  category: 'Группы',
  defaultEnabled: true,
    needsBotAdmin: true,

  menu: [
    { cmd: 'почисти (ответ)', desc: 'удалить сообщение', admin: true }
  ],

  async execute({ sock, message, command, chatJid, senderJid, isGroup }) {
    if (!isGroup || command !== 'почисти') return;

    if (!(await isGroupAdmin(sock, chatJid, senderJid))) {
      return;
    }

    const ctxInfo =
      message?.message?.extendedTextMessage?.contextInfo;

    if (ctxInfo?.stanzaId) {
      try {
        await sock.sendMessage(chatJid, {
          delete: {
            id: ctxInfo.stanzaId,
            remoteJid: chatJid,
            fromMe: ctxInfo.participant === sock.user?.id
          }
        });
      } catch {}
    }

    try {
      await sock.sendMessage(chatJid, { delete: message.key });
    } catch {}
  }
};