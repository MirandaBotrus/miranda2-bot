import { isGroupAdmin } from '../groupUtils.js';

export default {
  id: 'settingslock',
  name: 'Настройки группы',
  description:
    'Разрешить/запретить участникам менять инфо группы. Только админы.',
  category: 'Группы',
  defaultEnabled: true,
    needsBotAdmin: true,

  menu: [
    { cmd: 'разреши настройки', desc: 'участники могут менять инфо группы', admin: true },
    { cmd: 'запрети настройки', desc: 'инфо группы меняют только админы', admin: true }
  ],

  async execute(ctx) {
    const { sock, message, command, args, chatJid, senderJid, api, isGroup } = ctx;

    if (!isGroup) return;
    if (args[0] !== 'настройки') return;

    if (command === 'разреши') {
      if (!(await isGroupAdmin(sock, chatJid, senderJid))) {
        return api.reply(message, 'Это команда только для админов группы.');
      }
      await sock.groupSettingUpdate(chatJid, 'unlocked');
      return api.reply(message, '✅ Теперь участники могут менять настройки группы.');
    }

    if (command === 'запрети') {
      if (!(await isGroupAdmin(sock, chatJid, senderJid))) {
        return api.reply(message, 'Это команда только для админов группы.');
      }
      await sock.groupSettingUpdate(chatJid, 'locked');
      return api.reply(message, '🔒 Настройки группы могут менять только админы.');
    }
  }
};