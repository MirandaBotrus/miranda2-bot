import { isGroupAdmin } from '../groupUtils.js';
import { parseLot, getLotState, formatBonusTable } from '../lotStore.js';

function mentionToken(jid) {
  return `@${jid.split('@')[0].split(':')[0]}`;
}

export default {
  id: 'lotinfo',
  name: 'Лотерея: таблицы',
  description: '#бонусы, #копилка, #балансы (админ), #баланс (все).',
  category: 'Лотерея',
  defaultEnabled: true,

  menu: [
    { cmd: 'бонусы', desc: 'таблица бонусов и копилка', admin: true },
    { cmd: 'балансы', desc: 'балансы по убыванию', admin: true },
    { cmd: 'баланс', desc: 'своя строка таблицы', admin: false }
  ],

  async execute(ctx) {
    const { sock, bot, message, text, prefix, chatJid, senderJid, api, isGroup } = ctx;

    if (!isGroup) return;

    const parsed = parseLot(text, null);
    if (!parsed) return;

    const state = getLotState(bot.id, chatJid);

    if (parsed.cmd === 'баланс') {
      const p = state.players?.[senderJid];

      return api.reply(
        message,
        p
          ? `📊 Твоя строка: ${mentionToken(senderJid)}  ${p.tickets || 0}${state.kopilka?.emoji || '🎇'}/ ${p.lots || 0}/ ${p.balance || 0}`
          : '📊 Тебя ещё нет в таблице бонусов.',
        { mentions: [senderJid] }
      );
    }

    if (!['бонусы', 'копилка', 'балансы'].includes(parsed.cmd)) return;

    if (!(await isGroupAdmin(sock, chatJid, senderJid))) {
      return api.reply(message, 'Это команда только для админов группы.');
    }

    if (parsed.cmd === 'копилка') {
      const k = state.kopilka || {};

      return api.reply(
        message,
        `🐷 *Копилка*\n` +
          `Включена: ${k.enabled ? 'да' : 'нет'}\n` +
          `Сумма: ${k.sum || 0}\n` +
          `Эмодзи: ${k.emoji || '🎇'}\n` +
          `${k.text ? `Текст: ${k.text}\n` : ''}` +
          `Порог: ${k.threshold || 0} / бонусный: ${k.thresholdBonus || 0}`
      );
    }

    if (parsed.cmd === 'балансы') {
      const rows = Object.entries(state.players || {})
        .map(([jid, p]) => ({ jid, ...p }))
        .sort((a, b) => (b.balance || 0) - (a.balance || 0));

      return api.reply(
        message,
        `💰 *Балансы:*\n` +
          (rows
            .map((r) => `${mentionToken(r.jid)} — ${r.balance || 0}`)
            .join('\n') || '—'),
        { mentions: rows.map((r) => r.jid) }
      );
    }

    const header = state.kopilka?.text ? `${state.kopilka.text}\n` : '';

    return api.reply(
      message,
      `${header}📊 *Бонусы:*\n${formatBonusTable(state, mentionToken)}`,
      { mentions: Object.keys(state.players || {}) }
    );
  }
};