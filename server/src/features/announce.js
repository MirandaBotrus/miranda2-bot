import { isGroupAdmin, getAllParticipants } from '../groupUtils.js';

function quotedText(message) {
  const q =
    message?.message?.extendedTextMessage?.contextInfo?.quotedMessage;

  if (!q) return '';

  return (
    q.conversation ||
    q.extendedTextMessage?.text ||
    q.imageMessage?.caption ||
    q.videoMessage?.caption ||
    ''
  );
}

export default {
  id: 'announce',
  name: 'Объявление',
  description:
    'Рассылка текста со скрытым вызовом всех участников. Текст — из команды или из отвеченного сообщения. Только админы.',
  category: 'Группы',
  defaultEnabled: true,

  menu: [
    { cmd: 'объявление текст / (ответ)', desc: 'объявление со скрытым вызовом всех', admin: true }
  ],

  async execute(ctx) {
    const { sock, message, command, args, chatJid, senderJid, isGroup } = ctx;

    if (!isGroup || command !== 'объявление') return;

    if (!(await isGroupAdmin(sock, chatJid, senderJid))) {
      return;
    }

    const text = args.join(' ').trim() || quotedText(message);

    if (!text) return;

    const participants = await getAllParticipants(sock, chatJid);

    await sock.sendMessage(chatJid, {
      text: `📢 *Объявление*\n${text}`,
      mentions: participants
    });
  }
};