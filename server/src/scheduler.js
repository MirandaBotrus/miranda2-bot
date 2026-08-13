import crypto from 'crypto';

import { getData, updateData } from './storage.js';

const handlers = new Map();
const armed = new Map();

export function on(type, fn) {
  handlers.set(type, fn);
}

function persistUpsert(event) {
  updateData((data) => {
    data.schedules = data.schedules || [];
    const index = data.schedules.findIndex((e) => e.id === event.id);

    if (index >= 0) data.schedules[index] = event;
    else data.schedules.push(event);
  });
}

function persistRemove(id) {
  updateData((data) => {
    data.schedules = (data.schedules || []).filter((e) => e.id !== id);
  });
}

export function nextDailyAt(timeHHMM) {
  const [h, m] = timeHHMM.split(':').map(Number);
  const now = new Date();
  const target = new Date(now);
  target.setHours(h, m, 0, 0);
  if (target <= now) target.setDate(target.getDate() + 1);
  return target.getTime();
}

function arm(event) {
  const delay = event.fireAt - Date.now();

  if (delay <= 0) {
    fire(event);
    return;
  }

  const clamped = Math.min(delay, 2147000000);

  const timer = setTimeout(() => {
    if (Date.now() >= event.fireAt) fire(event);
    else arm(event);
  }, clamped);

  timer.unref?.();
  armed.set(event.id, timer);
}

async function fire(event) {
  armed.delete(event.id);

  if (event.daily) {
    event.fireAt = nextDailyAt(event.daily);
    persistUpsert(event);
    arm(event);
  } else {
    persistRemove(event.id);
  }

  const fn = handlers.get(event.type);

  if (fn) {
    try {
      await fn(event);
    } catch (error) {
      console.error(`Ошибка таймера "${event.type}":`, error);
    }
  }
}

export function addEvent(event) {
  event.id = event.id || crypto.randomUUID();
  persistUpsert(event);
  arm(event);
  return event;
}

export function listEvents(filter) {
  const data = getData();
  return (data.schedules || []).filter(filter || (() => true));
}

export function cancelEvent(id) {
  const timer = armed.get(id);
  if (timer) clearTimeout(timer);
  armed.delete(id);
  persistRemove(id);
}

export function initScheduler() {
  const data = getData();
  for (const event of data.schedules || []) {
    arm(event);
  }
}