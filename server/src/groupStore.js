// groupStore.js
import { getData, updateData } from './storage.js';

function key(botId, groupJid) {
  return `${botId}:${groupJid}`;
}

export function getGroupState(botId, groupJid) {
  const data = getData();
  data.groupStates = data.groupStates || {};
  data.groupStates[key(botId, groupJid)] ||= {};
  return data.groupStates[key(botId, groupJid)];
}

export function setGroupState(botId, groupJid, patch) {
  updateData((data) => {
    data.groupStates = data.groupStates || {};
    const k = key(botId, groupJid);
    data.groupStates[k] = { ...(data.groupStates[k] || {}), ...patch };
  });
}