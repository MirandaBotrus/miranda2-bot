import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

const dbPath = path.join(process.cwd(), 'data', 'miranda.db');

fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const db = new Database(dbPath);

// Включаем WAL-режим для лучшей производительности
db.pragma('journal_mode = WAL');

// Создаём таблицы
db.exec(`
  CREATE TABLE IF NOT EXISTS bots (
    id TEXT PRIMARY KEY,
    name TEXT,
    phone TEXT,
    connected INTEGER DEFAULT 0,
    createdAt INTEGER
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT
  );

  CREATE TABLE IF NOT EXISTS groups (
    botId TEXT,
    groupJid TEXT,
    name TEXT,
    size INTEGER,
    approval TEXT,
    features TEXT,
    state TEXT,
    PRIMARY KEY (botId, groupJid)
  );

  CREATE TABLE IF NOT EXISTS users (
    botId TEXT,
    groupJid TEXT,
    userJid TEXT,
    points INTEGER DEFAULT 1000,
    images INTEGER DEFAULT 0,
    PRIMARY KEY (botId, groupJid, userJid)
  );

  CREATE TABLE IF NOT EXISTS approvals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    botId TEXT,
    applicantJid TEXT,
    phone TEXT,
    contactPhone TEXT,
    name TEXT,
    groupName TEXT,
    groupLink TEXT,
    code TEXT,
    trial INTEGER,
    source TEXT,
    wantTest INTEGER,
    text TEXT,
    status TEXT DEFAULT 'pending',
    createdAt INTEGER
  );

  CREATE INDEX IF NOT EXISTS idx_users_points ON users(botId, groupJid, points);
`);

export default db;