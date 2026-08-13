import { downloadMediaMessage } from '@whiskeysockets/baileys';

import { config } from '../config.js';
import { getData, updateData } from '../storage.js';
import {
  safeFileName,
  listFeatureFiles,
  listBackups,
  writeFeatureFile,
  restoreBackup,
  readFeatureFile
} from '../files.js';

const HELP_TEXT = (prefix) =>
  '📁 *Файловый менеджер — только ЛС создателя*\n\n' +
  `${prefix}files — список файлов функций\n` +
  `${prefix}file <имя.js> — получить файл (документом + текстом)\n` +
  `${prefix}file help — эта справка\n` +
  `${prefix}backups <имя.js> — список бэкапов файла\n` +
  `${prefix}restore <имя.js> [бэкап] — откатить файл из бэкапа\n` +
  `${prefix}deploy + документ .js — установить файл (прежний уйдёт в бэкап)\n` +
  `${prefix}ownerlink <код> — привязать этот аккаунт как создателя\n\n` +
  'Код привязки берётся в панели: вкладка «Файлы».';

function normalizePhone(jid) {
  return String(jid || '')
    .split('@')[0]
    .split(':')[0]
    .replace(/\D/g, '');
}

export default {
  id: 'filemanager',
  name: 'Файловый менеджер',
  description:
    'Деплой feature-файлов из WhatsApp: files, deploy, backups, restore. Доступ — номер создателя или привязка через ownerlink.',
  category: 'Сервис',
  defaultEnabled: true,
    menu: [
    { cmd: 'files', desc: 'список файлов функций (только ЛС создателя)', admin: true },
    { cmd: 'file <имя.js>', desc: 'получить файл', admin: true },
    { cmd: 'file help', desc: 'справка по командам файлов', admin: true },
    { cmd: 'backups <имя.js>', desc: 'список бэкапов', admin: true },
    { cmd: 'restore <имя.js>', desc: 'откат из бэкапа', admin: true },
    { cmd: 'deploy', desc: 'установить присланный .js документ', admin: true }
  ],

  async execute(ctx) {
    const {
      sock,
      message,
      command,
      args,
      prefix,
      chatJid,
      senderJid,
      api
    } = ctx;

    if (chatJid.endsWith('@g.us')) return;

    const data = getData();
    const senderNorm = normalizePhone(senderJid);
    const ownerPhone = normalizePhone(config.ownerPhone);

    const isOwner =
      (ownerPhone && senderNorm === ownerPhone) ||
      (data.ownerJid && senderJid === data.ownerJid);

    if (command === 'ownerlink') {
      const code = String(args[0] || '').trim();
      const stored = data.ownerCode;

      if (!stored?.code || (stored.expires || 0) < Date.now()) {
        return api.reply(
          message,
          'Код не найден или просрочен. Запроси новый в панели (вкладка «Файлы»).'
        );
      }

      if (code !== stored.code) {
        return api.reply(message, 'Неверный код привязки.');
      }

      updateData((d) => {
        d.ownerJid = senderJid;
        d.ownerCode = null;
      });

      return api.reply(
        message,
        '✅ Этот аккаунт привязан как создатель. Доступны команды: files, deploy, backups, restore.'
      );
    }

    if (!isOwner) return;
	    // ---------- Справка ----------
    const helpWord = (args[0] || '').toLowerCase();

    if (
      (command === 'file' || command === 'files' || command === 'get') &&
      ['help', 'помощь', 'справка', '?', 'команды'].includes(helpWord)
    ) {
      return api.reply(message, HELP_TEXT(prefix));
    }

    if (command === 'files') {
      const list = listFeatureFiles();

      await api.reply(
        message,
        'Файлы функций:\n' +
          (list.map((f) => `• ${f.name}`).join('\n') || '(пусто)')
      );
      return;
    }
    if (command === 'file' || command === 'get') {
      const name = safeFileName(args[0] || '');

      if (!name) {
        return api.reply(
          message,
          `Укажи имя файла: ${prefix}file weather.js (справка: ${prefix}file help)`
        );
      }

      let content;

      try {
        content = readFeatureFile(name);
      } catch {
        return api.reply(message, `❌ Файл ${name} не найден.`);
      }

      // Документом — целиком и удобно скачивать
      await sock
        .sendMessage(chatJid, {
          document: Buffer.from(content, 'utf8'),
          fileName: name,
          mimetype: 'text/javascript',
          caption: `📄 ${name} (${content.length} символов)`
        })
        .catch(() => {});

      // Короткие дублируем текстом для быстрого просмотра
      if (content.length <= 4000) {
        await api.reply(message, `📄 ${name}:\n\n${content}`);
      }

      return;
    }
    if (command === 'backups' && args[0]) {
      const name = safeFileName(args[0]);
      if (!name) return api.reply(message, 'Недопустимое имя файла.');

      const list = listBackups(name);

      await api.reply(
        message,
        list.length
          ? `Бекапы ${name}:\n` +
              list.map((b) => `• ${b.name}`).join('\n')
          : `Бекапов для ${name} нет.`
      );
      return;
    }

    if (command === 'restore' && args[0]) {
      const name = safeFileName(args[0]);
      if (!name) return api.reply(message, 'Недопустимое имя файла.');

      try {
        const result = restoreBackup(name, args[1]);

        await api.reply(
          message,
          `♻️ ${name} восстановлен из ${result.restored}.` +
            (result.backup
              ? ` Текущая версия сохранена как ${result.backup}.`
              : '')
        );
      } catch (e) {
        await api.reply(message, `Ошибка: ${e.message}`);
      }
      return;
    }

    if (command === 'deploy') {
      const doc = message.message?.documentMessage;

      if (!doc) {
        return api.reply(
          message,
          `Пришли документ .js с подписью "${prefix}deploy" ` +
            `(имя возьмётся из файла) или "${prefix}deploy имя.js".`
        );
      }

      const name = safeFileName(args[0] || doc.fileName);

      if (!name) {
        return api.reply(
          message,
          'Имя файла должно быть вида my_feature.js ' +
            '(латиница, цифры, дефис, подчёркивание).'
        );
      }

      try {
        const buffer = await downloadMediaMessage(message);
        const content = buffer.toString('utf8');

        const result = writeFeatureFile(name, content);

        await api.reply(
          message,
          `✅ ${name} установлен.` +
            (result.backup
              ? ` Бекап прежней версии: ${result.backup}`
              : ' Прежней версии не было.')
        );
      } catch (e) {
        await api.reply(message, `Ошибка деплоя: ${e.message}`);
      }
      return;
    }
  }
};