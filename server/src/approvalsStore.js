import crypto from 'crypto';

import { getData, updateData } from './storage.js';
import { addToHistory, updateInHistory } from './approvalsHistory.js';
export function listApprovals() {
  return getData().approvals || [];
}

export function getApproval(id) {
  return listApprovals().find((a) => a.id === id);
}

export function createApproval(payload) {
  const rec = {
    id: crypto.randomUUID(),
    status: 'new',
    createdAt: new Date().toISOString(),
    ...payload
  };

  updateData((data) => {
    data.approvals = data.approvals || [];
    data.approvals.unshift(rec);
	    addToHistory(rec);
  });

  return rec;
}

export function setApprovalStatus(id, status) {
  updateData((data) => {
    data.approvals = (data.approvals || []).map((a) =>
      a.id === id ?         (() => {
          const updated = { ...a, status };
          updateInHistory(a.id, { status });
          return updated;
        })() : a
    );
  });
}

export function isGroupApproved(botId, groupJid) {
  const rec = (getData().approvedGroups?.[botId] || {})[groupJid];
  if (!rec) return false;
  if (rec.until && rec.until < Date.now()) return false;
  return true;
}

export function approveGroup(botId, groupJid, until, trial = false) {
  updateData((data) => {
    data.approvedGroups = data.approvedGroups || {};
    data.approvedGroups[botId] = data.approvedGroups[botId] || {};
    data.approvedGroups[botId][groupJid] = {
      addedAt: Date.now(),
      until: until || null,
      trial: Boolean(trial)
    };
  });
}

export function unapproveGroup(botId, groupJid) {
  updateData((data) => {
    if (data.approvedGroups?.[botId]) {
      delete data.approvedGroups[botId][groupJid];
    }
  });
}