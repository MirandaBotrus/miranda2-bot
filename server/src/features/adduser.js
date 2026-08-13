import { isGroupAdmin, phoneToJid } from '../groupUtils.js';

export default {
  id: 'adduser',
  name: 'Добавить участника',
  description: 'Добавить человека в группу по номеру. Только админы.',
  category: 'Группы',
  defaultEnabled: true,
    needsBotAdmin: true,

  menu: [
    { cmd: 'добавь 79991234567', desc: 'добавить человека в группу', admin: true }
  ],

  async execute(ctx) {
    const { sock, message, command, args, chatJid, senderJid, api, isGroup } = ctx;

    if (!isGroup || command !== 'добавь') return;

    if (!(await isGroupAdmin(sock, chatJid, senderJid))) {
      return api.reply(message, 'Это команда только для админов группы.');
    }

    const jid = phoneToJid(args[0]);

    if (!jid) {
      return api.reply(message, 'Укажи номер: добавь 79991234567');
    }

    try {
      await sock.groupParticipantsUpdate(chatJid, [jid], 'add');
      await api.reply(message, '✅ Участник добавлен.');
    } catch (error) {
      await api.reply(message, `Не удалось добавить: ${error.message}`);
    }
  }
};