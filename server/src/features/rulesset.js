import { isGroupAdmin } from '../groupUtils.js';
import { setGroupState } from '../groupStore.js';

export default {
  id: 'rulesset',
  name: 'Правила задать',
  description:
    'Задать правила группы (с переносами строк и объектами @group, @user, @admins, @bot). Только админы.',
  category: 'Группы',
  defaultEnabled: true,

  menu: [
    { cmd: 'правила задать текст', desc: 'задать правила группы', admin: true }
  ],

  async execute(ctx) {
    const {
      sock,
      bot,
      message,
      command,
      args,
      text,
      chatJid,
      senderJid,
      api,
      isGroup
    } = ctx;

    if (!isGroup) return;
    if (!(command === 'правила' && args[0] === 'задать')) return;

    if (!(await isGroupAdmin(sock, chatJid, senderJid))) {
      return api.reply(message, 'Это команда только для админов группы.');
    }

    // Берём текст после «правила задать» как есть, с переносами
    const m = /правила\s+задать\s+([\s\S]*)/i.exec(text || '');
    const rulesText = (m?.[1] || '').trim();

    if (!rulesText) {
      return api.reply(message, 'Добавь текст правил: правила задать ...');
    }

    setGroupState(bot.id, chatJid, { rules: rulesText });

    await api.reply(message, '✅ Правила группы сохранены.');
  }
};