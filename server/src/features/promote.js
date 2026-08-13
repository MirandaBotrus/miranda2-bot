import {
  isGroupAdmin,
  mentionedJids,
  quotedParticipant,
  phoneToJid
} from '../groupUtils.js';

export default {
  id: 'promote',
  name: 'Назначь',
  description: 'Назначить участника админом. Только админы.',
  category: 'Группы',
  defaultEnabled: true,
    needsBotAdmin: true,

  menu: [
    { cmd: 'назначь @user/ответ/номер', desc: 'назначить админом', admin: true }
  ],

  async execute({ sock, message, command, args, chatJid, senderJid, api, isGroup }) {
    if (!isGroup || command !== 'назначь') return;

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
      await sock.groupParticipantsUpdate(chatJid, [target], 'promote');
      await api.reply(message, '✅ Участник назначен админом.');
    } catch (error) {
      await api.reply(message, `Не удалось назначить: ${error.message}`);
    }
  }
};