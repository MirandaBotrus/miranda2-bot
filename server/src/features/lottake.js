import {
  getLotState,
  getLotByNum,
  takeSlot,
  closeLot,
  lotFull,
  renderLotTable,
  lotMentions
} from '../lotStore.js';

function mentionToken(jid) {
  return `@${jid.split('@')[0].split(':')[0]}`;
}

function parseSegments(text) {
  const segments = [];
  const re = /лот\s+(\d+)([^]*?)(?=лот\s+\d+|$)/gi;
  let m;

  while ((m = re.exec(text))) {
    segments.push({
      num: Number(m[1]),
      nums: (m[2].match(/\d+/g) || []).map(Number),
      half: /половин/i.test(m[2])
    });
  }

  return segments;
}

export default {
  id: 'lottake',
  name: 'Лотерея: взять номерки',
  description:
    '«лот 1 3,6 лот 2 1,5» — занять номерки в разных лотах.',
  category: 'Лотерея',
  defaultEnabled: true,
    passive: true,
  menu: [],

  async execute(ctx) {
    const { bot, message, text, chatJid, senderJid, api, isGroup } = ctx;

    if (!isGroup) return;

    const state = getLotState(bot.id, chatJid);

    const openLots = Object.values(state.lots || {})
      .filter((l) => l.status === 'open')
      .sort((a, b) => a.num - b.num);

    if (openLots.length === 0) return;

    const segments = parseSegments(text || '');

    const plan = [];

    if (segments.length > 0) {
      for (const seg of segments) {
        const lot = getLotByNum(state, seg.num);

        if (!lot || lot.status !== 'open') {
          plan.push({ error: `Лот ${seg.num} не найден или закрыт.` });
          continue;
        }

        for (const n of seg.nums) {
          plan.push({ lot, slot: n, half: seg.half });
        }
      }
    } else {
      const nums = ((text || '').match(/\d+/g) || []).map(Number);

      if (nums.length === 0) return;
      if (!/^[\d\s,]+$/.test((text || '').trim()) && !/взять/i.test(text || '')) {
        return;
      }

      if (openLots.length > 1) {
        return api.reply(
          message,
          `Открыто несколько лотов: ${openLots
            .map((l) => l.num)
            .join(', ')}. Укажи лот, например: «лот 1 3,6».`
        );
      }

      const half = /половин/i.test(text || '');

      for (const n of nums) {
        plan.push({ lot: openLots[0], slot: n, half });
      }
    }

    const lines = [];
    const touched = new Map();

    for (const item of plan) {
      if (item.error) {
        lines.push(`❌ ${item.error}`);
        continue;
      }

      const res = takeSlot(
        bot.id,
        chatJid,
        item.lot.id,
        senderJid,
        item.slot,
        item.half
      );

      if (res.ok) {
        lines.push(
          `✅ Лот ${item.lot.num}: номер ${res.slot}${
            res.half ? ' (половинка)' : ''
          } занят.` + (res.cost ? ` Списано ${res.cost}р.` : '')
        );
      } else {
        lines.push(`❌ Лот ${item.lot.num}: ${res.error}`);
      }

      touched.set(item.lot.id, item.lot.num);
    }

    if (lines.length > 0) {
      await api.reply(message, lines.join('\n'));
    }

    for (const lotId of touched.keys()) {
      const fresh = getLotState(bot.id, chatJid).lots[lotId];
      if (!fresh) continue;

      if (fresh.status === 'open' && lotFull(fresh)) {
        closeLot(bot.id, chatJid, fresh.id);

        await api.reply(
          message,
          `🎰 Лот ${fresh.num}: все номерки заняты. Лот закрыт. Ожидайте розыгрыша.`
        );
      }

      const current = getLotState(bot.id, chatJid).lots[lotId];

      await api.reply(message, renderLotTable(current, mentionToken), {
        mentions: lotMentions(current)
      });
    }
  }
};