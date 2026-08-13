import { getStats } from '../statsStore.js';

function mentionToken(jid) {
  return `@${jid.split('@')[0].split(':')[0]}`;
}

export default {
  id: 'statstop',
  name: 'Статистика топ',
  description: 'Топ-5 активных участников группы. Для всех.',
  category: 'Группы',
  defaultEnabled: true,

  menu: [
    { cmd: 'топ', desc: 'топ-5 по сообщениям', admin: false }
  ],

  async execute(ctx) {
    const { message, command, args, chatJid, api, isGroup } = ctx;

    if (!isGroup) return;

    const isTop =
      command === 'топ' || (command === 'статистика' && args[0] === 'топ');

    if (!isTop) return;

    const stats = getStats(chatJid);

    const rows = Object.entries(stats.per || {})
      .map(([jid, p]) => ({
        jid,
        text: p.text || 0,
        voice: p.voice || 0,
        media: p.media || 0,
        total: (p.text || 0) + (p.voice || 0) + (p.media || 0)
      }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 5);

    if (rows.length === 0) {
      return api.reply(message, 'Статистики пока нет.');
    }

    const lines = rows.map(
      (r, i) =>
        `${i + 1}. ${mentionToken(r.jid)} — ${r.total} ` +
        `(текст ${r.text}, голос ${r.voice}, медиа ${r.media})`
    );

    await api.reply(message, `🏆 *Топ группы:*\n${lines.join('\n')}`, {
      mentions: rows.map((r) => r.jid)
    });
  }
};