import {
  isGroupAdmin,
  mentionedJids,
  quotedParticipant,
  phoneToJid
} from '../groupUtils.js';

export default {
  id: 'removeuser',
  name: 'Удалить участника',
  description:
    'Удалить человека: через @, ответом на сообщение или по номеру. Только админы.',
  category: 'Группы',
  defaultEnabled: true,
    needsBotAdmin: true,

  menu: [
    { cmd: 'удали @user / ответ / номер', desc: 'удалить участника', admin: true }
  ],

  async execute(ctx) {
    const { sock, message, command, args, chatJid, senderJid, api, isGroup } = ctx;

    if (!isGroup || command !== 'удали') return;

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
        'Отметь человека через @, ответь на его сообщение или укажи номер.'
      );
    }

    try {
      await sock.groupParticipantsUpdate(chatJid, [target], 'remove');
      await api.reply(message, '✅ Участник удалён из группы.');
    } catch (error) {
      await api.reply(message, `Не удалось удалить: ${error.message}`);
    }
  }
};