import { config } from './config.js';
import { getData } from './storage.js';

export function normalizeDigits(value) {
  return String(value || '').replace(/\D/g, '');
}

export function mentionedJids(message) {
  return (
    message?.message?.extendedTextMessage?.contextInfo?.mentionedJid ||
    []
  );
}

export function quotedParticipant(message) {
  return (
    message?.message?.extendedTextMessage?.contextInfo?.participant ||
    null
  );
}

export function phoneToJid(value) {
  const digits = normalizeDigits(value);
  if (!digits) return null;
  return `${digits}@s.whatsapp.net`;
}

export function isOwnerSender(senderJid) {
  const data = getData();
  const ownerPhone = normalizeDigits(config.ownerPhone);
  const senderNorm = normalizeDigits(senderJid);

  return Boolean(
    (data.ownerJid && senderJid === data.ownerJid) ||
      (ownerPhone && senderNorm === ownerPhone)
  );
}

export async function isGroupAdmin(sock, groupJid, senderJid) {
  try {
    const meta = await sock.groupMetadata(groupJid);
    const participant = meta.participants.find(
      (p) => p.id === senderJid
    );
    if (participant?.admin) return true;
  } catch {}

  return isOwnerSender(senderJid);
}

export async function getAllParticipants(sock, groupJid) {
  const meta = await sock.groupMetadata(groupJid);
  return meta.participants.map((p) => p.id);
}

export function parseDurationMs(args) {
  const text = (
    Array.isArray(args) ? args.join(' ') : String(args || '')
  ).toLowerCase();

  const match = text.match(
    /(\d+)\s*(сек|секунд\w*|мин|минут\w*|час\w*|ч|д|день\w*)/
  );

  if (match) {
    const value = Number(match[1]);
    const unit = match[2];

    if (unit.startsWith('сек')) return value * 1000;
    if (unit.startsWith('мин')) return value * 60000;
    if (unit.startsWith('час') || unit === 'ч') return value * 3600000;
    if (
      unit === 'д' ||
      unit.startsWith('дн') ||
      unit.startsWith('дня') ||
      unit.startsWith('дней')
    ) {
      return value * 86400000;
    }
  }

  // «через 10» / «на 5» без единицы — по-человечески считаем минутами
  const bare = text.match(/(?:через|на)\s+(\d+)(?!\s*\d)/);
  if (bare) return Number(bare[1]) * 60000;

  return null;
}

export function parseDailyTime(args) {
  const text = Array.isArray(args) ? args.join(' ') : String(args || '');
  const match = text.match(/(\d{1,2})[:.](\d{2})/);

  if (!match) return null;

  const h = Number(match[1]);
  const m = Number(match[2]);

  if (h > 23 || m > 59) return null;

  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function classifyMessage(message) {
  const m = message?.message || {};

  if (m.audioMessage) return 'voice';

  if (
    m.imageMessage ||
    m.videoMessage ||
    m.stickerMessage ||
    m.documentMessage
  ) {
    return 'media';
  }

  return 'text';
}
export function formatPhone(value) {
  const d = normalizeDigits(value);
  if (!d) return String(value || '');

  if (d.length === 11 && (d[0] === '7' || d[0] === '8')) {
    const p = d[0] === '8' ? '7' + d.slice(1) : d;
    return `+7 ${p.slice(1, 4)} ${p.slice(4, 7)}-${p.slice(7, 9)}-${p.slice(9)}`;
  }

  if (d.length > 13) return `ID …${d.slice(-4)}`;

  return `+${d}`;
}

export function humanJid(jid) {
  if (!jid) return '';

  const [user, domain] = String(jid).split('@');
  const digits = user.split(':')[0].replace(/\D/g, '');

  if (domain === 'lid' || digits.length > 13) {
    return `ID …${digits.slice(-4)}`;
  }

  return formatPhone(digits);
}
export async function isBotAdmin(sock, groupJid) {
  try {
    const meta = await sock.groupMetadata(groupJid);
    const me = sock.user || {};

    const candidates = new Set();

    for (const jid of [me.id, me.lid, me.pn]) {
      if (jid) {
        candidates.add(String(jid).split('@')[0].split(':')[0]);
      }
    }

    const self = (meta.participants || []).find((p) =>
      candidates.has(String(p.id || '').split('@')[0].split(':')[0])
    );

    console.log(
      '[isBotAdmin]',
      groupJid,
      '| мои id:',
      [...candidates].join(',') || '(пусто)',
      '| нашёл себя:',
      self ? self.id : 'НЕТ',
      '| admin:',
      self ? self.admin : '-'
    );

    return Boolean(self?.admin);
  } catch (error) {
    console.log('[isBotAdmin] ошибка:', error.message);
    return false;
  }
}