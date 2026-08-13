import { getData, updateData } from './storage.js';

function norm(jid) {
  return String(jid || '')
    .split('@')[0]
    .split(':')[0]
    .replace(/\D/g, '');
}

export function isBanned(botId, senderJid) {
  const list = getData().bans?.[botId] || [];
  const senderNorm = norm(senderJid);

  return list.some(
    (b) => b.jid === senderJid || (b.norm && b.norm === senderNorm)
  );
}

export function addBan(botId, jid) {
  updateData((data) => {
    data.bans = data.bans || {};
    const list = data.bans[botId] || [];

    if (!list.some((b) => b.jid === jid)) {
      list.push({ jid, norm: norm(jid) });
    }

    data.bans[botId] = list;
  });
}

export function removeBan(botId, jid) {
  updateData((data) => {
    data.bans = data.bans || {};
    data.bans[botId] = (data.bans[botId] || []).filter(
      (b) => b.jid !== jid && b.norm !== norm(jid)
    );
  });
}

export function listBans(botId) {
  return getData().bans?.[botId] || [];
}