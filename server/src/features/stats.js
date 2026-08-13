import { countMessage, getStats } from '../statsStore.js';
import { classifyMessage } from '../groupUtils.js';

export default {
  id: 'stats',
  name: 'Статистика',
  description: 'Считает сообщения группы и показывает общую статистику. Для всех.',
  category: 'Группы',
  defaultEnabled: true,
    passive: true,

  menu: [
    { cmd: 'статистика', desc: 'общая статистика чата', admin: false }
  ],

  async execute(ctx) {
    const { message, command, args, chatJid, senderJid, api, isGroup } = ctx;

    if (!isGroup) return;

    countMessage(chatJid, senderJid, classifyMessage(message));

    if (
      command !== 'статистика' ||
      args[0] === 'топ' ||
      args[0] === 'ежедневно'
    ) return;

    const stats = getStats(chatJid);
    const t = stats.totals;

    await api.reply(
      message,
      `📊 *Статистика группы:*\n` +
        `Текст: ${t.text || 0}\n` +
        `Голосовые: ${t.voice || 0}\n` +
        `Медиа: ${t.media || 0}\n` +
        `Всего: ${(t.text || 0) + (t.voice || 0) + (t.media || 0)}`
    );
  }
};