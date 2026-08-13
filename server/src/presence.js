const state = {};

export function presenceSet(botId, chatJid, participant, status) {
  state[botId] = state[botId] || {};
  state[botId][chatJid] = { participant, status, ts: Date.now() };
}

export function presenceGet(botId, chatJid) {
  const e = state[botId]?.[chatJid];

  if (!e) return null;

  // «в сети» старше 90 секунд считаем неактуальным
  if (e.status === 'available' && Date.now() - e.ts > 90000) {
    return { ...e, status: 'unavailable' };
  }

  return e;
}
export function presenceAll(botId) {
  return state[botId] || {};
}