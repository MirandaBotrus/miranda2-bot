// GUEST — хранилище гостей веб-клиента
import { getData, updateData } from './storage.js';
import { randomBytes } from 'crypto';

export function listGuests() {
  return getData().guests || [];
}

export function findGuestByToken(token) {
  return (getData().guests || []).find((g) => g.token === token) || null;
}

export function findGuest(id) {
  return (getData().guests || []).find((g) => g.id === id) || null;
}

export function createGuest(name) {
  const id = 'guest_' + randomBytes(6).toString('hex');
  const token = randomBytes(24).toString('hex');
  const guest = { id, token, name: name || 'Друг', botId: id, createdAt: Date.now() };

  updateData((d) => {
    d.guests = d.guests || [];
    d.guests.push(guest);
  });

  return guest;
}

export function removeGuest(id) {
  updateData((d) => {
    d.guests = (d.guests || []).filter((g) => g.id !== id);
  });
}