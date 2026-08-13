import { DatabaseSync } from 'node:sqlite';
import fs from 'fs';
import path from 'path';
import { downloadMediaMessage } from '@whiskeysockets/baileys';
import { config } from './config.js';
import { getPlugins } from './plugins.js';
const groupNames = new Map();

const dbPath = path.join(path.dirname(config.dataFile), 'wa.db');

fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const db = new DatabaseSync(dbPath);

db.exec('PRAGMA journal_mode = WAL;');
db.exec(`
  CREATE TABLE IF NOT EXISTS chats (
    botId TEXT, jid TEXT, name TEXT, isGroup INTEGER, lastTs INTEGER,
    PRIMARY KEY (botId, jid)
  );
  CREATE TABLE IF NOT EXISTS messages (
    botId TEXT, id TEXT, chatJid TEXT, senderJid TEXT, ts INTEGER,
    kind TEXT, text TEXT, mediaPath TEXT, fromMe INTEGER,
    forwarded INTEGER, deleted INTEGER DEFAULT 0,
    PRIMARY KEY (botId, id)
  );
  CREATE INDEX IF NOT EXISTS idx_msg ON messages(botId, chatJid, ts);
`);
db.exec(`
  CREATE TABLE IF NOT EXISTS reads (
    botId TEXT, jid TEXT, ts INTEGER,
    PRIMARY KEY (botId, jid)
  );
`);
db.exec(`
  CREATE TABLE IF NOT EXISTS contacts (
    jid TEXT PRIMARY KEY,
    name TEXT,
    ts INTEGER
  );
`);
db.exec(`
  CREATE TABLE IF NOT EXISTS hidden (
    botId TEXT, jid TEXT, hash TEXT, ts INTEGER,
    PRIMARY KEY (botId, jid)
  );
`);
for (const col of [
  'raw TEXT',
  'quoteId TEXT',
  'quoteText TEXT',
  'quoteSender TEXT',
  'status INTEGER DEFAULT 0'
]) {
  try {
    db.exec(`ALTER TABLE messages ADD COLUMN ${col}`);
  } catch {}
}
try {
  db.exec('ALTER TABLE messages ADD COLUMN origText TEXT');
} catch {}

try {
  db.exec('ALTER TABLE messages ADD COLUMN edited INTEGER DEFAULT 0');
} catch {}

try {
  db.exec('ALTER TABLE messages ADD COLUMN once INTEGER DEFAULT 0');
} catch {}
db.exec(`
  CREATE TABLE IF NOT EXISTS receipts (
    botId TEXT, msgId TEXT, userJid TEXT, status INTEGER, ts INTEGER,
    PRIMARY KEY (botId, msgId, userJid)
  );
  CREATE TABLE IF NOT EXISTS pins (
    botId TEXT, chatJid TEXT, msgId TEXT, text TEXT, sender TEXT, ts INTEGER,
    PRIMARY KEY (botId, chatJid, msgId)
  );
`);
try {
  db.exec('ALTER TABLE chats ADD COLUMN lastText TEXT');
} catch {}
try {
  db.exec('ALTER TABLE chats ADD COLUMN pinned INTEGER DEFAULT 0');
} catch {}
try {
  db.exec('ALTER TABLE messages ADD COLUMN starred INTEGER DEFAULT 0');
} catch {}

try {
  db.exec('ALTER TABLE messages ADD COLUMN transcript TEXT');
} catch {}
export function upsertChat(botId, jid, { name, isGroup, ts, lastText }) {
  const ex = db
    .prepare('SELECT * FROM chats WHERE botId = ? AND jid = ?')
    .get(botId, jid);

  db.prepare(
    `INSERT OR REPLACE INTO chats
     (botId, jid, name, isGroup, lastTs, lastText)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    botId,
    jid,
    name || ex?.name || jid.split('@')[0],
    isGroup ? 1 : 0,
    ts,
    lastText ?? ex?.lastText ?? ''
  );
}

export function upsertMessage(botId, m) {
  db.prepare(
    `INSERT OR REPLACE INTO messages
     (botId, id, chatJid, senderJid, ts, kind, text, mediaPath, fromMe,
      forwarded, deleted, raw, quoteId, quoteText, quoteSender, status, once)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)`
  ).run(
    botId,
    m.id,
    m.chatJid,
    m.senderJid,
    m.ts,
    m.kind,
    m.text || '',
    m.mediaPath || '',
    m.fromMe ? 1 : 0,
    m.forwarded ? 1 : 0,
    m.raw || '',
    m.quoteId || '',
    m.quoteText || '',
    m.quoteSender || '',
    m.status || 0,
    m.once ? 1 : 0
  );
}

export function findMessage(botId, id) {
  return db
    .prepare('SELECT * FROM messages WHERE botId = ? AND id = ?')
    .get(botId, id);
}

export function markDeleted(botId, id) {
  db.prepare(
    'UPDATE messages SET deleted = 1 WHERE botId = ? AND id = ?'
  ).run(botId, id);
}

export function listChats(botId, filter) {
  let sql = `
    SELECT c.*, COALESCE(r.ts, 0) AS readTs,
      (SELECT COUNT(*) FROM messages m
         WHERE m.botId = c.botId AND m.chatJid = c.jid
           AND m.fromMe = 0 AND m.ts > COALESCE(r.ts, 0)) AS unread
    FROM chats c
    LEFT JOIN reads r ON r.botId = c.botId AND r.jid = c.jid
        WHERE c.botId = ?
      AND c.jid NOT IN (SELECT jid FROM hidden WHERE botId = c.botId)`;

  if (filter === 'groups') sql += ' AND c.isGroup = 1';
  if (filter === 'private') sql += ' AND c.isGroup = 0';

    sql += ' ORDER BY c.pinned DESC, c.lastTs DESC LIMIT 200';

  return db.prepare(sql).all(botId);
}

export function listMessages(botId, chatJid, limit = 100) {
  return db
    .prepare(
      `SELECT * FROM messages WHERE botId = ? AND chatJid = ?
       ORDER BY ts DESC LIMIT ?`
    )
    .all(botId, chatJid, limit)
    .reverse();
}
export function markRead(botId, jid, ts) {
  db.prepare(
    'INSERT OR REPLACE INTO reads (botId, jid, ts) VALUES (?, ?, ?)'
  ).run(botId, jid, ts);
}
export function upsertContact(jid, name) {
  if (!jid || !name) return;

  db.prepare(
    `INSERT INTO contacts (jid, name, ts) VALUES (?, ?, ?)
     ON CONFLICT(jid) DO UPDATE SET name = excluded.name, ts = excluded.ts`
  ).run(jid, name, Date.now());
}

export function getContacts() {
  const rows = db.prepare('SELECT jid, name FROM contacts').all();
  const map = {};

  for (const r of rows) map[r.jid] = r.name;

  return map;
}
// ---------- Приём сообщений из WhatsApp ----------
export async function ingest(bot, sock, message) {
  try {
    const key = message.key || {};
    const jid = key.remoteJid;

    if (!jid || jid.endsWith('@broadcast')) return;

    const isGroup = jid.endsWith('@g.us');
    const m = message.message || {};
    // DEBUG: структура «пустых» сообщений
    if (
      !m.conversation &&
      !m.extendedTextMessage &&
      !m.imageMessage &&
      !m.videoMessage &&
      !m.audioMessage &&
      !m.stickerMessage
    ) {
      console.log(
        '[waStore] НЕОБЫЧНОЕ сообщение:',
        JSON.stringify(m).slice(0, 700)
      );
    }
	    // ---------- Новые форматы WhatsApp (Baileys 7) ----------
    // Зашифрованная правка: Baileys 7 не расшифровывает — не создаём пустой пузырь
    if (m.secretEncryptedMessage) {
      return;
    }

    // Пустое сообщение = одноразовое фото/видео в этой версии Baileys
    if (!Object.keys(m).length) {
      const tsOnce =
        Number(message.messageTimestamp?.low ?? message.messageTimestamp) *
          1000 || Date.now();

      upsertMessage(bot.id, {
        id: key.id,
        chatJid: jid,
        senderJid: key.participant || jid,
        ts: tsOnce,
        kind: 'other',
        text: '📸 Одноразовое сообщение',
        mediaPath: '',
        fromMe: key.fromMe,
        once: 1
      });

      upsertChat(bot.id, jid, {
        name: isGroup ? groupNames.get(jid) : message.pushName,
        isGroup,
        ts: tsOnce,
        lastText: '📸 Одноразовое сообщение'
      });

      return;
    }
    // Удаление (revoke) — помечаем, но содержимое остаётся
    const proto = m.protocolMessage;

    if (proto?.key?.id) {
      // Это ПРАВКА сообщения — обновляем текст, НЕ помечаем удалённым
      if (proto.editedMessage) {
        const newText =
          proto.editedMessage?.conversation ||
          proto.editedMessage?.extendedTextMessage?.text ||
          '(изменено)';

        applyEdit(bot.id, proto.key.id, newText);

        return;
      }

      // Иначе это удаление
      const orig = findMessage(bot.id, proto.key.id);
      markDeleted(bot.id, proto.key.id);

      const p = getPlugins(bot.id);

      if (p.antiDelete && p.antiDeleteNotify && orig && config.ownerPhone) {
        const ownerJid = `${String(config.ownerPhone).replace(
          /\D/g,
          ''
        )}@s.whatsapp.net`;

        await sock
          .sendMessage(ownerJid, {
            text:
              `🚫 *Удалённое сообщение*\n\n` +
              `👥 Чат: ${jid}\n` +
              `👤 Автор: ${orig.senderJid}\n` +
              `📝 ${orig.text || `(медиа: ${orig.kind})`}`
          })
          .catch(() => {});
      }

      return;
    }

       // ---------- Одноразовые сообщения (view once) ----------
    let mm = m;
    let once = false;

    const voWrap =
      m.viewOnceMessage?.message ||
      m.viewOnceMessageV2?.message ||
      m.viewOnceMessageV2Extension?.message ||
      null;

    if (voWrap) {
      mm = voWrap;
      once = true;
    }

    if (
      mm.imageMessage?.viewOnce ||
      mm.videoMessage?.viewOnce ||
      mm.audioMessage?.viewOnce
    ) {
      once = true;
    }

    let kind = mm.conversation || mm.extendedTextMessage
      ? 'text'
      : mm.imageMessage
      ? 'image'
      : mm.audioMessage
      ? 'audio'
      : mm.videoMessage
      ? 'video'
      : mm.stickerMessage
      ? 'sticker'
      : 'other';

    let text =
      mm.conversation ||
      mm.extendedTextMessage?.text ||
      mm.imageMessage?.caption ||
      mm.videoMessage?.caption ||
      '';

    let mediaPath = '';

    const plug = getPlugins(bot.id);

    // Плагин выключен — не сохраняем медиа, только плашка
    if (once && !plug.antiViewOnce) {
      kind = 'other';
      text = '📸 Одноразовое сообщение';
    }

    if (['image', 'audio', 'video', 'sticker'].includes(kind)) {
      try {
        const dlMsg = once ? { ...message, message: mm } : message;
        const buf = await downloadMediaMessage(dlMsg, 'buffer', {});

        const ext =
          kind === 'image' ? 'jpg'
          : kind === 'audio' ? 'ogg'
          : kind === 'video' ? 'mp4'
          : 'webp';

        const dir = path.join(
          path.dirname(config.dataFile),
          'media',
          bot.id
        );

        fs.mkdirSync(dir, { recursive: true });

        mediaPath = path.join(dir, `${key.id}.${ext}`);
        fs.writeFileSync(mediaPath, buf);
      } catch {}
    }

    const ts =
      Number(message.messageTimestamp?.low ?? message.messageTimestamp) *
        1000 || Date.now();
    if (message.pushName) {
      upsertContact(key.participant || jid, message.pushName);
    }
	    const ctxInfo =
      m.extendedTextMessage?.contextInfo ||
      m.imageMessage?.contextInfo ||
      m.videoMessage?.contextInfo ||
      m.audioMessage?.contextInfo ||
      null;

    const qm = ctxInfo?.quotedMessage || null;

    const quoteText = qm
      ? qm.conversation ||
        qm.extendedTextMessage?.text ||
        qm.imageMessage?.caption ||
        qm.videoMessage?.caption ||
        '(медиа)'
      : '';
    upsertMessage(bot.id, {
      id: key.id,
      chatJid: jid,
      senderJid: key.participant || jid,
      ts,
      kind,
      text,
      mediaPath,
      once,
      fromMe: key.fromMe,
      forwarded:
        m.extendedTextMessage?.contextInfo?.isForwarded ||
        m.imageMessage?.contextInfo?.isForwarded,
		      raw: JSON.stringify(message),
      quoteId: ctxInfo?.stanzaId || '',
      quoteText,
      quoteSender: ctxInfo?.participant || ''
    });
    let chatName;

    if (isGroup) {
      chatName = groupNames.get(jid);

      if (!chatName) {
        try {
          const meta = await sock.groupMetadata(jid);
          chatName = meta.subject;
          groupNames.set(jid, chatName);
        } catch {}
      }
    }
            upsertChat(bot.id, jid, {
      name: isGroup ? chatName : message.pushName,
      isGroup,
      ts,
      lastText: text || `(${kind})`
    });
  } catch (e) {
    console.log('[waStore] ingest error:', e.message);
  }
} // <--- ВОТ ЭТА СКОБКА ЗАКРЫВАЕТ ФУНКЦИЮ ingest
  export function updateMessageText(botId, id, text) {
  db.prepare('UPDATE messages SET text = ? WHERE botId = ? AND id = ?').run(
    text,
    botId,
    id
  );
}

export function ingestUpdates(bot, updates) {
  for (const u of updates || []) {
    const st = u?.update?.status;

    if (st == null || !u?.key?.id || !u.key.fromMe) continue;

    db.prepare(
      'UPDATE messages SET status = MAX(COALESCE(status, 0), ?) WHERE botId = ? AND id = ?'
    ).run(st, bot.id, u.key.id);

    upsertReceipt(bot.id, u.key.id, u.update.userJid || u.key.remoteJid, st);
  }
}

export function upsertReceipt(botId, msgId, userJid, status) {
  db.prepare(
    `INSERT INTO receipts (botId, msgId, userJid, status, ts) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(botId, msgId, userJid) DO UPDATE SET
       status = MAX(receipts.status, excluded.status), ts = excluded.ts`
  ).run(botId, msgId, userJid, status, Date.now());
}

export function getReceipts(botId, msgId) {
  return db
    .prepare('SELECT * FROM receipts WHERE botId = ? AND msgId = ? ORDER BY ts')
    .all(botId, msgId);
}

export function getPins(botId, chatJid) {
  return db
    .prepare('SELECT * FROM pins WHERE botId = ? AND chatJid = ? ORDER BY ts DESC')
    .all(botId, chatJid);
}

export function upsertPin(botId, chatJid, msgId, text, sender, ts) {
  db.prepare(
    'INSERT OR REPLACE INTO pins (botId, chatJid, msgId, text, sender, ts) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(botId, chatJid, msgId, text, sender, ts);
}

export function deletePin(botId, chatJid, msgId) {
  db.prepare(
    'DELETE FROM pins WHERE botId = ? AND chatJid = ? AND msgId = ?'
  ).run(botId, chatJid, msgId);
}
export function setChatPinned(botId, jid, pinned) {
  db.prepare(
    'UPDATE chats SET pinned = ? WHERE botId = ? AND jid = ?'
  ).run(pinned ? 1 : 0, botId, jid);
}

export function deleteChat(botId, jid) {
  db.prepare('DELETE FROM messages WHERE botId = ? AND chatJid = ?').run(
    botId,
    jid
  );
  db.prepare('DELETE FROM reads WHERE botId = ? AND jid = ?').run(botId, jid);
  db.prepare('DELETE FROM pins WHERE botId = ? AND chatJid = ?').run(
    botId,
    jid
  );
  db.prepare('DELETE FROM chats WHERE botId = ? AND jid = ?').run(botId, jid);
}
export function listMedia(botId, chatJid, limit = 60) {
  return db
    .prepare(
      `SELECT id, kind, mediaPath, ts, senderJid FROM messages
       WHERE botId = ? AND chatJid = ? AND mediaPath != ''
         AND kind IN ('image', 'video')
       ORDER BY ts DESC LIMIT ?`
    )
    .all(botId, chatJid, limit);
}
export function setStarred(botId, id, on) {
  db.prepare(
    'UPDATE messages SET starred = ? WHERE botId = ? AND id = ?'
  ).run(on ? 1 : 0, botId, id);
}

export function listStars(botId, chatJid) {
  return db
    .prepare(
      'SELECT * FROM messages WHERE botId = ? AND chatJid = ? AND starred = 1 ORDER BY ts DESC'
    )
    .all(botId, chatJid);
}

export function updateTranscript(botId, id, text) {
  db.prepare(
    'UPDATE messages SET transcript = ? WHERE botId = ? AND id = ?'
  ).run(text, botId, id);
}
export function deleteMessageRow(botId, id) {
  db.prepare('DELETE FROM messages WHERE botId = ? AND id = ?').run(
    botId,
    id
  );
}
 export function hideChat(botId, jid, hash) {
  db.prepare(
    'INSERT OR REPLACE INTO hidden (botId, jid, hash, ts) VALUES (?, ?, ?, ?)'
  ).run(botId, jid, hash, Date.now());
}

export function unhideChatRow(botId, jid) {
  db.prepare('DELETE FROM hidden WHERE botId = ? AND jid = ?').run(
    botId,
    jid
  );
}

export function listHiddenRows(botId) {
  return db.prepare('SELECT jid, hash FROM hidden WHERE botId = ?').all(botId);
}

export function listChatsByIds(botId, jids) {
  if (!jids.length) return [];

  const ph = jids.map(() => '?').join(',');

  return db
    .prepare(
      `SELECT c.*, COALESCE(r.ts, 0) AS readTs,
        (SELECT COUNT(*) FROM messages m
           WHERE m.botId = c.botId AND m.chatJid = c.jid
             AND m.fromMe = 0 AND m.ts > COALESCE(r.ts, 0)) AS unread
       FROM chats c
       LEFT JOIN reads r ON r.botId = c.botId AND r.jid = c.jid
       WHERE c.botId = ? AND c.jid IN (${ph})
       ORDER BY c.lastTs DESC`
    )
    .all(botId, ...jids);
}
export function applyEdit(botId, id, newText) {
  const row = db
    .prepare('SELECT text, origText FROM messages WHERE botId = ? AND id = ?')
    .get(botId, id);

  if (!row) return;

  const orig = row.origText || row.text || '';

  db.prepare(
    'UPDATE messages SET text = ?, origText = ?, edited = 1 WHERE botId = ? AND id = ?'
  ).run(newText, orig, botId, id);
}
