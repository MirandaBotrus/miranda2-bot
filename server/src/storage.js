import { DatabaseSync } from 'node:sqlite';
import fs from 'fs';
import path from 'path';
import { config } from './config.js';

const defaultData = {
  features: {},
  featureSettings: {},
  bots: [],
  friends: [],
  links: [],
  ownerJid: '',
  ownerCode: null,
  schedules: [],
  stats: {},
  groupStates: {},
  bans: {},
  approvals: [],
  approvedGroups: {},
  lidMap: {},
  appSessions: {},
  promo: {
    headline: '🤖 Миранда — интеллектуальный помощник для WhatsApp',
    subtitle:
      'Управление группами, рейтинги, лотереи, ИИ-команды и веб-панель — всё в одном боте.',
    features: [
      '👥 Приветствия, варны, мьюты и защита групп',
      '🎰 Лотереи, копилка и бонусы для участников',
      '⭐ Рейтинг и звания участников',
      '🧠 Понимание команд в свободной форме и голосом',
      '🛡️ Одобрение групп и пробный период 48 часов',
      '🌐 Веб-панель управления с телефона'
    ],
    cta: '🚀 Запросить пробный период (48 часов)'
  }
};

// ---------- SQLite вместо data.json ----------
const dbPath = path.join(path.dirname(config.dataFile), 'miranda.db');

fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const db = new DatabaseSync(dbPath);

db.exec('PRAGMA journal_mode = WAL;');
db.exec(
  'CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT);'
);

let cache = null;

function persist(data) {
  cache = data;

  db.prepare(
    'INSERT OR REPLACE INTO kv (key, value) VALUES (?, ?)'
  ).run('data', JSON.stringify(data));
}

function load() {
  if (cache) return cache;

  // 1) Читаем из SQLite
  try {
    const row = db
      .prepare('SELECT value FROM kv WHERE key = ?')
      .get('data');

    if (row?.value) cache = JSON.parse(row.value);
  } catch {}

  // 2) Если SQLite пуст — переносим из старого data.json
  if (!cache) {
    try {
      if (fs.existsSync(config.dataFile)) {
        cache = JSON.parse(fs.readFileSync(config.dataFile, 'utf8'));
        console.log('[storage] data.json перенесён в SQLite ✅');
      }
    } catch {}
  }

  if (!cache) cache = structuredClone(defaultData);

  for (const key of Object.keys(defaultData)) {
    if (!(key in cache)) {
      cache[key] = structuredClone(defaultData[key]);
    }
  }

  persist(cache);

  return cache;
}

export function getData() {
  return load();
}

export function updateData(mutator) {
  const data = load();

  mutator(data);
  persist(data);

  return data;
}