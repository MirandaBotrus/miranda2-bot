import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const historyFile = path.resolve(__dirname, '../data/approvals_history.json');

function ensure() {
  const dir = path.dirname(historyFile);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(historyFile)) {
    fs.writeFileSync(historyFile, '[]', 'utf8');
  }
}

function read() {
  ensure();
  try {
    return JSON.parse(fs.readFileSync(historyFile, 'utf8'));
  } catch {
    return [];
  }
}

function write(data) {
  ensure();
  fs.writeFileSync(historyFile, JSON.stringify(data, null, 2), 'utf8');
}

export function addToHistory(rec) {
  const history = read();

  const exists = history.find((h) => h.id === rec.id);
  if (exists) return;

  history.unshift({
    id: rec.id,
    createdAt: rec.createdAt,
    resolvedAt: null,
    status: rec.status || 'new',
    botId: rec.botId,
    applicantJid: rec.applicantJid,
    name: rec.name || '',
    phone: rec.phone || '',
    contactPhone: rec.contactPhone || '',
    groupName: rec.groupName || '',
    trial: rec.trial ?? null,
    groupLink: rec.groupLink || '',
    code: rec.code || '',
    text: rec.text || '',
    until: null,
    resolvedBy: null
  });

  write(history);
}

export function updateInHistory(id, patch) {
  const history = read();

  const rec = history.find((h) => h.id === id);
  if (!rec) return;

  Object.assign(rec, patch);

  if (patch.status && patch.status !== 'new' && !rec.resolvedAt) {
    rec.resolvedAt = new Date().toISOString();
  }

  write(history);
}

export function listHistory() {
  return read();
}