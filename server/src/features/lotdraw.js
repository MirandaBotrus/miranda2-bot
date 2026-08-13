import { isGroupAdmin } from '../groupUtils.js';
import {
  parseLot,
  getLotState,
  getLotByNum,
  drawLot,
  formatBonusTable
} from '../lotStore.js';

function mentionToken(jid) {
  return `@${jid.split('@')[0].split(':')[0]}`;
}

export default {
  id: 'lotdraw',
  name: 'Лотерея: розыгрыш',
  description: '«#рандом лот 2 3» — розыгрыш указанного лота.',
  category: 'Лотерея',
  defaultEnabled: true,

  menu: [
    { cmd: 'рандом [лот N] [победителей]', desc: 'розыгрыш лота', admin: true }
  ],

  async execute(ctx) {
    const {
      sock,
      bot,
      message,
      text,
      prefix,
      chatJid,
      senderJid,
      api,
      isGroup
    } = ctx;

    if (!isGroup) return;

    const parsed = parseLot(text, prefix);
    if (!parsed || parsed.cmd !== 'рандом') return;

    if (!(await isGroupAdmin(sock, chatJid, senderJid))) {
      return api.reply(message, 'Это команда только для админов группы.');
    }

    const state = getLotState(bot.id, chatJid);

    const lotNumIdx = parsed.args.indexOf('лот');
    let lot = null;

    if (lotNumIdx >= 0) {
      lot = getLotByNum(state, parsed.args[lotNumIdx + 1]);
    } else {
      const open = Object.values(state.lots || {})
        .filter((l) => l.status === 'open')
        .sort((a, b) => a.num - b.num);

      if (open.length === 1) lot = open[0];
      else if (open.length > 1) {
        return api.reply(
          message,
          `Открыто несколько лотов: ${open
            .map((l) => l.num)
            .join(', ')}. Укажи: рандом лот N.`
        );
      }
    }

    if (!lot) return api.reply(message, 'Лот не найден или нет открытых лотов.');

    const winnersCount =
      Number(parsed.args.find((a) => /^\d+$/.test(a) && a !== String(lot.num))) ||
      3;

    const result = drawLot(bot.id, chatJid, lot.id, winnersCount);

    if (!result.ok) return api.reply(message, result.error);

    const lines = result.results.map(
      (r) =>
        `${r.place}-${mentionToken(r.jid)} ${r.prize !== null ? r.prize : ''}`
    );

    await api.reply(
      message,
      `🎲 *Результаты рандомайзера (лот ${lot.num} «${lot.title}»):*\n${lines.join('\n')}`,
      { mentions: result.results.map((r) => r.jid) }
    );

    const fresh = getLotState(bot.id, chatJid);

    await api.reply(
      message,
      `📊 *Бонусы:*\n${formatBonusTable(fresh, mentionToken)}`,
      { mentions: Object.keys(fresh.players || {}) }
    );
  }
};