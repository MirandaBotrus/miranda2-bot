import { addEvent, listEvents, cancelEvent } from './scheduler.js';

const TYPES = [
  'trial-warn-2h',
  'group-trial-expire',
  'group-expiry-warn',
  'group-expiry'
];

export function cancelGroupEvents(botId, groupJid) {
  for (const event of listEvents(
    (e) =>
      e.botId === botId &&
      e.groupJid === groupJid &&
      TYPES.includes(e.type)
  )) {
    cancelEvent(event.id);
  }
}

export function scheduleGroupExpiry(botId, groupJid, until, trial) {
  cancelGroupEvents(botId, groupJid);

  if (!until) return;

  if (trial) {
    const warnAt = until - 2 * 3600 * 1000;

    if (warnAt > Date.now()) {
      addEvent({
        botId,
        groupJid,
        type: 'trial-warn-2h',
        fireAt: warnAt
      });
    }

    addEvent({
      botId,
      groupJid,
      type: 'group-trial-expire',
      fireAt: until
    });

    return;
  }

  const marks = [
    { ms: 3 * 86400000, label: '3 дня' },
    { ms: 86400000, label: '1 день' },
    { ms: 12 * 3600000, label: '12 часов' },
    { ms: 2 * 3600000, label: '2 часа' }
  ];

  for (const mark of marks) {
    const at = until - mark.ms;

    if (at > Date.now()) {
      addEvent({
        botId,
        groupJid,
        type: 'group-expiry-warn',
        fireAt: at,
        payload: { label: mark.label, until }
      });
    }
  }

  addEvent({ botId, groupJid, type: 'group-expiry', fireAt: until });
}