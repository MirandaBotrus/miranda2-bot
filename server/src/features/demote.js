import {
  isGroupAdmin,
  mentionedJids,
  quotedParticipant,
  phoneToJid
} from '../groupUtils.js';

export default {
  id: 'demote',
  name: 'Сними',
  description: 'Снять админку с участника. Только админы.',
  category: 'Группы',
  defaultEnabled: true,
    needsBotAdmin: true,

  menu: [
    { cmd: 'сними @user/ответ/номер', desc: 'снять админку', admin: true }
  ],

  async execute({ sock, message, command, args, chatJid, senderJid, api, isGroup }) {
    if (!isGroup || command !== 'сними') return;

    if (!(await isGroupAdmin(sock, chatJid, senderJid))) {
      return api.reply(message, 'Это команда только для админов группы.');
    }

    const target =
      mentionedJids(message)[0] ||
      quotedParticipant(message) ||
      phoneToJid(args[0]);

    if (!target) {
      return api.reply(
        message,
        'Отметь участника через @, ответь на сообщение или укажи номер.'
      );
    }

    try {
      await sock.groupParticipantsUpdate(chatJid, [target], 'demote');
      await api.reply(message, '✅ Админка снята.');
    } catch (error) {
      await api.reply(message, `Не удалось снять: ${error.message}`);
    }
  }
};