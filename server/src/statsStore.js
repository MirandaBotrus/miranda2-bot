import { DatabaseSync } from 'node:sqlite';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

import { getData, updateData } from './storage.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbFile = path.resolve(__dirname, '../data/stats.db');

fs.mkdirSync(path.dirname(dbFile), { recursive: true });

export const db = new DatabaseSync(dbFile);

db.exec(`
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS meta (
    k TEXT PRIMARY KEY,
    v TEXT
  );

  CREATE TABLE IF NOT EXISTS messages (
    group_jid TEXT NOT NULL,
    day TEXT NOT NULL,
    sender_jid TEXT NOT NULL,
    kind TEXT NOT NULL,
    count INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (group_jid, day, sender_jid, kind)
  );

  CREATE TABLE IF NOT EXISTS participants (
    group_jid TEXT PRIMARY KEY,
    joins INTEGER NOT NULL DEFAULT 0,
    leaves INTEGER NOT NULL DEFAULT 0
  );
`);

const stmtUpsertMsg = db.prepare(`
  INSERT INTO messages (group_jid, day, sender_jid, kind, count)
  VALUES (?, ?, ?, ?, ?)
  ON CONFLICT DO UPDATE SET count = count + excluded.count
`);

const stmtUpsertPart = db.prepare(`
  INSERT INTO participants (group_jid, joins, leaves)
  VALUES (?, ?, ?)
  ON CONFLICT(group_jid) DO UPDATE SET
    joins = joins + excluded.joins,
    leaves = leaves + excluded.leaves
`);

// ---------- Однократная миграция из data.json ----------
(function migrateFromJson() {
  const flag = db.prepare(`SELECT 1 AS x FROM meta WHERE k = 'm1'`).get();
  if (flag) return;

  const stats = getData().stats || {};

  for (const [gid, g] of Object.entries(stats)) {
    for (const [day, d] of Object.entries(g.days || {})) {
      for (const [jid, p] of Object.entries(d.per || {})) {
        for (const kind of ['text', 'voice', 'media']) {
          const c = p[kind] || 0;
          if (c > 0) stmtUpsertMsg.run(gid, day, jid, kind, c);
        }
      }
    }

    if (g.joins || g.leaves) {
      stmtUpsertPart.run(gid, g.joins || 0, g.leaves || 0);
    }
  }

  db.prepare(`INSERT INTO meta (k, v) VALUES ('m1', '1')`).run();

  updateData((d) => {
    delete d.stats;
  });
})();

// ---------- API (прежнее) ----------

export function dayKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

export function dayKeysBack(count, offset = 0) {
  const keys = [];

  for (let i = offset; i < count + offset; i++) {
    keys.push(dayKey(new Date(Date.now() - i * 86400000)));
  }

  return keys;
}

export function countMessage(groupJid, senderJid, kind) {
  stmtUpsertMsg.run(groupJid, dayKey(), senderJid, kind, 1);
}

export function countParticipant(groupJid, action) {
  if (action === 'add') stmtUpsertPart.run(groupJid, 1, 0);
  if (action === 'remove') stmtUpsertPart.run(groupJid, 0, 1);
}

export function getStats(groupJid) {
  const totals = { text: 0, voice: 0, media: 0 };

  for (const row of db
    .prepare(
      `SELECT kind, SUM(count) AS c FROM messages WHERE group_jid = ? GROUP BY kind`
    )
    .all(groupJid)) {
    totals[row.kind] = Number(row.c) || 0;
  }

  const per = {};

  for (const row of db
    .prepare(
      `SELECT sender_jid, kind, SUM(count) AS c FROM messages WHERE group_jid = ? GROUP BY sender_jid, kind`
    )
    .all(groupJid)) {
    const p = (per[row.sender_jid] ||= { text: 0, voice: 0, media: 0 });
    p[row.kind] = Number(row.c) || 0;
  }

  const part = db
    .prepare(`SELECT joins, leaves FROM participants WHERE group_jid = ?`)
    .get(groupJid);

  return {
    totals,
    per,
    joins: part?.joins || 0,
    leaves: part?.leaves || 0
  };
}

export function getRangeTop(groupJid, keys) {
  if (!keys || keys.length === 0) return [];

  const placeholders = keys.map(() => '?').join(',');

  return db
    .prepare(
      `SELECT
         sender_jid AS jid,
         SUM(CASE WHEN kind = 'text' THEN count ELSE 0 END) AS text,
         SUM(CASE WHEN kind = 'voice' THEN count ELSE 0 END) AS voice,
         SUM(CASE WHEN kind = 'media' THEN count ELSE 0 END) AS media,
         SUM(count) AS total
       FROM messages
       WHERE group_jid = ? AND day IN (${placeholders})
       GROUP BY sender_jid
       ORDER BY total DESC`
    )
    .all(groupJid, ...keys)
    .map((r) => ({
      jid: r.jid,
      text: Number(r.text) || 0,
      voice: Number(r.voice) || 0,
      media: Number(r.media) || 0,
      total: Number(r.total) || 0
    }));
}