import { getGroupState, setGroupState } from './groupStore.js';

function ensure(users, jid) {
  users[jid] = users[jid] || { points: 1000, images: 0 };
  return users[jid];
}

export function getPointsInfo(botId, groupJid, jid) {
  const state = getGroupState(botId, groupJid);
  const u = state?.rating?.users?.[jid];

  return {
    points: u?.points ?? null,
    images: u?.images || 0
  };
}

export function changePoints(botId, groupJid, jid, delta) {
  const state = getGroupState(botId, groupJid);
  const rating = state?.rating;

  if (!rating?.enabled) {
    return { ok: false, error: 'Рейтинг выключен в этой группе.' };
  }

  rating.users = rating.users || {};
  const u = ensure(rating.users, jid);
  u.points = (u.points ?? 1000) + delta;

  setGroupState(botId, groupJid, { rating });

  return { ok: true, points: u.points };
}

export function countImage(botId, groupJid, jid) {
  const state = getGroupState(botId, groupJid);
  const rating = state?.rating;

  if (!rating) return;

  rating.users = rating.users || {};
  const u = ensure(rating.users, jid);
  u.images = (u.images || 0) + 1;

  setGroupState(botId, groupJid, { rating });
}