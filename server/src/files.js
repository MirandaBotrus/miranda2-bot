import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const featuresDir = path.resolve(__dirname, 'features');
const backupsDir = path.join(featuresDir, '.backups');

export function safeFileName(name) {
  const base = path.basename(String(name || '').trim());

  if (!/^[a-z0-9_-]+\.js$/i.test(base)) return null;
  if (base.toLowerCase() === 'loader.js') return null;

  return base;
}

export function listFeatureFiles() {
  if (!fs.existsSync(featuresDir)) return [];

  return fs
    .readdirSync(featuresDir)
    .filter((f) => f.endsWith('.js') && f !== 'loader.js')
    .map((f) => {
      const stat = fs.statSync(path.join(featuresDir, f));
      return {
        name: f,
        size: stat.size,
        modifiedAt: stat.mtime.toISOString()
      };
    });
}

export function readFeatureFile(name) {
  const safe = safeFileName(name);
  if (!safe) throw new Error('Недопустимое имя файла');
  return fs.readFileSync(path.join(featuresDir, safe), 'utf8');
}

export function backupFile(name) {
  const safe = safeFileName(name);
  if (!safe) return null;

  const src = path.join(featuresDir, safe);
  if (!fs.existsSync(src)) return null;

  const dir = path.join(backupsDir, safe);
  fs.mkdirSync(dir, { recursive: true });

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const destName = `${stamp}.js`;

  fs.copyFileSync(src, path.join(dir, destName));

  return destName;
}

export function writeFeatureFile(name, content) {
  const safe = safeFileName(name);

  if (!safe) {
    throw new Error('Недопустимое имя файла. Пример: my_feature.js');
  }

  if (typeof content !== 'string' || !content.trim()) {
    throw new Error('Пустое содержимое файла');
  }

  if (content.length > 500000) {
    throw new Error('Файл слишком большой (лимит 500 КБ)');
  }

  const backup = backupFile(safe);

  fs.writeFileSync(path.join(featuresDir, safe), content, 'utf8');

  return { name: safe, backup };
}

export function listBackups(name) {
  const safe = safeFileName(name);
  if (!safe) return [];

  const dir = path.join(backupsDir, safe);
  if (!fs.existsSync(dir)) return [];

  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.js'))
    .sort()
    .reverse()
    .map((f) => {
      const stat = fs.statSync(path.join(dir, f));
      return { name: f, createdAt: stat.mtime.toISOString() };
    });
}

export function restoreBackup(name, backupName) {
  const safe = safeFileName(name);
  if (!safe) throw new Error('Недопустимое имя файла');

  const list = listBackups(safe);

  if (list.length === 0) throw new Error('Бекапов нет');

  const target = backupName
    ? list.find((b) => b.name === backupName)
    : list[0];

  if (!target) throw new Error('Бекап не найден');

  const currentBackup = backupFile(safe);

  fs.copyFileSync(
    path.join(backupsDir, safe, target.name),
    path.join(featuresDir, safe)
  );

  return { name: safe, restored: target.name, backup: currentBackup };
}