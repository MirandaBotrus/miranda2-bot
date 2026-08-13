import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const features = new Map();

function isValidFeature(def) {
  if (!def || typeof def !== 'object') return false;

  if (typeof def.id !== 'string' || typeof def.name !== 'string') {
    return false;
  }

  return (
    typeof def.execute === 'function' ||
    typeof def.onGroupParticipantsUpdate === 'function'
  );
}

async function scanDir(dir, fileList = []) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);

        if (entry.isDirectory()) {
      if (entry.name.startsWith('.')) continue;
      await scanDir(fullPath, fileList);
      continue;
    }

    if (
      entry.isFile() &&
      entry.name.endsWith('.js') &&
      entry.name !== 'loader.js'
    ) {
      fileList.push(fullPath);
    }
  }

  return fileList;
}

export async function loadFeatures() {
  features.clear();

  const files = await scanDir(__dirname);

  for (const file of files) {
    try {
      // ?t=... чтобы Node не отдавал закэшированную версию файла
      const moduleUrl = `${pathToFileURL(file).href}?t=${Date.now()}`;
      const mod = await import(moduleUrl);
      const raw = mod.default;

      if (!isValidFeature(raw)) {
        console.warn(`Пропущен файл без нужной структуры: ${file}`);
        continue;
      }

      const def = {
        category: 'Другое',
        description: '',
        defaultEnabled: true,
        toggleable: true,
        ...raw
      };

      features.set(def.id, def);
    } catch (error) {
      console.error(`Ошибка загрузки feature-файла ${file}:`, error);
    }
  }

  return Array.from(features.values());
}

export function getFeature(id) {
  return features.get(id);
}

export function watchFeatures(onChange) {
  let timer = null;

  fs.watch(__dirname, { recursive: true }, (eventType, filename) => {
    const name = String(filename || '');

    if (!name.endsWith('.js') || name.includes('loader.js')) return;

    clearTimeout(timer);

    timer = setTimeout(async () => {
      console.log('Функции: обнаружены изменения, перезагрузка...');
      await loadFeatures();
      if (typeof onChange === 'function') onChange();
    }, 300);
  });
}