import { getGroupState, setGroupState } from './groupStore.js';
import { features } from './features/loader.js';
import { getFeatureSettings } from './whatsapp.js';

const TITLES = [
  [0, 'Бомж'],
  [100, 'Бродяга'],
  [500, 'Крестьянин'],
  [1000, 'Торговец'],
  [2500, 'Ремесленник'],
  [5000, 'Дворянин'],
  [10000, 'Барон'],
  [20000, 'Граф'],
  [35000, 'Герцог'],
  [50000, 'Князь'],
  [75000, 'Король'],
  [100000, 'Император']
];

export function getTitle(points) {
  let title = TITLES[0][1];
  for (const [min, name] of TITLES) {
    if (points >= min) title = name;
  }
  return title;
}

export function getNextTitle(points) {
  for (const [min, name] of TITLES) {
    if (points < min) return { min, name };
  }
  return null;
}

export function getRatingSettings(bot) {
  const feature = features.get('rating');
  return getFeatureSettings(feature, bot);
}

export function isRatingEnabled(botId, groupJid) {
  return Boolean(getGroupState(botId, groupJid).rating?.enabled);
}

export function setRatingEnabled(botId, groupJid, enabled) {
  const state = getGroupState(botId, groupJid);
  const rating = state.rating || { enabled: false, users: {} };
  setGroupState(botId, groupJid, { rating: { ...rating, enabled } });
}

export function getPoints(botId, groupJid, jid) {
  const state = getGroupState(botId, groupJid);
  const rating = state.rating;
  if (!rating?.enabled) return null;

  const base = getRatingSettings({ id: botId }).basePoints ?? 1000;

  return rating.users?.[jid]?.points ?? base;
}

export function addPoints(botId, groupJid, jid, delta) {
  const state = getGroupState(botId, groupJid);
  const rating = state.rating || { enabled: false, users: {} };
  if (!rating.enabled) return null;

  const base = getRatingSettings({ id: botId }).basePoints ?? 1000;

  rating.users = rating.users || {};
  const user = rating.users[jid] || { points: base };
  user.points = Math.max(0, user.points + delta);
  rating.users[jid] = user;

  setGroupState(botId, groupJid, { rating });
  return user.points;
}

export function resetPoints(botId, groupJid, jid) {
  const state = getGroupState(botId, groupJid);
  const rating = state.rating || { enabled: false, users: {} };
  if (!rating.enabled) return null;

  rating.users = rating.users || {};
  rating.users[jid] = { points: 0 };

  setGroupState(botId, groupJid, { rating });
  return 0;
}

export function getRatingPlace(botId, groupJid, jid) {
  const state = getGroupState(botId, groupJid);
  const users = Object.entries(state.rating?.users || {})
    .map(([id, u]) => ({ id, points: u.points }))
    .sort((a, b) => b.points - a.points);

  const index = users.findIndex((u) => u.id === jid);
  return index >= 0 ? index + 1 : null;
}