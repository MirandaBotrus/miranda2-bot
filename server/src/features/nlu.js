import { features } from './loader.js';
import {
  isFeatureEnabled,
  getFeatureSettings
} from '../whatsapp.js';
import { classifyCommand } from '../nlp.js';
import {
  isOwnerSender,
  isBotAdmin,
  mentionedJids
} from '../groupUtils.js';

const rate = new Map();

function rateLimited(key) {
  const now = Date.now();
  const r = rate.get(key) || { count: 0, reset: now + 60000 };

  if (now > r.reset) {
    r.count = 0;
    r.reset = now + 60000;
  }

  r.count++;
  rate.set(key, r);

    return r.count > 20;
}

export default {
  id: 'nlu',
  name: 'Понимание речи (ИИ)',
  description:
    'Понимает команды в свободной форме («открой группу», «убери его») через Groq/Gemini.',
  category: 'Сервис',
  defaultEnabled: true,
  menu: [],

  settingsSchema: [
    {
      key: 'provider',
      type: 'select',
      options: [
        { value: 'auto', label: 'Авто (Groq → Gemini)' },
        { value: 'groq', label: 'Groq' },
        { value: 'gemini', label: 'Gemini' }
      ],
      label: 'Провайдер ИИ',
      default: 'auto'
    },
    {
      key: 'addressWords',
      type: 'text',
      label: 'Обращения, после которых слушаем в группе',
      default: 'бот, миранда, miranda'
    },
    {
      key: 'echoCommand',
      type: 'boolean',
      label: 'Показывать распознанную команду',
      default: true
    },
    {
      key: 'inGroups',
      type: 'boolean',
      label: 'Работать в группах (только при обращении)',
      default: true
    }
  ],

  async execute(ctx) {
    const {
      sock,
      bot,
      message,
      text,
      command,
      prefix,
      isGroup,
      chatJid,
      senderJid,
      api,
      settings
    } = ctx;
    console.log('[nlu] вход:', (text || '').slice(0, 40));
    // Строгая команда уже распознана — ИИ не нужен
    if (command) return;

    // Заявки/контакты/лотерея — не трогаем
    if ((text || '').includes('chat.whatsapp.com')) return;
    if (message.message?.contactMessage) return;

    if (isGroup && !settings.inGroups) return;

    if (isGroup) {
      const words = String(settings.addressWords || '')
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);

      const botNorm = (sock.user?.id || '')
        .split('@')[0]
        .split(':')[0];

      const mentionedBot = (mentionedJids(message) || []).some(
        (j) => j.split('@')[0].split(':')[0] === botNorm
      );

      const t = (text || '').toLowerCase();
      const addressed = mentionedBot || words.some((w) => t.includes(w));

      if (!addressed) return;
    }

    if (rateLimited(senderJid)) {
      console.log('[nlu] стоп: лимит запросов');
      return;
    }

    // Список команд для ИИ — автоматически из меню
    const lines = [];

    for (const feature of features.values()) {
      if (feature.id === 'nlu' || feature.passive) continue;
      if (!isFeatureEnabled(bot, feature.id, isGroup ? chatJid : undefined)) {
        continue;
      }

      for (const entry of feature.menu || []) {
        lines.push(
          `${entry.cmd} — ${entry.desc}` +
            (entry.admin ? ' (только админы)' : '') +
            (entry.creator ? ' (только создатель)' : '')
        );
      }
    }

    const raw = await classifyCommand(text, lines.join('\n'), settings.provider);
	    console.log('[nlu] raw:', raw);

      if (!raw || /NONE/i.test(raw) || /пример\s*1/i.test(raw)) return;

    const cleaned = raw
      .split(' — ')[0]
      .split(' - ')[0]
      .replace(/^[«"']+|[«"']+$/g, '')
      .trim();

    const canonical = cleaned
      .replace(new RegExp(`^[${prefix}#/!]\\s*`), '')
      .trim()
      .toLowerCase();

    const parts = canonical.split(/\s+/).filter(Boolean);
    const cmd = parts[0];
    const args = parts.slice(1);

    if (!cmd) return;

    const msgTokens = [cmd, ...args];

    // Выполняем ТОЛЬКО если модель вернула реальную команду из меню
    let known = false;

    for (const feature of features.values()) {
      for (const entry of feature.menu || []) {
        const plain = [];

        for (const tok of String(entry.cmd).toLowerCase().split(/\s+/)) {
          if (/[@(<[]/.test(tok)) break;
          if (tok) plain.push(tok);
        }

        if (plain.length > 0 && plain.every((tk, i) => msgTokens[i] === tk)) {
          known = true;
          break;
        }
      }

      if (known) break;
    }

    if (!known) {
      console.log('[nlu] не команда, пропускаю:', canonical);
      return;
    }

    ctx.nluHandled = true;

    const context2 = {
      ...ctx,
      command: cmd,
      args,
      text: `${prefix}${canonical}`
    };

    

    for (const feature of features.values()) {
      if (feature.id === 'nlu' || feature.passive) continue;
      if (typeof feature.execute !== 'function') continue;
      if (!isFeatureEnabled(bot, feature.id, isGroup ? chatJid : undefined)) {
        continue;
      }

      // Команды создателя — только для создателя
      const hasCreator = (feature.menu || []).some((e) => e.creator);
      if (hasCreator && !isOwnerSender(senderJid)) continue;

      // Права бота-админа
      if (isGroup && feature.needsBotAdmin) {
        const matched = (feature.menu || []).some((entry) => {
          if (!entry.admin) return false;

          const plain = [];
          for (const tok of String(entry.cmd).toLowerCase().split(/\s+/)) {
            if (/[@(<[]/.test(tok)) break;
            if (tok) plain.push(tok);
          }

          return plain.length > 0 && plain.every((tk, i) => msgTokens[i] === tk);
        });

        if (matched && !(await isBotAdmin(sock, chatJid))) {
          await api
            .reply(
              message,
              '⚠️ Для этой команды бот должен быть админом группы.'
            )
            .catch(() => {});
          return;
        }
      }

      try {
        await feature.execute({
          ...context2,
          settings: getFeatureSettings(feature, bot)
        });
      } catch (error) {
        console.error(`[nlu] Ошибка в "${feature.id}":`, error);
      }
    }
  }
};