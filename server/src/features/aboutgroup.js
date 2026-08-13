import { features } from './loader.js';
import { isFeatureEnabled } from '../whatsapp.js';
import { getGroupState } from '../groupStore.js';

export default {
  id: 'aboutgroup',
  name: 'О группе',
  description:
    'Инфо о группе: название, участники, админы, лимит варнов, функции. Для всех.',
  category: 'Группы',
  defaultEnabled: true,

  menu: [
    { cmd: 'о группе', desc: 'информация о группе', admin: false }
  ],

  async execute({ sock, bot, message, command, args, chatJid, api, isGroup }) {
    if (!isGroup) return;
    if (!(command === 'о' && args[0] === 'группе')) return;

    const meta = await sock.groupMetadata(chatJid);
    const adminCount = meta.participants.filter((p) => p.admin).length;
    const state = getGroupState(bot.id, chatJid);
    const limit = state.warnLimit || 3;

    const featureLines = Array.from(features.values())
      .filter((f) => f.id !== 'aboutgroup')
      .map(
                (f) =>
          `${isFeatureEnabled(bot, f.id, chatJid) ? '✅' : '❌'} ${f.name}`
      );

    await api.reply(
      message,
      `📋 *${meta.subject}*\n` +
        `👥 Участников: ${meta.participants.length}\n` +
        `🛡️ Админов: ${adminCount}\n` +
        `⚠️ Лимит варнов: ${limit}\n\n` +
        `*Функции:*\n${featureLines.join('\n')}`
    );
  }
};