import {
  makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  downloadMediaMessage
} from '@whiskeysockets/baileys';
import pino from 'pino';
import QRCode from 'qrcode';
import path from 'path';
import fs from 'fs';

import { config } from './config.js';
import { getData, updateData } from './storage.js';
import { features } from './features/loader.js';
import { isBanned } from './bansStore.js';
import { isGroupApproved } from './approvalsStore.js';
import { countParticipant } from './statsStore.js';
import { transcribeAudio } from './stt.js';
import { isBotAdmin, isOwnerSender } from './groupUtils.js';
import { ingest,ingestUpdates } from './waStore.js';
import { applyPlugins, getPlugins } from './plugins.js';
import { presenceSet } from './presence.js';

const sockets = new Map();

let io = null;

export const defaultSettings = {
  prefix: '!',
  groupPolicy: 'all',
  groupWhitelist: [],
  userPolicy: 'all',
  userWhitelist: [],
  autoConnect: true
};

export function getBotSettings(bot) {
  return { ...defaultSettings, ...(bot?.settings || {}) };
}

export function getFeatureSettings(feature, bot) {
  const data = getData();
  const schema = feature?.settingsSchema || [];

  const result = {};

  for (const field of schema) {
    result[field.key] = field.default;
  }

  Object.assign(result, data.featureSettings?.[feature?.id] || {});

  if (bot) {
    Object.assign(result, bot.featureSettings?.[feature?.id] || {});
  }

  return result;
}

export function initWhatsapp(socketIo) {
  io = socketIo;
}

export function emitToOwners(type, payload) {
  if (io) io.to('owners').emit(type, payload);
}

export function getSock(botId) {
  return sockets.get(botId)?.sock || null;
}

function emitBotUpdate(botId) {
  if (!io) return;

  const data = getData();
  const bot = data.bots.find((item) => item.id === botId);
  const payload = publicBot(botId);

  if (!payload) return;

  io.to('owners').emit('bot:update', payload);

  if (bot?.ownerType === 'friend' && bot.ownerId) {
    io.to(`friend:${bot.ownerId}`).emit('bot:update', payload);
  }
}

function updateBot(botId, patch) {
  updateData((data) => {
    const bot = data.bots.find((item) => item.id === botId);
    if (bot) Object.assign(bot, patch);
  });
}

export function publicBot(botId) {
  const data = getData();
  const bot = data.bots.find((item) => item.id === botId);

  if (!bot) return null;

  const runtime = sockets.get(botId);

  return {
    ...bot,
    settings: getBotSettings(bot),
    status: runtime?.status || bot.status || 'disconnected',
    qr: runtime?.qr || null
  };
}

export function listPublicBots() {
  const data = getData();
  return data.bots.map((bot) => publicBot(bot.id));
}

export function isFeatureEnabled(bot, featureId, groupJid) {
  const data = getData();
  const feature = features.get(featureId);

  const defaultEnabled = feature?.defaultEnabled !== false;

  const getEnabled = (obj) => {
    if (!obj || typeof obj[featureId]?.enabled !== 'boolean') {
      return null;
    }

    return obj[featureId].enabled;
  };

  const globalEnabled = getEnabled(data.features) ?? defaultEnabled;
  const botEnabled = getEnabled(bot?.features) ?? true;

  const friend = bot?.ownerId
    ? data.friends.find((item) => item.id === bot.ownerId)
    : null;

  const friendEnabled = getEnabled(friend?.features) ?? true;

  const groupEnabled = groupJid
    ? getEnabled(
        data.groupStates?.[`${bot?.id}:${groupJid}`]?.features
      ) ?? true
    : true;

  return Boolean(
    globalEnabled && botEnabled && friendEnabled && groupEnabled
  );
}

function extractText(message) {
  return (
    message.message?.conversation ||
    message.message?.extendedTextMessage?.text ||
    message.message?.imageMessage?.caption ||
    message.message?.videoMessage?.caption ||
    message.message?.documentMessage?.caption ||
    ''
  );
}

function normalizeDigits(value) {
  return String(value || '').replace(/\D/g, '');
}

function isSenderAllowed(settings, senderJid) {
  if (settings.userPolicy !== 'whitelist') return true;

  const phone = normalizeDigits(senderJid.split(':')[0]);

  return (settings.userWhitelist || []).some((entry) => {
    const clean = normalizeDigits(entry);
    if (!clean) return false;
    return phone === clean || phone.endsWith(clean);
  });
}

function isChatAllowed(settings, remoteJid, isGroup) {
  if (isGroup) {
    if (settings.groupPolicy === 'disabled') return false;

    if (settings.groupPolicy === 'whitelist') {
      return (settings.groupWhitelist || []).includes(remoteJid);
    }

    return true;
  }

  return true;
}

function parseCommand(text, prefix) {
  if (!text || !prefix || !text.startsWith(prefix)) {
    return { command: null, args: [] };
  }

  const parts = text
    .slice(prefix.length)
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  return {
    command: (parts[0] || '').toLowerCase(),
    args: parts.slice(1)
  };
}

function createApi(sock, bot) {
  return {
    sock,
    bot,

    async reply(message, text, options = {}) {
      const jid = message.key?.remoteJid;
      if (!jid) return;

      await sock.sendMessage(
        jid,
        { text, ...options },
        { quoted: message }
      );
    },

    async sendMessage(jid, content) {
      return sock.sendMessage(jid, content);
    },

    isFeatureEnabled(featureId, groupJid) {
      return isFeatureEnabled(bot, featureId, groupJid);
    }
  };
}

async function handleMessage(sock, botId, message) {
  if (!message?.message || message.key?.fromMe) return;

  const remoteJid = message.key?.remoteJid;

  if (!remoteJid || remoteJid === 'status@broadcast') {
    return;
  }

  const data = getData();
  const bot = data.bots.find((item) => item.id === botId);

  if (!bot) return;

   const senderJid = message.key.participant || remoteJid;



  if (isBanned(botId, senderJid)) {
    console.log('[hm] СТОП: sender в БАНЕ:', senderJid);
    return;
  }

  // Режим отладки: бот слушает только создателя
  const debug = getData().debugMode?.[botId];

  if (debug && (debug.until === null || debug.until > Date.now())) {
    console.log(
      '[hm] Режим отладки активен. sender:',
      senderJid,
      '| создатель:',
      isOwnerSender(senderJid)
    );

    if (!isOwnerSender(senderJid)) return;
  }

  const settings = getBotSettings(bot);
  const isGroup = remoteJid.endsWith('@g.us');

  if (isGroup && !isGroupApproved(bot.id, remoteJid)) {
    console.log('[hm] СТОП: группа не одобрена:', remoteJid);
    return;
  }

  if (!isChatAllowed(settings, remoteJid, isGroup)) {
    console.log(
      '[hm] СТОП: чат не разрешён политикой:',
      settings.groupPolicy
    );
    return;
  }

  if (!isSenderAllowed(settings, senderJid)) {
    console.log(
      '[hm] СТОП: отправитель не разрешён политикой:',
      settings.userPolicy
    );
    return;
  }

  let text = extractText(message);

  // ---- Голосовое → текст (STT) ----
  const audio = message.message?.audioMessage;

  if (!text && audio?.ptt) {
    const sttFeature = features.get('stt');

    if (sttFeature && isFeatureEnabled(bot, 'stt', remoteJid)) {
      const sttSettings = getFeatureSettings(sttFeature, bot);
      const maxSec = Number(sttSettings.maxSeconds) || 60;

      if ((audio.seconds || 0) <= maxSec) {
        try {
          const buffer = await downloadMediaMessage(message);

          const recognized = await transcribeAudio(
            buffer,
            sttSettings.provider
          );

          if (recognized) {
            text = recognized;
            console.log('[stt] распознано:', recognized);
            
          }
        } catch (error) {
          console.error('[stt] Ошибка:', error.message);
        }
      }
    }
  }

  const { command, args } = parseCommand(text, settings.prefix);
    console.log(
    '[hm] Обработка:',
    remoteJid,
    '| cmd:',
    command,
    '| text:',
    (text || '').slice(0, 50)
  );

  const api = createApi(sock, bot);

  const context = {
    sock,
    bot,
    message,
    text,
    prefix: settings.prefix,
    command,
    args,
    isGroup,
    chatJid: remoteJid,
    senderJid,
    api
  };
  const msgTokens = [command, ...args].map((t) =>
    String(t).toLowerCase()
  );

  let botIsAdminCache = null;

  async function botIsAdmin() {
    if (botIsAdminCache === null) {
      botIsAdminCache = await isBotAdmin(sock, remoteJid);
    }
    return botIsAdminCache;
  }
    const runtime = { ...context };
  for (const feature of features.values()) {
    if (!isFeatureEnabled(bot, feature.id, remoteJid)) continue;
	
    if (typeof feature.execute !== 'function') continue;
    if (isGroup && feature.needsBotAdmin) {
      const matchedAdmin = (feature.menu || []).some((entry) => {
        if (!entry.admin) return false;

        const plain = [];

        for (const raw of String(entry.cmd)
          .toLowerCase()
          .split(/\s+/)) {
          if (/[@(<[]/.test(raw)) break;
          if (raw) plain.push(raw);
        }

        if (plain.length === 0) return false;

        return plain.every((t, i) => msgTokens[i] === t);
      });

      if (matchedAdmin && !(await botIsAdmin())) {
        await api
          .reply(
            message,
            '⚠️ Для этой команды бот должен быть админом группы. Попросите администраторов назначить бота админом.'
          )
          .catch(() => {});

        return;
      }
    }
    runtime.settings = getFeatureSettings(feature, bot);

        try {
   
      await feature.execute(runtime);
    } catch (error) {
      console.error(`Ошибка в функции "${feature.id}":`, error);
    }
  }
}

export async function connectBot(botId) {
  const data = getData();
  const bot = data.bots.find((item) => item.id === botId);

  if (!bot) {
    throw new Error('Бот не найден');
  }

  if (sockets.has(botId)) {
    return sockets.get(botId);
  }

  const authDir = path.join(config.sessionsDir, botId);
  fs.mkdirSync(authDir, { recursive: true });

  const { state, saveCreds } = await useMultiFileAuthState(authDir);

  const sock = makeWASocket({
    auth: state,
    logger: pino({ level: 'silent' }),
    printQRInTerminal: false,
    markOnlineOnConnect: false
  });

  const runtime = {
    sock,
    status: 'connecting',
    qr: null,
    closing: false,
    connectedAt: null,
    knownGroups: new Set()
  };

  sockets.set(botId, runtime);

  updateBot(botId, { status: 'connecting' });
  emitBotUpdate(botId);

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', async (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      try {
        runtime.qr = await QRCode.toDataURL(qr);
        runtime.status = 'qr';
        emitBotUpdate(botId);
      } catch (error) {
        console.error('Ошибка генерации QR:', error);
      }
    }

       if (connection === 'open') {
      runtime.status = 'connected';
      runtime.qr = null;
      runtime.connectedAt = Date.now();

      const phone =
        sock.user?.id?.split(':')[0] || sock.user?.id || '';

      updateBot(botId, {
        status: 'connected',
        phone
      });

      emitBotUpdate(botId);

            // Применяем плагины приватности через 7 секунд после коннекта
      setTimeout(() => {
        applyPlugins(sock, botId).catch(() => {});
      }, 7000);

      // Аудит групп через 35 секунд после подключения
      setTimeout(async () => {
        try {
          runtime.knownGroups = runtime.knownGroups || new Set();

          const all = await sock.groupFetchAllParticipating();

          console.log(
            '[groupgate] Аудит: групп у бота =',
            Object.keys(all || {}).length
          );

          for (const gid of Object.keys(all || {})) {
            runtime.knownGroups.add(gid);

            if (isGroupApproved(botId, gid)) continue;

            console.log(
              `[groupgate] Аудит: группа ${gid} не одобрена`
            );

            const currentData = getData();
            const currentBot = currentData.bots.find(
              (item) => item.id === botId
            );
            if (!currentBot) continue;

            for (const feature of features.values()) {
              if (typeof feature.onBotAdded !== 'function') continue;
              if (!isFeatureEnabled(currentBot, feature.id, gid)) {
                continue;
              }

              try {
                await feature.onBotAdded({
                  sock,
                  bot: currentBot,
                  groupJid: gid
                });
              } catch (error) {
                console.error(
                  `Ошибка onBotAdded (${feature.id}):`,
                  error
                );
              }
            }
          }
        } catch (error) {
          console.error('Ошибка аудита групп:', error);
        }
      }, 35000);
    }

    if (connection === 'close') {
      const statusCode =
        lastDisconnect?.error?.output?.statusCode;

      runtime.status = 'disconnected';
      runtime.qr = null;

      updateBot(botId, { status: 'disconnected' });

      sockets.delete(botId);

      emitBotUpdate(botId);

      if (
        !runtime.closing &&
        statusCode !== DisconnectReason.loggedOut
      ) {
        setTimeout(() => {
          if (!sockets.has(botId)) {
            connectBot(botId).catch(console.error);
          }
        }, 3000);
      }
    }
  });

  // ДИАГНОСТИКА: сырые сообщения
    sock.ev.on('messages.upsert', async ({ messages, type }) => {
    console.log(
      '[wa] messages.upsert:',
      type,
      messages.map((m) => ({
        from: m.key?.remoteJid,
        kind: Object.keys(m.message || {})[0]
      }))
    );
  sock.ev.on('messages.update', (updates) => {
    try {
      ingestUpdates({ id: botId }, updates);
    } catch {}
  });
    // Свои отправленные сообщения тоже сохраняем в веб-клиент
    if (type === 'append') {
      for (const message of messages) {
        if (message.key?.fromMe) {
          ingest({ id: botId }, sock, message).catch(() => {});
        }
      }

      return;
    }

    if (type !== 'notify') return;

    for (const message of messages) {
      // Кормим веб-клиент: сохраняем сообщения, медиа и удаления
      ingest({ id: botId }, sock, message).catch(() => {});

      try {
        await handleMessage(sock, botId, message);
		
      } catch (error) {
        console.error('Ошибка обработки сообщения:', error);
      }
    }
  });
    // ---------- Присутствие (онлайн / печатает) ----------
  sock.ev.on('presence.update', ({ id, presences }) => {
    for (const [jid, p] of Object.entries(presences || {})) {
      if (p?.lastKnownPresence) {
        presenceSet(botId, id, jid, p.lastKnownPresence);
      }
    }
  });
  // ---------- Звонки ----------
  sock.ev.on('call', async (calls) => {
    for (const call of calls || []) {
      for (const feature of features.values()) {
        if (typeof feature.onCall === 'function') {
          try {
            await feature.onCall({
              sock,
              bot,
              call,
              settings: getFeatureSettings(feature, bot)
            });
          } catch (e) {
            console.error(`[calls] ошибка в ${feature.id}:`, e);
          }
        }
      }
    }
  });
  sock.ev.on('group-participants.update', async (update) => {
    console.log(
      '[wa] group-participants.update:',
      update.action,
      update.participants
    );

    const currentData = getData();
    const currentBot = currentData.bots.find(
      (item) => item.id === botId
    );

    if (!currentBot) return;

    countParticipant(update.id, update.action);

    const botSettings = getBotSettings(currentBot);

    if (!isChatAllowed(botSettings, update.id, true)) return;

    const api = createApi(sock, currentBot);

    for (const feature of features.values()) {
      if (!isFeatureEnabled(currentBot, feature.id, update.id)) {
        continue;
      }

      if (
        !isGroupApproved(currentBot.id, update.id) &&
        feature.id !== 'groupgate'
      ) {
        continue;
      }

      if (typeof feature.onGroupParticipantsUpdate !== 'function') {
        continue;
      }

      try {
        await feature.onGroupParticipantsUpdate({
          sock,
          bot: currentBot,
          update,
          api,
          settings: getFeatureSettings(feature, currentBot)
        });
      } catch (error) {
        console.error(
          `Ошибка в "${feature.id}" (group-participants):`,
          error
        );
      }
    }
  });

  sock.ev.on('groups.upsert', async (groups) => {
    console.log(
      '[wa] groups.upsert:',
      (groups || []).map((g) => g.id)
    );

    for (const group of groups || []) {
      const seen = runtime.knownGroups.has(group.id);

      if (seen) continue;

      runtime.knownGroups.add(group.id);

      // Первая синхронизация после подключения — не считаем вступлением
      if (
        runtime.connectedAt &&
        Date.now() - runtime.connectedAt < 30000
      ) {
        continue;
      }

      if (isGroupApproved(botId, group.id)) continue;

      try {
        const meta = await sock.groupMetadata(group.id);
        const botNorm = (sock.user?.id || '')
          .split('@')[0]
          .split(':')[0];

        const inGroup = meta.participants.some(
          (p) => p.split('@')[0].split(':')[0] === botNorm
        );

        if (!inGroup) continue;
      } catch {
        continue;
      }

      const currentData = getData();
      const currentBot = currentData.bots.find(
        (item) => item.id === botId
      );
      if (!currentBot) continue;

      for (const feature of features.values()) {
        if (typeof feature.onBotAdded !== 'function') continue;
        if (!isFeatureEnabled(currentBot, feature.id, group.id)) {
          continue;
        }

        try {
          await feature.onBotAdded({
            sock,
            bot: currentBot,
            groupJid: group.id
          });
        } catch (error) {
          console.error(`Ошибка onBotAdded (${feature.id}):`, error);
        }
      }
    }
  });

  return runtime;
}

export async function logoutBot(botId) {
  const runtime = sockets.get(botId);

  if (runtime?.sock) {
    runtime.closing = true;

    try {
      await runtime.sock.logout();
    } catch {}

    try {
      runtime.sock.end();
    } catch {}
  }

  sockets.delete(botId);

  updateBot(botId, { status: 'disconnected' });

  emitBotUpdate(botId);
}

export async function deleteBot(botId) {
  await logoutBot(botId);

  updateData((data) => {
    data.bots = data.bots.filter((bot) => bot.id !== botId);
  });

  const authDir = path.join(config.sessionsDir, botId);

  await fs.promises
    .rm(authDir, {
      recursive: true,
      force: true
    })
    .catch(() => {});
}

export async function autoConnectBots() {
  const data = getData();

  for (const bot of data.bots) {
    const settings = getBotSettings(bot);

    if (!settings.autoConnect) continue;

    const credsFile = path.join(
      config.sessionsDir,
      bot.id,
      'creds.json'
    );

    if (!fs.existsSync(credsFile)) continue;

    connectBot(bot.id).catch((error) => {
      console.error(`Автоподключение бота "${bot.name}":`, error);
    });
  }
}