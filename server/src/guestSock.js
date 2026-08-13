// GUEST — управление Baileys-сокетами гостей (QR, подключение)
import {
  makeWASocket,
  useMultiFileAuthState,
  DisconnectReason
} from '@whiskeysockets/baileys';
import pino from 'pino';
import path from 'path';
import fs from 'fs';

import { ingest, ingestUpdates } from './waStore.js';
import { config } from './config.js';

const sockets = new Map();
const state = new Map(); // { qr, status, error }

function authDir(guestId) {
  const dir = path.join(process.cwd(), 'data', 'guests', guestId);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function setState(guestId, patch) {
  const cur = state.get(guestId) || { status: 'disconnected' };
  state.set(guestId, { ...cur, ...patch });
}

export function getGuestState(guestId) {
  return state.get(guestId) || { status: 'disconnected' };
}

export function getGuestSock(guestId) {
  return sockets.get(guestId) || null;
}

export async function connectGuest(guest) {
  if (sockets.has(guest.id)) return;

  setState(guest.id, { status: 'connecting' });

  const { state: auth, saveCreds } = await useMultiFileAuthState(
    authDir(guest.id)
  );

  const sock = makeWASocket({
    logger: pino({ level: 'silent' }),
    auth,
    printQRInTerminal: false,
    browser: ['Миранда Гость', 'Chrome', '1.0']
  });

  sockets.set(guest.id, sock);

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', (u) => {
    const { connection, qr, lastDisconnect } = u;

    if (qr) setState(guest.id, { qr, status: 'qr' });

    if (connection === 'open') {
      setState(guest.id, { qr: null, status: 'connected' });
      console.log(`[guest] ${guest.name} подключён`);
    }

    if (connection === 'close') {
      const code = lastDisconnect?.error?.output?.statusCode;
      sockets.delete(guest.id);

      if (code !== DisconnectReason.loggedOut) {
        setTimeout(() => connectGuest(guest).catch(() => {}), 3000);
      } else {
        setState(guest.id, { status: 'loggedOut', qr: null });
      }
    }
  });

  sock.ev.on('messages.upsert', async (up) => {
    for (const m of up.messages || []) {
      try {
        await ingest({ id: guest.id }, sock, m);
      } catch {}
    }
  });

  sock.ev.on('messages.update', (updates) => {
    try {
      ingestUpdates({ id: guest.id }, updates);
    } catch {}
  });
}

export function disconnectGuest(guestId) {
  const sock = sockets.get(guestId);
  if (sock) {
    try {
      sock.end(new Error('manual'));
    } catch {}
    sockets.delete(guestId);
  }
  setState(guestId, { status: 'disconnected', qr: null });
}