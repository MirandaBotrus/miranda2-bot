import { getData, updateData } from './storage.js';

export function rememberLid(jid, info) {
  if (!jid) return;

  updateData((data) => {
    data.lidMap = data.lidMap || {};
    data.lidMap[jid] = { ...(data.lidMap[jid] || {}), ...info };
  });
}

export function recallLid(jid) {
  return getData().lidMap?.[jid] || null;
}