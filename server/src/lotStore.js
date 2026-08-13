import crypto from 'crypto';

import { getData, updateData } from './storage.js';
import { addEvent } from './scheduler.js';

function k(botId, groupJid) {
  return `${botId}:${groupJid}`;
}

function defaultState() {
  return {
    enabled: true,
    lotCounter: 0,
    kopilka: {
      enabled: true,
      sum: 0,
      text: '',
      emoji: '🎇',
      threshold: 0,
      thresholdBonus: 0
    },
    players: {},
    lots: {}
  };
}

export function getLotState(botId, groupJid) {
  const data = getData();
  return data.lottery?.[k(botId, groupJid)] || defaultState();
}

export function mutateLottery(botId, groupJid, fn) {
  let result;

  updateData((data) => {
    data.lottery = data.lottery || {};
    const key = k(botId, groupJid);

    if (!data.lottery[key]) data.lottery[key] = defaultState();

    result = fn(data.lottery[key]);
  });

  return result;
}

export function ensurePlayer(state, jid) {
  state.players = state.players || {};

  if (!state.players[jid]) {
    state.players[jid] = { tickets: 0, lots: 0, balance: 0 };
  }

  return state.players[jid];
}

export function parseLot(text, prefix) {
  const t = String(text || '').trim();

  for (const p of ['#', '/', prefix]) {
    if (!p) continue;

    if (t.startsWith(p)) {
      const parts = t.slice(p.length).trim().split(/\s+/).filter(Boolean);

      return {
        cmd: (parts[0] || '').toLowerCase(),
        args: parts.slice(1),
        raw: t
      };
    }
  }

  return null;
}

export function getLotByNum(state, num) {
  return Object.values(state.lots || {}).find((l) => l.num === Number(num));
}

export function slotEntries(lot, slot) {
  return (lot.taken || []).filter((e) => e.slot === slot);
}

export function isSlotFull(lot, slot) {
  const entries = slotEntries(lot, slot);
  if (entries.some((e) => !e.half)) return true;
  return entries.filter((e) => e.half).length >= 2;
}

export function lotFull(lot) {
  for (let s = 1; s <= lot.slots; s++) {
    if (!isSlotFull(lot, s)) return false;
  }
  return true;
}

export function countUntaken(lot) {
  let n = 0;
  for (let s = 1; s <= lot.slots; s++) {
    if (!isSlotFull(lot, s)) n++;
  }
  return n;
}

export function renderLotTable(lot, mention) {
  const takenSlots = new Set((lot.taken || []).map((e) => e.slot)).size;

  const lines = [
    `🎰 *Лот ${lot.num} «${lot.title}»* ${lot.emojis} — занято ${takenSlots}/${lot.slots}`
  ];

  for (let s = 1; s <= lot.slots; s++) {
    const entries = slotEntries(lot, s);

    let cell = '—';

    if (entries.length > 0) {
      cell = entries
        .map((e) => `${mention(e.jid)}${e.half ? '½' : ''}`)
        .join('+');
    }

    const comment = lot.comments?.[s] ? ` 💬 ${lot.comments[s]}` : '';

    lines.push(`${s}: ${cell}${comment}`);
  }

  return lines.join('\n');
}

export function lotMentions(lot) {
  return [...new Set((lot.taken || []).map((e) => e.jid))];
}

export function createLot(botId, groupJid, params) {
  let created;

  mutateLottery(botId, groupJid, (state) => {
    state.lotCounter = state.lotCounter || 0;

    const num = params.num
      ? Number(params.num)
      : state.lotCounter + 1;

    if (num > state.lotCounter) state.lotCounter = num;

    const id = crypto.randomUUID().slice(0, 8);

    const places = (params.places || []).map((p) => {
      const clean = String(p).trim();
      const numVal = Number(clean.replace(/\D/g, ''));

      return {
        label: clean,
        value: clean !== '' && String(numVal) === clean ? numVal : null
      };
    });

    state.lots[id] = {
      id,
      num,
      title: params.title || `Лот ${num}`,
      emojis: params.emojis || '🪙',
      slots: Number(params.slots) || 10,
      half: Boolean(params.half),
      places,
      price: params.price ? Number(params.price) : null,
      kopilkaAdd: params.kopilkaAdd ? Number(params.kopilkaAdd) : null,
      taken: [],
      comments: {},
      closesAt: null,
      status: 'open',
      createdAt: new Date().toISOString(),
      winners: []
    };

    created = state.lots[id];
  });

  if (created && params.durationMs) {
    const closesAt = Date.now() + params.durationMs;

    mutateLottery(botId, groupJid, (s) => {
      if (s.lots[created.id]) s.lots[created.id].closesAt = closesAt;
      return true;
    });

    addEvent({
      botId,
      groupJid,
      type: 'lot-autoclose',
      fireAt: closesAt,
      payload: { lotId: created.id }
    });

    created.closesAt = closesAt;
  }

  return created;
}

export function takeSlot(botId, groupJid, lotId, jid, slot, half) {
  return mutateLottery(botId, groupJid, (state) => {
    const lot = state.lots[lotId];

    if (!lot) return { ok: false, error: 'Лот не найден.' };
    if (lot.status !== 'open') return { ok: false, error: 'Лот закрыт.' };

    if (!slot || slot < 1 || slot > lot.slots) {
      return { ok: false, error: `Номер должен быть от 1 до ${lot.slots}.` };
    }

    if (half && !lot.half) {
      return { ok: false, error: 'В этом лоте нельзя брать половинку.' };
    }

    const entries = slotEntries(lot, slot);

    if (half) {
      if (
        entries.some((e) => !e.half) ||
        entries.filter((e) => e.half).length >= 2
      ) {
        return { ok: false, error: `Номер ${slot} уже занят.` };
      }
    } else if (entries.length > 0) {
      return { ok: false, error: `Номер ${slot} уже занят.` };
    }

    const player = ensurePlayer(state, jid);

    const cost = lot.price
      ? half
        ? Math.ceil(lot.price / 2)
        : lot.price
      : 0;

    player.balance = (player.balance || 0) - cost;
    player.tickets = (player.tickets || 0) + (half ? 0.5 : 1);

    lot.taken.push({ slot, jid, half: Boolean(half) });

    return { ok: true, cost, slot, half };
  });
}

export function releaseSlot(botId, groupJid, lotId, jid, slot) {
  return mutateLottery(botId, groupJid, (state) => {
    const lot = state.lots[lotId];
    if (!lot) return { ok: false, error: 'Лот не найден.' };

    const idx = (lot.taken || []).findIndex(
      (e) => e.slot === slot && e.jid === jid
    );

    if (idx < 0) {
      return { ok: false, error: `Номер ${slot} не занят этим игроком.` };
    }

    const [entry] = lot.taken.splice(idx, 1);

    const player = ensurePlayer(state, jid);

    const refund = lot.price
      ? entry.half
        ? Math.ceil(lot.price / 2)
        : lot.price
      : 0;

    player.balance += refund;
    player.tickets = Math.max(0, (player.tickets || 0) - (entry.half ? 0.5 : 1));

    return { ok: true, refund, slot };
  });
}

export function closeLot(botId, groupJid, lotId) {
  return mutateLottery(botId, groupJid, (state) => {
    const lot = state.lots[lotId];

    if (!lot || lot.status !== 'open') {
      return { ok: false, error: 'Лот уже закрыт.' };
    }

    lot.status = 'closed';
    const untaken = countUntaken(lot);

    return { ok: true, lot, untaken };
  });
}

export function drawLot(botId, groupJid, lotId, winnersCount) {
  return mutateLottery(botId, groupJid, (state) => {
    const lot = state.lots[lotId];

    if (!lot) return { ok: false, error: 'Лот не найден.' };
    if (lot.status !== 'open') {
      return { ok: false, error: 'Лот уже закрыт.' };
    }

    const entries = [...(lot.taken || [])];

    if (entries.length === 0) {
      return { ok: false, error: 'Никто не взял номерки.' };
    }

    for (let i = entries.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [entries[i], entries[j]] = [entries[j], entries[i]];
    }

    const winners = [];
    const seen = new Set();

    for (const entry of entries) {
      if (winners.length >= winnersCount) break;
      if (seen.has(entry.jid)) continue;
      seen.add(entry.jid);
      winners.push(entry.jid);
    }

    const results = winners.map((jid, index) => {
      const place = lot.places[index];
      const player = ensurePlayer(state, jid);
      let prize = null;

      if (place) {
        if (place.value !== null) {
          player.balance += place.value;
          prize = place.value;
        } else {
          prize = place.label;
        }
      }

      return { place: index + 1, jid, prize };
    });

    for (const jid of new Set((lot.taken || []).map((e) => e.jid))) {
      ensurePlayer(state, jid).lots += 1;
    }

    lot.status = 'closed';
    lot.winners = results;

    if (state.kopilka?.enabled && lot.kopilkaAdd) {
      state.kopilka.sum = (state.kopilka.sum || 0) + lot.kopilkaAdd;
    }

    return { ok: true, results, lot };
  });
}

export function awardKopilka(botId, groupJid, targetJid) {
  return mutateLottery(botId, groupJid, (state) => {
    const sum = state.kopilka?.sum || 0;
    if (sum <= 0) return { ok: false, error: 'Копилка пуста.' };

    let jid = targetJid;

    if (!jid) {
      const leader = Object.entries(state.players || {}).sort(
        (a, b) => (b[1].tickets || 0) - (a[1].tickets || 0)
      )[0];

      if (!leader) return { ok: false, error: 'Нет игроков.' };
      jid = leader[0];
    }

    ensurePlayer(state, jid).balance += sum;
    state.kopilka.sum = 0;

    return { ok: true, jid, sum };
  });
}

export function resetPeriod(botId, groupJid) {
  return mutateLottery(botId, groupJid, (state) => {
    for (const p of Object.values(state.players || {})) {
      p.tickets = 0;
      p.lots = 0;
    }

    state.kopilka.sum = 0;
    state.lots = {};

    return { ok: true };
  });
}

export function formatBonusTable(state, mention) {
  const emoji = state.kopilka?.emoji || '🎇';

  const rows = Object.entries(state.players || {})
    .map(([jid, p]) => ({ jid, ...p }))
    .sort((a, b) => (b.tickets || 0) - (a.tickets || 0));

  const lines = rows.map(
    (r) =>
      `${mention(r.jid)}  ${r.tickets || 0}${emoji}/ ${r.lots || 0}/ ${r.balance || 0}`
  );

  lines.push(`Копилка: ${state.kopilka?.sum || 0}`);

  return lines.join('\n');
}