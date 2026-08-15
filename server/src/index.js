import express from 'express';
import http from 'http';
import cors from 'cors';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Server } from 'socket.io';
import { initScheduler } from './scheduler.js';
import { config } from './config.js';
import { getData, updateData } from './storage.js';
import { scheduleGroupExpiry, cancelGroupEvents } from './groupExpiry.js';
import { listHistory, updateInHistory } from './approvalsHistory.js';
import { formatPhone } from './groupUtils.js';
import { changePoints } from './pointsStore.js';
import { getGroupState, setGroupState } from './groupStore.js';
import { countMessage, countApk, getStats, getRangeTop, dayKeysBack } from './statsStore.js';
import { addPoints } from './ratingStore.js';
// GUEST
import { listGuests, findGuestByToken, createGuest, removeGuest } from './guestStore.js';
import { connectGuest, disconnectGuest, getGuestState, getGuestSock } from './guestSock.js';
import {
  listChats,
  listMessages,
  markRead,
  findMessage,
  setStarred,
  listStars, 
  updateTranscript,
  listMedia,
  getContacts,
  updateMessageText,
  hideChat,
  unhideChatRow,
  applyEdit,
  listHiddenRows,
  listChatsByIds,
  getPins,
  upsertPin,
  deletePin,
  setChatPinned,
  deleteChat,
  getReceipts,
  deleteMessageRow
} from './waStore.js';
import { getPlugins, setPlugins, applyPlugins } from './plugins.js';
import { presenceGet, presenceAll } from './presence.js';
import { execFile } from 'child_process';
import os from 'os';
import {
  createToken,
  verifyToken,
  authRequired,
  friendRequired
} from './auth.js';
import {
  getLotState,
  createLot,
  drawLot,
  mutateLottery,
  awardKopilka,
  resetPeriod,
  ensurePlayer
} from './lotStore.js';
import {
  loadFeatures,
  features,
  watchFeatures
} from './features/loader.js';
import { getSock } from './whatsapp.js';
import { addEvent } from './scheduler.js';
import {
  approveGroup,
  createApproval,
  setApprovalStatus,
  listApprovals,
  getApproval
} from './approvalsStore.js';
import {
  initWhatsapp,
  connectBot,
  logoutBot,
  deleteBot,
  publicBot,
  listPublicBots,
  getBotSettings,
  getFeatureSettings,
  autoConnectBots
} from './whatsapp.js';
import * as filesManager from './files.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webDist = path.resolve(__dirname, '../../web/dist');

const app = express();

const corsOptions = {
  origin: true,
  credentials: true
};

app.use(cors(corsOptions));
app.use(express.json({ limit: '50mb' }));

const server = http.createServer(app);

const io = new Server(server, {
  cors: corsOptions
});

io.use((socket, next) => {
  const token = socket.handshake.auth?.token;
  const payload = verifyToken(token);

  if (!payload) {
    return next(new Error('unauthorized'));
  }

  if (payload.role === 'owner') {
    socket.join('owners');
  }

  if (payload.role === 'friend') {
    const data = getData();

    const link = data.links.find(
      (item) =>
        item.id === payload.linkId &&
        item.friendId === payload.friendId
    );

    if (!link || !link.active) {
      return next(new Error('disabled'));
    }

    socket.join(`friend:${payload.friendId}`);
  }

  socket.auth = payload;
  next();
});

initWhatsapp(io);

// ---------- Защита от подбора пароля ----------
const loginAttempts = new Map();

function loginRateLimit(req, res) {
  const ip =
    req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.ip;
  const now = Date.now();

  const rec = loginAttempts.get(ip) || { fails: 0, blockedUntil: 0 };
  loginAttempts.set(ip, rec);

  if (rec.blockedUntil > now) {
    res
      .status(429)
      .json({ error: 'Слишком много попыток входа. Подождите 5 минут.' });
    return false;
  }

  req.loginRec = rec;
  return true;
}

function createBotRecord(name, ownerType, ownerId) {
  const id = crypto.randomUUID();

  const bot = {
    id,
    name,
    ownerType,
    ownerId,
    status: 'disconnected',
    phone: '',
    createdAt: new Date().toISOString(),
    features: {}
  };

  updateData((data) => {
    data.bots.push(bot);
  });

  return bot;
}

function linkInfo(link, data) {
  const friend = data.friends.find((item) => item.id === link.friendId);

  return {
    id: link.id,
    friendId: link.friendId,
    friendName: friend?.name || '',
    active: link.active,
    createdAt: link.createdAt,
    url: `${config.clientUrl}/?token=${link.token}`,
    features: friend?.features || {},
    allowedBotIds: friend?.allowedBotIds || []
  };
}

function canFriendAccessBot(friend, bot) {
  return (
    bot.ownerId === friend.id ||
    (friend.allowedBotIds || []).includes(bot.id)
  );
}

function validateFeatureSettings(feature, body) {
  const schema = feature.settingsSchema || [];
  const result = {};

  for (const [key, value] of Object.entries(body || {})) {
    const field = schema.find((item) => item.key === key);

    if (!field) continue;

    if (field.type === 'number') {
      const num = Number(value);

      if (Number.isNaN(num)) {
        return { error: `Поле "${field.label}" должно быть числом` };
      }

      result[key] = num;
    } else if (field.type === 'boolean') {
      result[key] = Boolean(value);
    } else if (field.type === 'select') {
      const ok = (field.options || []).some((o) => o.value === value);

      if (!ok) {
        return { error: `Некорректное значение для "${field.label}"` };
      }

      result[key] = value;
    } else {
      result[key] = String(value ?? '');
    }
  }

  return { result };
}
app.post('/api/client/read', resolveBotId, (req, res) => {
  const { jid, ts } = req.body || {};
  const bots = getData().bots || [];

  if (jid) markRead(req.botId, jid, Number(ts) || Date.now());

  res.json({ ok: true });
});

app.get('/api/client/presence-all', resolveBotId, (req, res) => {
  const bots = getData().bots || [];
  const all = presenceAll(req.botId);
  const now = Date.now();
  const out = {};

  for (const [chatJid, e] of Object.entries(all || {})) {
    if (e.status === 'composing' || e.status === 'recording') {
      if (now - e.ts < 10000) out[chatJid] = e.status;
    } else if (e.status === 'available' && now - e.ts < 90000) {
      out[chatJid] = 'available';
    }
  }

  res.json({ presence: out });
});
// ---------- Подписка на присутствие ----------

app.post('/api/client/presence', resolveBotId, async (req, res) => {
  const { jid } = req.body || {};

  const bots = getData().bots || [];
  const sock = req.isGuest ? getGuestSock(req.botId) : sockOf(req);

  if (!sock || !jid) return res.json({ ok: false });

  await sock.presenceSubscribe(jid).catch(() => {});

  res.json({ ok: true });
});

app.get('/api/client/presence', resolveBotId, (req, res) => {
  const bots = getData().bots || [];

  res.json({
    presence: presenceGet(req.botId, req.query.chat || '')
  });
});
app.get('/api/client/contacts', resolveBotId, (req, res) => {
  res.json({
    contacts: getContacts(),
    lidMap: getData().lidMap || {}
  });
});
// GUEST — резолвит botId по токену (создатель или гость)
function resolveBotId(req, res, next) {
  const token =
    (req.headers.authorization || '').replace('Bearer ', '') ||
    req.query.token ||
    '';

  if (!token) return res.status(401).json({ error: 'Нет доступа' });

  const guest = findGuestByToken(token);

  if (guest) {
    req.botId = guest.botId;
    req.isGuest = true;
    req.guest = guest;
    return next();
  }

  // Создатель — токен из appSessions (создаётся при логине)
  const sessionData = getData().appSessions?.[token];
  if (!sessionData) {
    return res.status(401).json({ error: 'Нет доступа' });
  }

  // Извлекаем botId из сессии или используем первый бот
   const bots = getData().bots || [];
  req.botId = bots[0]?.id;
  req.isGuest = false;
  next();
}

function sockOf(req) {
  return req.isGuest ? getGuestSock(req.botId) : getSock(req.botId);
}
// ---------- Веб-клиент ----------
app.get('/api/client/chats', resolveBotId, (req, res) => {
  const bots = getData().bots || [];
 const botId = req.isGuest ? req.botId : req.query.bot || req.botId;

  if (!botId) return res.json({ chats: [] });

  res.json({ chats: listChats(botId, req.query.filter || 'all') });
});

app.get('/api/client/messages', resolveBotId, (req, res) => {
  const bots = getData().bots || [];
  const botId = req.isGuest ? req.botId : req.query.bot || req.botId;

  res.json({
    messages: listMessages(
      botId,
      req.query.chat || '',
      Number(req.query.limit) || 100
    )
  });
});

app.post('/api/client/send', resolveBotId, async (req, res) => {
  const { botId, jid, text, quoteId } = req.body || {};

  const bots = getData().bots || [];
  const id = req.isGuest ? req.botId : botId || req.botId;
    const sock = req.isGuest ? getGuestSock(id) : getSock(id);

  if (!sock) return res.status(400).json({ error: 'Бот не подключен' });

  const p = getPlugins(id);

  // Неписалка: если включена — не шлём «печатает...»
  if (!p.notyping) {
    await sock.sendPresenceUpdate('composing', jid).catch(() => {});
    await new Promise((r) => setTimeout(r, 600));
  }

  // Цитата (ответ на сообщение из веб-клиента)
  let quoted = null;

  if (quoteId) {
    const row = findMessage(id, quoteId);

    if (row?.raw) {
      try {
        quoted = JSON.parse(row.raw);
      } catch {}
    }
  }

    const payload = { text };

  // Триггер: скрытое упоминание всех участников группы
  if (jid.endsWith('@g.us') && p.trigger) {
    try {
      const meta = await sock.groupMetadata(jid);
      payload.mentions = (meta.participants || []).map((pp) => pp.id);
    } catch {}
  }

  await sock.sendMessage(jid, payload);

  await sock.sendPresenceUpdate('paused', jid).catch(() => {});

  res.json({ ok: true });
});
// ---------- Правка, пины, квитанции ----------

app.post('/api/client/edit', resolveBotId, async (req, res) => {
  const { jid, id, text } = req.body || {};

  const bots = getData().bots || [];
  const sock = req.isGuest ? getGuestSock(req.botId) : sockOf(req);

  if (!sock) return res.status(400).json({ error: 'Бот не подключен' });

  await sock.sendMessage(jid, {
    text,
    edit: { id, remoteJid: jid, fromMe: true }
  });

  applyEdit(req.botId, id, text);

  res.json({ ok: true });
});

app.get('/api/client/pins', resolveBotId, (req, res) => {
  const bots = getData().bots || [];

  res.json({ pins: getPins(req.botId, req.query.chat || '') });
});

app.post('/api/client/pin', resolveBotId, async (req, res) => {
  const { jid, id, unpin } = req.body || {};

  const bots = getData().bots || [];
  const botId = req.botId;
    const sock = req.isGuest ? getGuestSock(botId) : getSock(botId);

  if (unpin) {
    deletePin(botId, jid, id);
  } else {
    const row = findMessage(botId, id);

    upsertPin(
      botId,
      jid,
      id,
      row?.text || '(медиа)',
      row?.senderJid || '',
      row?.ts || Date.now()
    );
  }

  // Закреп в самом WhatsApp (видно в официальном приложении, 7 дней)
  if (sock) {
    const row = findMessage(botId, id);

    try {
      const baileys = await import('@whiskeysockets/baileys');
      const { generateWAMessageFromContent, proto } = baileys;

      const key = {
        id,
        remoteJid: jid,
        fromMe: Boolean(row?.fromMe),
        ...(!row?.fromMe && jid.endsWith('@g.us')
          ? { participant: row?.senderJid }
          : {})
      };

      const pinMsg = proto.Message.fromObject({
        pinInChatMessage: {
          key,
          type: unpin ? 2 : 1,
          senderTimestampMs: Date.now()
        }
      });

      const template = await generateWAMessageFromContent(jid, pinMsg, {});

      const payload = {
        messageContextInfo: { messageAddOnDurationInSecs: 604800 },
        ...template.message
      };

      await sock.relayMessage(jid, payload, { messageId: template.key.id });

      console.log('[client] WA-pin отправлен в WhatsApp');
    } catch (e) {
      console.log('[client] WA-pin не удался (локальный закреплён):', e.message);
    }
  }

  res.json({ ok: true });
});

// ---------- Авторизация медиа по токену в URL ----------
function mediaAuth(req, res, next) {
  const token = req.query.token || (req.headers.authorization || '').replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'Нет доступа' });

  if (getData().appSessions?.[token]) return next();
  if (findGuestByToken(token)) return next();

  return res.status(401).json({ error: 'Нет доступа' });
}

app.get('/api/media/:bot/:file', mediaAuth, (req, res) => {
  res.sendFile(
    path.join(
      process.cwd(),
      'data',
      'media',
      req.params.bot,
      req.params.file
    )
  );
});

app.get('/api/client/avatar', resolveBotId, async (req, res) => {
  const { jid } = req.query;

  const bots = getData().bots || [];
  const sock = req.isGuest ? getGuestSock(req.botId) : sockOf(req);

  if (!sock || !jid) return res.status(404).json({ error: 'нет' });

  const safe = String(jid).replace(/[^\w@.-]/g, '');
  const file = path.join(
    process.cwd(),
    'data',
    'media',
    'avatars',
    `${safe}.jpg`
  );

  if (fs.existsSync(file)) return res.sendFile(file);

  try {
    const url = await sock.profilePictureUrl(jid, 'image');
    const r = await fetch(url);

    if (!r.ok) throw new Error(`pic HTTP ${r.status}`);

    const buf = Buffer.from(await r.arrayBuffer());

    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, buf);

    res.sendFile(file);
  } catch {
    res.status(404).json({ error: 'нет аватарки' });
  }
});
// ---------- Конвертация голосовых webm → ogg (для WhatsApp) ----------
let ffmpegPath = null;

async function getFfmpeg() {
  if (ffmpegPath === null) {
    try {
      ffmpegPath = (await import('ffmpeg-static')).default;
    } catch {
      ffmpegPath = '';
    }
  }

  return ffmpegPath || null;
}

function toOgg(buffer) {
  return new Promise(async (resolve, reject) => {
    const ff = await getFfmpeg();

    if (!ff) return reject(new Error('ffmpeg-static не установлен'));

    const inPath = path.join(os.tmpdir(), `wa-in-${Date.now()}.webm`);
    const outPath = path.join(os.tmpdir(), `wa-out-${Date.now()}.ogg`);

    fs.writeFileSync(inPath, buffer);

    execFile(
      ff,
      ['-i', inPath, '-c:a', 'copy', '-map_metadata', '-1', outPath],
      { timeout: 30000 },
      (err) => {
        try {
          fs.unlinkSync(inPath);
        } catch {}

        if (err) {
          try {
            fs.unlinkSync(outPath);
          } catch {}

          return reject(err);
        }

        const out = fs.readFileSync(outPath);

        try {
          fs.unlinkSync(outPath);
        } catch {}

        resolve(out);
      }
    );
  });
}
// ---------- Отправка фото/видео/документов из веб-клиента ----------
app.post('/api/client/send-media', resolveBotId, async (req, res) => {
  const { jid, kind, data, fileName, mimetype, caption } = req.body || {};

  const bots = getData().bots || [];
  const sock = req.isGuest ? getGuestSock(req.botId) : sockOf(req);

  if (!sock) return res.status(400).json({ error: 'Бот не подключен' });

  const buffer = Buffer.from(data, 'base64');

  let payload;

    if (kind === 'image') {
    payload = { image: buffer, caption: caption || undefined };
    } else if (kind === 'audio') {
    let audioBuf = buffer;

    try {
      audioBuf = await toOgg(buffer);
      console.log('[client] голосовое сконвертировано в ogg');
    } catch (e) {
      console.log('[client] конвертация не удалась, шлю как есть:', e.message);
    }

    payload = {
      audio: audioBuf,
      mimetype: 'audio/ogg; codecs=opus',
      ptt: true
    };
  } else if (kind === 'video') {
    payload = { video: buffer, caption: caption || undefined };
  } else {
    payload = {
      document: buffer,
      fileName: fileName || 'file',
      mimetype: mimetype || 'application/octet-stream'
    };
  }
  if (jid.endsWith('@g.us') && getPlugins(req.botId).trigger) {
    try {
      const meta = await sock.groupMetadata(jid);
      payload.mentions = (meta.participants || []).map((pp) => pp.id);
    } catch {}
  }
  await sock.sendMessage(jid, payload);

  res.json({ ok: true });
});
// ---------- Скрытые чаты ----------

app.post('/api/client/chat/hide', resolveBotId, (req, res) => {
  const { jid, pass } = req.body || {};
  const bots = getData().bots || [];

  if (!jid || !pass) return res.status(400).json({ error: 'Нет пароля' });

  const hash = crypto.createHash('sha256').update(String(pass)).digest('hex');

  hideChat(req.botId, jid, hash);

  res.json({ ok: true });
});

app.post('/api/client/chat/unhide', resolveBotId, (req, res) => {
  const { jid } = req.body || {};
  const bots = getData().bots || [];

  unhideChatRow(req.botId, jid);

  res.json({ ok: true });
});

app.get('/api/client/hidden', resolveBotId, (req, res) => {
  const bots = getData().bots || [];
  const botId = req.botId;
  const pass = req.query.pass || '';

  if (!pass) return res.json({ chats: [] });

  const hash = crypto.createHash('sha256').update(pass).digest('hex');
  const jids = listHiddenRows(botId)
    .filter((r) => r.hash === hash)
    .map((r) => r.jid);

  res.json({ chats: listChatsByIds(botId, jids) });
});
// ---------- Чаты: закрепление и удаление ----------

app.post('/api/client/chat/pinned', resolveBotId, (req, res) => {
  const { jid, pinned } = req.body || {};
  const bots = getData().bots || [];

  if (jid) setChatPinned(req.botId, jid, Boolean(pinned));

  res.json({ ok: true });
});

app.post('/api/client/chat/delete', resolveBotId, (req, res) => {
  const { jid } = req.body || {};
  const bots = getData().bots || [];

  if (jid) deleteChat(req.botId, jid);

  res.json({ ok: true });
});
app.get('/api/client/receipts', resolveBotId, (req, res) => {
  const bots = getData().bots || [];

  res.json({ receipts: getReceipts(req.botId, req.query.msg || '') });
});
// ---------- Пересылка сообщений ----------

app.post('/api/client/forward', resolveBotId, async (req, res) => {
  const { ids, targets } = req.body || {};
  const bots = getData().bots || [];
  const botId = req.botId;
    const sock = req.isGuest ? getGuestSock(botId) : getSock(botId);

  if (!sock) return res.status(400).json({ error: 'Бот не подключен' });

  if (!Array.isArray(ids) || !ids.length || !Array.isArray(targets) || !targets.length) {
    return res.status(400).json({ error: 'Некорректные параметры' });
  }

  const rows = ids.map((id) => findMessage(botId, id)).filter(Boolean);
  let sent = 0;

  for (const target of targets) {
    for (const row of rows) {
      try {
        let payload = null;

        if (row.mediaPath && fs.existsSync(row.mediaPath)) {
          const buf = fs.readFileSync(row.mediaPath);

          if (row.kind === 'image') {
            payload = { image: buf, caption: row.text || undefined };
          } else if (row.kind === 'video') {
            payload = { video: buf, caption: row.text || undefined };
          } else if (row.kind === 'audio') {
            payload = { audio: buf, mimetype: 'audio/ogg; codecs=opus', ptt: true };
          } else {
            payload = { document: buf, fileName: 'file' };
          }
        } else if (row.text) {
          payload = { text: row.text };
        }

        if (payload) {
          await sock.sendMessage(target, payload);
          sent++;
        }
      } catch {}
    }
  }

  res.json({ ok: true, sent });
});
// ---------- Удаление сообщений ----------
app.post('/api/client/delete', resolveBotId, async (req, res) => {
  const { jid, id, mode } = req.body || {};
  const bots = getData().bots || [];
  const botId = req.botId;
    const sock = req.isGuest ? getGuestSock(botId) : getSock(botId);

  // «Удалить у меня» — только локально
  if (mode === 'me') {
    deleteMessageRow(botId, id);
    return res.json({ ok: true });
  }

  // «Удалить у всех» — настоящий delete в WhatsApp
  if (!sock) return res.status(400).json({ error: 'Бот не подключен' });

  const row = findMessage(botId, id);

  const key = {
    id,
    remoteJid: jid,
    fromMe: Boolean(row?.fromMe),
    ...(!row?.fromMe && jid.endsWith('@g.us')
      ? { participant: row?.senderJid }
      : {})
  };

  try {
    await sock.sendMessage(jid, { delete: key });
    deleteMessageRow(botId, id);
    res.json({ ok: true });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});
// ---------- Профиль группы ----------

app.get('/api/client/groupinfo', resolveBotId, async (req, res) => {
  const chat = req.query.chat || '';
  const bots = getData().bots || [];
  const sock = req.isGuest ? getGuestSock(req.botId) : sockOf(req);

  if (!sock || !chat.endsWith('@g.us')) {
    return res.json({ ok: false });
  }

  const norm = (j) => String(j || '').split('@')[0].split(':')[0];

  try {
    const meta = await sock.groupMetadata(chat);
    const contacts = getContacts();

    const me = (meta.participants || []).find(
      (p) => norm(p.id) === norm(sock.user?.id)
    );

    let invite = '';

    try {
      invite = await sock.groupInviteCode(chat);
    } catch {}

    res.json({
      ok: true,
      subject: meta.subject,
      desc: meta.desc || '',
      created: meta.creation || 0,
      meAdmin: Boolean(me?.admin),
      invite: invite ? `https://chat.whatsapp.com/${invite}` : '',
      participants: (meta.participants || []).map((p) => ({
        jid: p.id,
        admin: p.admin || null,
        name: contacts[p.id] || null
      }))
    });
  } catch (e) {
    res.json({ ok: false, error: e.message });
  }
});

app.get('/api/client/media', resolveBotId, (req, res) => {
  const bots = getData().bots || [];

  res.json({
    media: listMedia(
      req.botId,
      req.query.chat || '',
      Number(req.query.limit) || 60
    )
  });
});

app.post('/api/client/groupaction', resolveBotId, async (req, res) => {
  const { chat, action, jid, value } = req.body || {};
  const bots = getData().bots || [];
  const sock = req.isGuest ? getGuestSock(req.botId) : sockOf(req);

  if (!sock) return res.status(400).json({ error: 'Бот не подключен' });

  try {
    if (action === 'kick') {
      await sock.groupParticipantsUpdate(chat, [jid], 'remove');
    } else if (action === 'promote') {
      await sock.groupParticipantsUpdate(chat, [jid], 'promote');
    } else if (action === 'demote') {
      await sock.groupParticipantsUpdate(chat, [jid], 'demote');
    } else if (action === 'leave') {
      await sock.groupLeave(chat);
    } else if (action === 'revoke') {
      await sock.groupRevokeInvite(chat);
    } else if (action === 'subject') {
      await sock.groupUpdateSubject(chat, value);
    } else if (action === 'desc') {
      await sock.groupUpdateDescription(chat, value);
    } else {
      return res.status(400).json({ error: 'Неизвестное действие' });
    }

    res.json({ ok: true });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});
// ---------- Избранное ----------

app.post('/api/client/star', resolveBotId, (req, res) => {
  const { jid, id, unstar } = req.body || {};
  const bots = getData().bots || [];

  setStarred(req.botId, id, !unstar);

  res.json({ ok: true });
});
// ---------- Реакции ----------
app.post('/api/client/react', resolveBotId, async (req, res) => {
  const { jid, id, emoji } = req.body || {};
  const sock = req.isGuest ? getGuestSock(req.botId) : getSock(req.botId);

  if (!sock) return res.status(400).json({ error: 'Бот не подключен' });

  const row = findMessage(req.botId, id);
  const key = {
    id,
    remoteJid: jid,
    fromMe: Boolean(row?.fromMe),
    ...(!row?.fromMe && jid.endsWith('@g.us')
      ? { participant: row?.senderJid }
      : {})
  };

  try {
    await sock.sendMessage(jid, { react: { text: emoji || '', key } });
    res.json({ ok: true });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});
app.get('/api/client/stars', resolveBotId, (req, res) => {
  const bots = getData().bots || [];

  res.json({
    stars: listStars(req.botId, req.query.chat || '')
  });
});

// ---------- Транскрибация голосовых ----------

app.post('/api/client/transcribe', resolveBotId, async (req, res) => {
  const { id } = req.body || {};
  const bots = getData().bots || [];
  const botId = req.botId;
  const row = findMessage(botId, id);

  if (!row?.mediaPath) {
    return res.status(400).json({ error: 'Голосовое не найдено' });
  }

  const key =
    config.groqKey ||
    config.groqApiKey ||
    process.env.GROQ_API_KEY ||
    '';

  if (!key) {
    return res
      .status(400)
      .json({ error: 'Нет ключа Groq (groqKey) в config.js' });
  }

  try {
    const buf = fs.readFileSync(row.mediaPath);
    const form = new FormData();

    form.append(
      'file',
      new Blob([buf], { type: 'audio/ogg' }),
      'audio.ogg'
    );
    form.append('model', 'whisper-large-v3');
    form.append('language', 'ru');

    const r = await fetch(
      'https://api.groq.com/openai/v1/audio/transcriptions',
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}` },
        body: form
      }
    );

    const d = await r.json();

    if (!r.ok) throw new Error(d?.error?.message || 'Ошибка Groq');

    updateTranscript(botId, id, d.text || '');

    res.json({ text: d.text || '' });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});
// ---------- Плагины ----------

app.get('/api/plugins', resolveBotId, (req, res) => {
  res.json({ plugins: getPlugins(req.botId) });
});
app.post('/api/plugins', resolveBotId, async (req, res) => {
  const { botId, ...patch } = req.body || {};

  const bots = getData().bots || [];
  const id = botId || req.botId;

  const plugins = setPlugins(id, patch);

    const sock = req.isGuest ? getGuestSock(id) : getSock(id);
  if (sock) await applyPlugins(sock, id);

  res.json({ plugins });
});
// ---------- Служебные ----------

app.get('/api/health', (req, res) => {
  res.json({ ok: true });
});

app.post('/api/auth/login', (req, res) => {
  if (!loginRateLimit(req, res)) return;

  const password = req.body?.password;

  if (password !== config.ownerPassword) {
    req.loginRec.fails += 1;

    if (req.loginRec.fails >= 10) {
      req.loginRec.blockedUntil = Date.now() + 5 * 60 * 1000;
      req.loginRec.fails = 0;
    }

    return res.status(401).json({ error: 'Неверный пароль' });
  }

  req.loginRec.fails = 0;

  res.json({
    token: createToken({ role: 'owner' }, 7)
  });
});

app.get('/api/me', authRequired, (req, res) => {
  if (req.auth.role === 'owner') {
    return res.json({ role: 'owner' });
  }

  if (req.auth.role === 'friend') {
    const data = getData();

    const link = data.links.find(
      (item) =>
        item.id === req.auth.linkId &&
        item.friendId === req.auth.friendId
    );

    if (!link || !link.active) {
      return res.status(403).json({ error: 'Ссылка доступа отключена' });
    }

    const friend = data.friends.find((item) => item.id === link.friendId);

    if (!friend) {
      return res.status(403).json({ error: 'Профиль друга не найден' });
    }

    return res.json({
      role: 'friend',
      friendId: friend.id,
      name: friend.name
    });
  }

  return res.status(403).json({ error: 'Неизвестная роль' });
});
// ---------- Группы: настройки по группам ----------

app.get('/api/groups', resolveBotId, async (req, res) => {
  const data = getData();
  const result = [];

  for (const bot of data.bots) {
    const sock = getSock(bot.id);
    if (!sock) continue;

    try {
      const all = await sock.groupFetchAllParticipating();

      result.push({
        botId: bot.id,
        botName: bot.name,
        groups: Object.values(all).map((g) => ({
          id: g.id,
          name: g.subject,
          size: g.participants?.length || 0,
          approval: data.approvedGroups?.[bot.id]?.[g.id] || null
        }))
      });
    } catch {}
  }

  res.json({ groups: result });
});

app.get(
  '/api/groups/:botId/:groupJid/features',
  resolveBotId,
  (req, res) => {
    const key = `${req.params.botId}:${req.params.groupJid}`;
    const state = getData().groupStates?.[key]?.features || {};
    res.json({ features: state });
  }
);

app.patch(
  '/api/groups/:botId/:groupJid/features/:featureId',
  resolveBotId,
  (req, res) => {
    const { featureId } = req.params;
    const { enabled } = req.body || {};

    if (!features.has(featureId)) {
      return res.status(404).json({ error: 'Функция не найдена' });
    }

    if (typeof enabled !== 'boolean') {
      return res
        .status(400)
        .json({ error: 'enabled должен быть boolean' });
    }

    updateData((data) => {
      data.groupStates = data.groupStates || {};
      const key = `${req.params.botId}:${req.params.groupJid}`;
      data.groupStates[key] = data.groupStates[key] || {};
      data.groupStates[key].features =
        data.groupStates[key].features || {};
      data.groupStates[key].features[featureId] = { enabled };
    });

    res.json({ ok: true });
  }
);
app.get('/api/groups/:botId/:groupJid/points', resolveBotId, (req, res) => {
  const st =
    getData().groupStates?.[`${req.params.botId}:${req.params.groupJid}`] ||
    {};

  const users = Object.entries(st.rating?.users || {}).map(
    ([jid, u]) => ({ jid, points: u.points || 0 })
  );

  res.json({ users });
});
// ---------- Лидерборды APK ----------

app.get('/api/groups/:botId/:groupJid/apk-leaders', resolveBotId, (req, res) => {
  const today = getRangeTop(req.params.groupJid, dayKeysBack(1, 0));
  const week = getRangeTop(req.params.groupJid, dayKeysBack(7, 0));
  const month = getRangeTop(req.params.groupJid, dayKeysBack(30, 0));

  res.json({
    today: today.slice(0, 10).map((u) => ({ jid: u.jid, apk: u.apk })),
    week: week.slice(0, 10).map((u) => ({ jid: u.jid, apk: u.apk })),
    month: month.slice(0, 10).map((u) => ({ jid: u.jid, apk: u.apk }))
  });
});

app.post('/api/groups/:botId/:groupJid/apk-reward', resolveBotId, (req, res) => {
  const { jid, bonus } = req.body || {};
  
  if (!jid) return res.status(400).json({ error: 'Укажи участника' });
  
  const points = addPoints(req.params.botId, req.params.groupJid, jid, Number(bonus) || 100);
  
  res.json({ ok: true, points });
});
app.post('/api/groups/:botId/:groupJid/points', resolveBotId, (req, res) => {
  const { phone, jid, delta } = req.body || {};

  let targetJid = jid;

  if (!targetJid && phone) {
    const digits = String(phone).replace(/\D/g, '');
    targetJid = `${digits}@s.whatsapp.net`;
  }

  if (!targetJid) {
    return res.status(400).json({ error: 'Укажи участника или номер' });
  }

  const r = changePoints(
    req.params.botId,
    req.params.groupJid,
    targetJid,
    Number(delta) || 0
  );

  if (!r.ok) return res.status(400).json({ error: r.error });

  res.json({ ok: true, points: r.points, jid: targetJid });
});
app.post(
  '/api/groups/:botId/:groupJid/expiry',
  resolveBotId,
  (req, res) => {
    const { botId, groupJid } = req.params;
    const { until } = req.body || {};

    const data = getData();
    const rec = data.approvedGroups?.[botId]?.[groupJid];

    if (!rec) {
      return res.status(400).json({ error: 'Группа не одобрена' });
    }

    updateData((d) => {
      d.approvedGroups[botId][groupJid] = {
        ...rec,
        until: until || null,
        trial: until ? rec.trial : false
      };
    });

    if (until) {
      scheduleGroupExpiry(botId, groupJid, until, rec.trial);
    } else {
      cancelGroupEvents(botId, groupJid);
    }

    res.json({ ok: true });
  }
);
// ---------- Антиссылка ----------

app.get('/api/groups/:botId/:groupJid/antilink', resolveBotId, (req, res) => {
  const key = `${req.params.botId}:${req.params.groupJid}`;
  const st = getData().groupStates?.[key] || {};

  res.json(
    st.antilink || {
      enabled: false,
      types: [],
      maxWarns: 3,
      punish: 'kick',
      warns: {}
    }
  );
});
// ---------- Публичный список функций (для админ-панели) ----------

app.get('/api/public/features', (req, res) => {
  res.json({
    features: [...features.values()].map((f) => ({
      id: f.id,
      name: f.name,
      description: f.description,
      enabled: f.defaultEnabled !== false
    }))
  });
});

// ---------- Админ-панель группы по токену ----------

function adminSession(token) {
  const s = getData().adminSessions?.[token];

  if (!s) return null;
  if (s.expiresAt && s.expiresAt < Date.now()) return null;

  return s;
}

async function checkAdmin(s) {
  const sock = getSock(s.botId);
  if (!sock) return { ok: false, error: 'Бот не подключен' };

  const norm = (j) => String(j).split('@')[0].split(':')[0];

  try {
    const meta = await sock.groupMetadata(s.groupJid);

    const me = (meta.participants || []).find(
      (p) => norm(p.id) === norm(s.userJid)
    );

    const isOwner = norm(s.userJid) === norm(getData().ownerJid || '');

    if (!me?.admin && !isOwner) {
      return { ok: false, error: 'Ты больше не админ этой группы' };
    }

    return { ok: true, meta };
  } catch {
    return { ok: false, error: 'Группа недоступна' };
  }
}

app.get('/api/admin/:token/info', async (req, res) => {
  const s = adminSession(req.params.token);

  if (!s) {
    return res
      .status(403)
      .json({ error: 'Ссылка недействительна или устарела. Запроси новую: !панель' });
  }

  const chk = await checkAdmin(s);
  if (!chk.ok) return res.status(403).json({ error: chk.error });

  const st = getGroupState(s.botId, s.groupJid);

  res.json({
    groupName: chk.meta.subject,
    overrides: st.features || {}
  });
});

app.patch('/api/admin/:token/features/:featureId', async (req, res) => {
  const s = adminSession(req.params.token);

  if (!s) {
    return res
      .status(403)
      .json({ error: 'Ссылка недействительна или устарела' });
  }

  const chk = await checkAdmin(s);
  if (!chk.ok) return res.status(403).json({ error: chk.error });

  const { enabled } = req.body || {};
  const fid = req.params.featureId;

  const current = getGroupState(s.botId, s.groupJid).features || {};

  setGroupState(s.botId, s.groupJid, {
    features: {
      ...current,
      [fid]: { enabled: Boolean(enabled) }
    }
  });

  res.json({ ok: true });
});
// ---------- ИИ-помощник админ-панели ----------
app.post('/api/admin/:token/assistant', async (req, res) => {
  const s = adminSession(req.params.token);

  if (!s) return res.status(403).json({ error: 'Сессия недействительна' });

  const question = String(req.body?.question || '').trim();

  if (!question) return res.status(400).json({ error: 'Нет вопроса' });

  const key =
    config.groqKey || config.groqApiKey || process.env.GROQ_API_KEY || '';

  if (!key) {
    return res
      .status(400)
      .json({ error: 'Не настроен Groq (groqKey в config.js)' });
  }

  const feats = [...features.values()].map((f) => ({
    функция: f.name,
    описание: f.description || '',
    команды: (f.menu || []).map((m) => `${m.cmd} — ${m.desc}`)
  }));

  try {
    const r = await fetch(
      'https://api.groq.com/openai/v1/chat/completions',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: 'llama-3.1-8b-instant',
          messages: [
            {
              role: 'system',
              content:
                'Ты — Миранда, дружелюбный помощник внутри админ-панели WhatsApp-бота. ' +
                'Пользователь — админ группы. Отвечай на русском, коротко (до 6 предложений), по делу. ' +
                'Переключатели в админ-панели включают/выключают функции бота именно в этой группе. ' +
                'Если спрашивают про кнопку — объясни, что она делает. ' +
                `Список функций и команд бота: ${JSON.stringify(feats)}`
            },
            { role: 'user', content: question }
          ],
          temperature: 0.4
        })
      }
    );

    const d = await r.json();

    if (!r.ok) throw new Error(d?.error?.message || 'Ошибка Groq');

    res.json({ answer: d?.choices?.[0]?.message?.content || 'Не знаю ответа.' });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});
app.post('/api/groups/:botId/:groupJid/antilink', resolveBotId, (req, res) => {
  const key = `${req.params.botId}:${req.params.groupJid}`;
  const { enabled, types, maxWarns, punish } = req.body || {};

  updateData((d) => {
    d.groupStates = d.groupStates || {};
    const s = d.groupStates[key] || (d.groupStates[key] = {});
    const al = s.antilink || (s.antilink = { warns: {} });

    if (typeof enabled === 'boolean') al.enabled = enabled;

    if (Array.isArray(types)) {
      al.types = types.filter((t) =>
        ['tiktok', 'wa', 'tg', 'insta'].includes(t)
      );
    }

    if (Number(maxWarns) >= 1) al.maxWarns = Number(maxWarns);
    if (punish === 'kick' || punish === 'none') al.punish = punish;
  });

  res.json({ ok: true });
});
// ---------- Функции и их настройки ----------

app.get('/api/features', resolveBotId, (req, res) => {
  const data = getData();

  const list = Array.from(features.values()).map((feature) => {
    const enabled =
      data.features[feature.id]?.enabled ??
      feature.defaultEnabled !== false;

    return {
      id: feature.id,
      name: feature.name,
      description: feature.description || '',
      category: feature.category || 'Другое',
      defaultEnabled: feature.defaultEnabled !== false,
      enabled,
      settingsSchema: feature.settingsSchema || [],
      settings: getFeatureSettings(feature, null)
    };
  });

  res.json({ features: list });
});
app.get('/api/features/overrides', resolveBotId, (req, res) => {
  const data = getData();
  const bots = {};
  const groups = {};

  for (const b of data.bots || []) {
    for (const [fid, ov] of Object.entries(b.features || {})) {
      if (typeof ov?.enabled === 'boolean') {
        bots[fid] = (bots[fid] || 0) + 1;
      }
    }
  }

  for (const st of Object.values(data.groupStates || {})) {
    for (const [fid, ov] of Object.entries(st?.features || {})) {
      if (typeof ov?.enabled === 'boolean') {
        groups[fid] = (groups[fid] || 0) + 1;
      }
    }
  }

  res.json({ bots, groups });
});
app.patch('/api/features/:id', resolveBotId, (req, res) => {
  const featureId = req.params.id;
  const { enabled } = req.body || {};

  if (!features.has(featureId)) {
    return res.status(404).json({ error: 'Функция не найдена' });
  }

  if (typeof enabled !== 'boolean') {
    return res.status(400).json({ error: 'enabled должен быть boolean' });
  }

  updateData((data) => {
    data.features[featureId] = {
      ...(data.features[featureId] || {}),
      enabled
    };
  });

  io.to('owners').emit('feature:update', {
    id: featureId,
    enabled
  });

  res.json({
    ok: true,
    id: featureId,
    enabled
  });
});

app.patch('/api/features/:id/settings', resolveBotId, (req, res) => {
  const feature = features.get(req.params.id);

  if (!feature) {
    return res.status(404).json({ error: 'Функция не найдена' });
  }

  const { result, error } = validateFeatureSettings(feature, req.body);

  if (error) return res.status(400).json({ error });

  updateData((data) => {
    data.featureSettings = data.featureSettings || {};
    data.featureSettings[feature.id] = {
      ...(data.featureSettings[feature.id] || {}),
      ...result
    };
  });

  res.json({ ok: true });
});
app.get('/api/groups/:botId/:groupJid/rules', resolveBotId, (req, res) => {
  const key = `${req.params.botId}:${req.params.groupJid}`;
  const rules = getData().groupStates?.[key]?.rules || '';
  res.json({ rules });
});

app.post('/api/groups/:botId/:groupJid/rules', resolveBotId, (req, res) => {
  updateData((data) => {
    data.groupStates = data.groupStates || {};
    const key = `${req.params.botId}:${req.params.groupJid}`;
    data.groupStates[key] = data.groupStates[key] || {};
    data.groupStates[key].rules = String(req.body?.rules || '');
  });

  res.json({ ok: true });
});

// ---------- Боты ----------

app.get('/api/bots', resolveBotId, (req, res) => {
  res.json({ bots: listPublicBots() });
});

app.post('/api/bots', resolveBotId, (req, res) => {
  const name = (req.body?.name || 'Бот').trim();
  const bot = createBotRecord(name, 'creator', null);

  res.status(201).json({
    bot: publicBot(bot.id)
  });
});

app.post('/api/bots/:id/connect', resolveBotId, async (req, res) => {
  try {
    await connectBot(req.params.id);
    res.json({ bot: publicBot(req.params.id) });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.post('/api/bots/:id/logout', resolveBotId, async (req, res) => {
  await logoutBot(req.params.id);
  res.json({ ok: true });
});

app.delete('/api/bots/:id', resolveBotId, async (req, res) => {
  await deleteBot(req.params.id);
  res.json({ ok: true });
});

app.patch(
  '/api/bots/:id/features/:featureId',
  resolveBotId,
  (req, res) => {
    const { id, featureId } = req.params;
    const { enabled } = req.body || {};

    if (!features.has(featureId)) {
      return res.status(404).json({ error: 'Функция не найдена' });
    }

    if (enabled !== null && typeof enabled !== 'boolean') {
      return res
        .status(400)
        .json({ error: 'enabled должен быть boolean или null' });
    }

    const data = getData();
    const bot = data.bots.find((item) => item.id === id);

    if (!bot) {
      return res.status(404).json({ error: 'Бот не найден' });
    }

    updateData((draft) => {
      const targetBot = draft.bots.find((item) => item.id === id);

      if (enabled === null) {
        delete targetBot.features[featureId];
      } else {
        targetBot.features[featureId] = { enabled };
      }
    });

    res.json({ ok: true });
  }
);

app.get('/api/bots/:id/settings', resolveBotId, (req, res) => {
  const bot = getData().bots.find((item) => item.id === req.params.id);

  if (!bot) {
    return res.status(404).json({ error: 'Бот не найден' });
  }

  res.json({ settings: getBotSettings(bot) });
});
app.get('/api/bots/:id/features', resolveBotId, (req, res) => {
  const bot = getData().bots.find((item) => item.id === req.params.id);
  if (!bot) return res.status(404).json({ error: 'Бот не найден' });
  res.json({ features: bot.features || {} });
});
app.patch('/api/bots/:id/settings', resolveBotId, (req, res) => {
  const bot = getData().bots.find((item) => item.id === req.params.id);

  if (!bot) {
    return res.status(404).json({ error: 'Бот не найден' });
  }

  const body = req.body || {};
  const next = { ...getBotSettings(bot) };

  if (body.prefix !== undefined) {
    if (
      typeof body.prefix !== 'string' ||
      body.prefix.length === 0 ||
      body.prefix.length > 5
    ) {
      return res
        .status(400)
        .json({ error: 'Префикс должен быть строкой от 1 до 5 символов' });
    }
    next.prefix = body.prefix;
  }

  if (body.groupPolicy !== undefined) {
    if (!['all', 'whitelist', 'disabled'].includes(body.groupPolicy)) {
      return res.status(400).json({ error: 'Некорректный groupPolicy' });
    }
    next.groupPolicy = body.groupPolicy;
  }

  if (body.userPolicy !== undefined) {
    if (!['all', 'whitelist'].includes(body.userPolicy)) {
      return res.status(400).json({ error: 'Некорректный userPolicy' });
    }
    next.userPolicy = body.userPolicy;
  }

  if (body.groupWhitelist !== undefined) {
    if (!Array.isArray(body.groupWhitelist)) {
      return res
        .status(400)
        .json({ error: 'groupWhitelist должен быть массивом' });
    }
    next.groupWhitelist = body.groupWhitelist.map(String).filter(Boolean);
  }

  if (body.userWhitelist !== undefined) {
    if (!Array.isArray(body.userWhitelist)) {
      return res
        .status(400)
        .json({ error: 'userWhitelist должен быть массивом' });
    }
    next.userWhitelist = body.userWhitelist.map(String).filter(Boolean);
  }

  if (body.autoConnect !== undefined) {
    if (typeof body.autoConnect !== 'boolean') {
      return res
        .status(400)
        .json({ error: 'autoConnect должен быть boolean' });
    }
    next.autoConnect = body.autoConnect;
  }

  updateData((data) => {
    const target = data.bots.find((item) => item.id === req.params.id);
    target.settings = next;
  });

  res.json({ settings: next });
});

// ---------- Лотерея ----------

app.get('/api/lottery/:botId/:groupJid', resolveBotId, (req, res) => {
  res.json({
    state: getLotState(req.params.botId, req.params.groupJid)
  });
});

app.post('/api/lottery/:botId/:groupJid/lots', resolveBotId, (req, res) => {
  const lot = createLot(req.params.botId, req.params.groupJid, req.body || {});
  res.json({ ok: true, lot });
});

app.post(
  '/api/lottery/:botId/:groupJid/lots/:lotId/draw',
  resolveBotId,
  (req, res) => {
    const result = drawLot(
      req.params.botId,
      req.params.groupJid,
      req.params.lotId,
      Number(req.body?.winners) || 3
    );

    if (!result.ok) return res.status(400).json({ error: result.error });
    res.json(result);
  }
);

app.post(
  '/api/lottery/:botId/:groupJid/lots/:lotId/close',
  resolveBotId,
  (req, res) => {
    mutateLottery(req.params.botId, req.params.groupJid, (s) => {
      const lot = s.lots[req.params.lotId];
      if (lot) lot.status = 'closed';
      return { ok: true };
    });
    res.json({ ok: true });
  }
);

app.delete(
  '/api/lottery/:botId/:groupJid/lots/:lotId',
  resolveBotId,
  (req, res) => {
    mutateLottery(req.params.botId, req.params.groupJid, (s) => {
      delete s.lots[req.params.lotId];
      return { ok: true };
    });
    res.json({ ok: true });
  }
);

app.patch(
  '/api/lottery/:botId/:groupJid/kopilka',
  resolveBotId,
  (req, res) => {
    mutateLottery(req.params.botId, req.params.groupJid, (s) => {
      Object.assign(s.kopilka, req.body || {});
      return { ok: true };
    });
    res.json({ ok: true });
  }
);

app.post(
  '/api/lottery/:botId/:groupJid/kopilka/award',
  resolveBotId,
  (req, res) => {
    const r = awardKopilka(
      req.params.botId,
      req.params.groupJid,
      req.body?.jid || null
    );

    if (!r.ok) return res.status(400).json({ error: r.error });
    res.json(r);
  }
);

app.post('/api/lottery/:botId/:groupJid/reset', resolveBotId, (req, res) => {
  res.json(resetPeriod(req.params.botId, req.params.groupJid));
});

app.patch(
  '/api/lottery/:botId/:groupJid/players/:jid',
  resolveBotId,
  (req, res) => {
    mutateLottery(req.params.botId, req.params.groupJid, (s) => {
      const p = ensurePlayer(s, req.params.jid);

      if (req.body?.balance !== undefined) {
        p.balance = Number(req.body.balance) || 0;
      }
      if (req.body?.tickets !== undefined) {
        p.tickets = Number(req.body.tickets) || 0;
      }

      return { ok: true };
    });
    res.json({ ok: true });
  }
);
app.patch(
  '/api/lottery/:botId/:groupJid/lots/:lotId/comment',
  resolveBotId,
  (req, res) => {
    const { slot, text } = req.body || {};

    mutateLottery(req.params.botId, req.params.groupJid, (s) => {
      const lot = s.lots[req.params.lotId];
      if (!lot) return { ok: false };

      lot.comments = lot.comments || {};

      if (text) lot.comments[Number(slot)] = String(text);
      else delete lot.comments[Number(slot)];

      return { ok: true };
    });

    res.json({ ok: true });
  }
);
// ---------- Бот: имя, аватар, отладка ----------

app.post('/api/bot/:botId/name', resolveBotId, async (req, res) => {
  const sock = getSock(req.params.botId);
  const name = String(req.body?.name || '').trim();

  if (!sock) return res.status(400).json({ error: 'Бот не подключен' });
  if (!name) return res.status(400).json({ error: 'Укажи имя' });

  try {
    await sock.updateProfileName(name);

    updateData((data) => {
      const b = data.bots.find((x) => x.id === req.params.botId);
      if (b) b.name = name;
    });

    res.json({ ok: true });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.post('/api/bot/:botId/avatar', resolveBotId, async (req, res) => {
  const sock = getSock(req.params.botId);
  const image = String(req.body?.image || '');

  if (!sock) return res.status(400).json({ error: 'Бот не подключен' });
  if (!image) return res.status(400).json({ error: 'Нет изображения' });

  try {
    const buffer = Buffer.from(image, 'base64');
    await sock.updateProfilePicture(sock.user.id, buffer);
    res.json({ ok: true });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.get('/api/bot/:botId/debug', resolveBotId, (req, res) => {
  const debug = getData().debugMode?.[req.params.botId] || null;

  if (debug?.until && debug.until <= Date.now()) {
    return res.json({ debug: null });
  }

  res.json({ debug });
});

app.post('/api/bot/:botId/debug', resolveBotId, (req, res) => {
  const { off, minutes } = req.body || {};

  updateData((data) => {
    data.debugMode = data.debugMode || {};

    if (off) {
      delete data.debugMode[req.params.botId];
      return;
    }

    const mins = Number(minutes) || 60;

    data.debugMode[req.params.botId] = {
      until: Date.now() + mins * 60000,
      startedAt: Date.now()
    };
  });

  res.json({ ok: true });
});
// ---------- Реф-страница по коду ----------
app.get(
  '/api/groups/:botId/:groupJid/referrals',
  resolveBotId,
  (req, res) => {
    const key = `${req.params.botId}:${req.params.groupJid}`;
    const st = getData().groupStates?.[key] || {};

    res.json({
      referrals: st.referrals || null,
      joins: st.joins || null
    });
  }
);
app.get(['/r/:code', '/referal/:code'], async (req, res) => {
  const code = String(req.params.code || '').toLowerCase();
  const data = getData();

  let found = null;

  for (const [key, st] of Object.entries(data.groupStates || {})) {
    const rec = st?.referrals?.codes?.[code];

    if (rec) {
      const [botId, groupJid] = key.split(':');
      found = { botId, groupJid, rec };
      break;
    }
  }

  if (!found) {
    return res.status(404).send('Ссылка не найдена или устарела.');
  }

  let waLink = '';
  let groupName = 'группу';

  const sock = getSock(found.botId);

  try {
    const inv = await sock.groupInviteCode(found.groupJid);
    waLink = `https://chat.whatsapp.com/${inv}`;

    const meta = await sock.groupMetadata(found.groupJid);
    groupName = meta.subject || groupName;
  } catch {}

  res.type('html').send(`<!doctype html>
<html lang="ru"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Приглашение в группу</title>
<style>
body{background:#0b1220;color:#e2e8f0;font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0}
.card{background:#121c33;border:1px solid rgba(148,163,184,.2);border-radius:16px;padding:32px;max-width:440px;text-align:center}
input{width:100%;padding:12px;border-radius:10px;border:1px solid rgba(148,163,184,.2);background:#0d1526;color:#e2e8f0;font-size:16px;margin:10px 0}
a.btn,button.btn{display:inline-block;margin-top:18px;padding:14px 28px;border-radius:12px;background:linear-gradient(135deg,#6366f1,#8b5cf6);color:#fff;text-decoration:none;font-weight:700;border:none;cursor:pointer;font-size:16px}
.muted{font-size:13px;color:#94a3b8;margin-top:8px}
</style></head><body>
<div class="card">
<h1>🤖 Тебя зовут в группу «${groupName}»</h1>
<p>Оставь свой номер (необязательно) и нажми кнопку —<br>тот, кто тебя позвал, получит бонус 🎁</p>
<input type="tel" id="phone" placeholder="Твой номер телефона (7999...)" />
<p class="muted">Номер поможет точнее начислить бонус.</p>
<button class="btn" id="joinBtn">Вступить в WhatsApp</button>
</div>
<script>
const btn = document.getElementById('joinBtn');
const phoneInput = document.getElementById('phone');

btn.addEventListener('click', async () => {
  btn.disabled = true;
  btn.textContent = 'Переходим...';

  const phone = phoneInput.value.replace(/\\D/g, '');

  try {
    await fetch('/referal/${code}/visit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone })
    });
  } catch {}

  window.location.href = '${waLink || '#'}';
});
</script>
</body></html>`);
});

app.post('/referal/:code/visit', async (req, res) => {
  const code = String(req.params.code || '').toLowerCase();
  const phone = String(req.body?.phone || '').replace(/\D/g, '');

  updateData((data) => {
    for (const st of Object.values(data.groupStates || {})) {
      const rec = st?.referrals?.codes?.[code];

      if (rec) {
        rec.visits = rec.visits || [];
        rec.visits.push({ at: Date.now(), used: false, phone });
        rec.visits = rec.visits.slice(-50);
        break;
      }
    }
  });

  res.json({ ok: true });
});
// ---------- Настройки функций для бота ----------

app.get('/api/bots/:id/feature-settings', resolveBotId, (req, res) => {
  const bot = getData().bots.find((item) => item.id === req.params.id);

  if (!bot) return res.status(404).json({ error: 'Бот не найден' });

  res.json({ featureSettings: bot.featureSettings || {} });
});

app.patch(
  '/api/bots/:id/feature-settings/:featureId',
  resolveBotId,
  (req, res) => {
    const feature = features.get(req.params.featureId);

    if (!feature) {
      return res.status(404).json({ error: 'Функция не найдена' });
    }

    const bot = getData().bots.find((item) => item.id === req.params.id);

    if (!bot) return res.status(404).json({ error: 'Бот не найден' });

    const { result, error } = validateFeatureSettings(feature, req.body);

    if (error) return res.status(400).json({ error });

    updateData((data) => {
      const target = data.bots.find((item) => item.id === req.params.id);
      target.featureSettings = target.featureSettings || {};
      target.featureSettings[feature.id] = {
        ...(target.featureSettings[feature.id] || {}),
        ...result
      };
    });

    res.json({ ok: true });
  }
);

app.delete(
  '/api/bots/:id/feature-settings/:featureId',
  resolveBotId,
  (req, res) => {
    updateData((data) => {
      const target = data.bots.find((item) => item.id === req.params.id);
      if (target?.featureSettings) {
        delete target.featureSettings[req.params.featureId];
      }
    });

    res.json({ ok: true });
  }
);
// ---------- Рекламная страница ----------

app.get('/api/public/promo', (req, res) => {
  const data = getData();

  let waNumber = config.ownerPhone || '';

  if (!waNumber) {
    const bot = (data.bots || []).find((b) => b.phone);
    waNumber = bot?.phone || '';
  }

  res.json({ promo: data.promo || {}, waNumber });
});

app.patch('/api/promo', resolveBotId, (req, res) => {
  updateData((data) => {
    data.promo = { ...(data.promo || {}), ...(req.body || {}) };
  });

  res.json({ ok: true });
});
const promoRate = new Map();

app.post('/api/public/promo/apply', async (req, res) => {
  const ip =
    req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.ip;
  const now = Date.now();

  const rec = promoRate.get(ip) || {
    count: 0,
    reset: now + 10 * 60 * 1000
  };

  if (now > rec.reset) {
    rec.count = 0;
    rec.reset = now + 10 * 60 * 1000;
  }

  rec.count++;
  promoRate.set(ip, rec);

  if (rec.count > 3) {
    return res
      .status(429)
      .json({ error: 'Слишком много заявок. Попробуйте позже.' });
  }

  const { phone, groupLink, wantTest } = req.body || {};
  const digits = String(phone || '').replace(/\D/g, '');

  if (digits.length < 7) {
    return res
      .status(400)
      .json({ error: 'Укажите корректный номер телефона' });
  }

  const data = getData();
  const testLink = data.promo?.testGroupLink || '';

  let bot = null;
  let sock = null;

  for (const b of data.bots || []) {
    const s = getSock(b.id);
    if (s) {
      bot = b;
      sock = s;
      break;
    }
  }

  let testResult = '';

  if (wantTest && testLink && sock) {
    try {
      const code = (
        testLink.match(/chat\.whatsapp\.com\/([A-Za-z0-9]+)/) || []
      )[1];

      const info = await sock.groupGetInviteInfo(code);
      const personJid = `${digits}@s.whatsapp.net`;

      try {
        await sock.groupParticipantsUpdate(info.id, [personJid], 'add');
        testResult = '🎉 Вы добавлены в тестовую группу!';
      } catch {
        await sock.sendMessage(personJid, {
          text: `Здравствуйте! Вот приглашение в тестовую группу, чтобы познакомиться с ботом: ${testLink}`
        });
        testResult = '📨 Отправили вам личное приглашение в тестовую группу.';
      }
    } catch {
      testResult = 'Не удалось добавить в тест — создатель свяжется с вами.';
    }
  } else if (wantTest && !testLink) {
    testResult = 'Тестовая группа не настроена — создатель свяжется с вами.';
  }

  createApproval({
    botId: bot?.id || '',
    applicantJid: `${digits}@s.whatsapp.net`,
    phone: digits,
    contactPhone: digits,
    name: '',
    groupName: '',
    groupLink: groupLink || '',
    code:
      (String(groupLink || '').match(
        /chat\.whatsapp\.com\/([A-Za-z0-9]+)/
      ) || [])[1] || '',
    trial: true,
    source: 'promo',
    wantTest: Boolean(wantTest),
    text: 'Заявка с рекламной страницы'
  });

  const ownerJid = data.ownerJid;

  if (ownerJid && sock) {
    await sock
      .sendMessage(ownerJid, {
        text:
          '📥 *Заявка с рекламной страницы*\n' +
          `📞 Телефон: ${formatPhone(digits)}\n` +
          `🔗 Ссылка на группу: ${groupLink || 'не указана'}\n` +
          `🧪 Тест-группа: ${wantTest ? 'да' : 'нет'}` +
          (testResult ? ` (${testResult})` : '')
      })
      .catch(() => {});
  }

  io.to('owners').emit('approval:update', {});

  res.json({ ok: true, testResult });
});
// ---------- Реклама ----------

app.get('/api/ads', resolveBotId, (req, res) => {
  const ads = getData().ads || [];
  res.json({ ads });
});

app.post('/api/ads', resolveBotId, (req, res) => {
  const { text, link, active } = req.body || {};

  if (!text) return res.status(400).json({ error: 'Текст обязателен' });

  updateData((d) => {
    d.ads = d.ads || [];

    d.ads.push({
      id: Date.now(),
      text,
      link: link || '',
      active: Boolean(active),
      createdAt: Date.now()
    });
  });

  res.json({ ok: true });
});
// ---------- Логин создателя ----------

app.post('/api/login', (req, res) => {
  const { password } = req.body || {};

  const expected =
    process.env.PANEL_PASSWORD ||
    config.panelPassword ||
    '';

  if (!expected || password !== expected) {
    return res.status(403).json({ error: 'Неверный пароль' });
  }

  const token =
    Math.random().toString(36).slice(2) + Date.now().toString(36);

  updateData((d) => {
    d.appSessions = d.appSessions || {};
    d.appSessions[token] = { createdAt: Date.now() };
  });

  res.json({ token });
});
app.patch('/api/ads/:id', resolveBotId, (req, res) => {
  const id = Number(req.params.id);
  const { active } = req.body || {};

  updateData((d) => {
    const ad = (d.ads || []).find((x) => x.id === id);
    if (ad && typeof active === 'boolean') ad.active = active;
  });

  res.json({ ok: true });
});

app.delete('/api/ads/:id', resolveBotId, (req, res) => {
  const id = Number(req.params.id);

  updateData((d) => {
    d.ads = (d.ads || []).filter((x) => x.id !== id);
  });

  res.json({ ok: true });
});
// ---------- Заявки на добавление ----------

app.get('/api/approvals', resolveBotId, (req, res) => {
  res.json({ approvals: listApprovals() });
});
app.get('/api/approvals/history', resolveBotId, (req, res) => {
  res.json({ history: listHistory() });
});
app.post(
  '/api/approvals/:id/approve',
  resolveBotId,
  async (req, res) => {
    const rec = getApproval(req.params.id);

    if (!rec) {
      return res.status(404).json({ error: 'Заявка не найдена' });
    }

    const sock = getSock(rec.botId);

    if (!sock) {
      return res
        .status(400)
        .json({ error: 'Бот не подключен. Подключи бота в панели.' });
    }

    const trial = Boolean(req.body?.trial);

    try {
      const info = await sock.groupGetInviteInfo(rec.code);

      const until = trial ? Date.now() + 48 * 3600 * 1000 : null;

      approveGroup(rec.botId, info.id, until);
      scheduleGroupExpiry(rec.botId, info.id, until, trial);
      if (trial) {
        addEvent({
          botId: rec.botId,
          groupJid: info.id,
          type: 'group-trial-expire',
          fireAt: until
        });
      }

      try {
        await sock.groupAcceptInvite(rec.code);
      } catch {}

      setApprovalStatus(rec.id, 'approved');
      updateInHistory(rec.id, {
        status: 'approved',
        until,
        trial,
        resolvedBy: 'panel',
        groupName: info.subject
      });
      io.to('owners').emit('approval:update', {});

      res.json({
        ok: true,
        groupJid: info.id,
        trial,
        groupName: info.subject
      });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  }
);

app.post('/api/approvals/:id/reject', resolveBotId, (req, res) => {
  setApprovalStatus(req.params.id, 'rejected');
  io.to('owners').emit('approval:update', {});
    updateInHistory(req.params.id, {
    status: 'rejected',
    resolvedBy: 'panel'
  });
  res.json({ ok: true });
});
// ---------- Доступ для друзей ----------

app.get('/api/access/links', resolveBotId, (req, res) => {
  const data = getData();

  res.json({
    links: data.links.map((link) => linkInfo(link, data))
  });
});

app.post('/api/access/links', resolveBotId, (req, res) => {
  const label = (req.body?.label || 'Друг').trim();

  const friendId = crypto.randomUUID();
  const linkId = crypto.randomUUID();

  const token = createToken(
    {
      role: 'friend',
      friendId,
      linkId
    },
    365
  );

  updateData((data) => {
    data.friends.push({
      id: friendId,
      name: label,
      createdAt: new Date().toISOString(),
      features: {},
      allowedBotIds: Array.isArray(req.body?.allowedBotIds)
        ? req.body.allowedBotIds
        : []
    });

    data.links.push({
      id: linkId,
      friendId,
      token,
      active: true,
      createdAt: new Date().toISOString()
    });
  });

  const data = getData();
  const link = data.links.find((item) => item.id === linkId);

  res.status(201).json({
    link: linkInfo(link, data)
  });
});

app.patch('/api/access/links/:id', resolveBotId, (req, res) => {
  const linkId = req.params.id;

  const before = getData().links.find((item) => item.id === linkId);

  if (!before) {
    return res.status(404).json({ error: 'Ссылка не найдена' });
  }

  updateData((data) => {
    const link = data.links.find((item) => item.id === linkId);

    if (typeof req.body?.active === 'boolean') {
      link.active = req.body.active;
    }

    const friend = data.friends.find((item) => item.id === link.friendId);

    if (friend) {
      if (typeof req.body?.label === 'string') {
        friend.name = req.body.label.trim() || friend.name;
      }

      if (Array.isArray(req.body?.allowedBotIds)) {
        friend.allowedBotIds = req.body.allowedBotIds;
      }
    }
  });

  const data = getData();
  const link = data.links.find((item) => item.id === linkId);

  res.json({
    link: linkInfo(link, data)
  });
});

app.delete('/api/access/links/:id', resolveBotId, (req, res) => {
  const linkId = req.params.id;

  updateData((data) => {
    data.links = data.links.filter((link) => link.id !== linkId);
  });

  res.json({ ok: true });
});

app.patch(
  '/api/access/links/:id/features/:featureId',
  resolveBotId,
  (req, res) => {
    const { id, featureId } = req.params;
    const { enabled } = req.body || {};

    if (!features.has(featureId)) {
      return res.status(404).json({ error: 'Функция не найдена' });
    }

    if (enabled !== null && typeof enabled !== 'boolean') {
      return res
        .status(400)
        .json({ error: 'enabled должен быть boolean или null' });
    }

    const data = getData();

    const link = data.links.find((item) => item.id === id);

    if (!link) {
      return res.status(404).json({ error: 'Ссылка не найдена' });
    }

    updateData((draft) => {
      const targetLink = draft.links.find((item) => item.id === id);
      const friend = draft.friends.find(
        (item) => item.id === targetLink.friendId
      );

      if (!friend) return;

      if (enabled === null) {
        delete friend.features[featureId];
      } else {
        friend.features[featureId] = { enabled };
      }
    });

    res.json({ ok: true });
  }
);

// ---------- Код привязки создателя в WhatsApp ----------

app.post('/api/access/owner-code', resolveBotId, (req, res) => {
  const code = String(Math.floor(100000 + Math.random() * 900000));

  updateData((data) => {
    data.ownerCode = {
      code,
      expires: Date.now() + 5 * 60 * 1000
    };
  });

  res.json({ code });
});

// ---------- Друг ----------

app.get('/api/friend/me', friendRequired, (req, res) => {
  res.json({
    role: 'friend',
    friend: {
      id: req.friend.id,
      name: req.friend.name
    },
    link: {
      id: req.link.id,
      active: req.link.active
    }
  });
});

app.get('/api/friend/bots', friendRequired, (req, res) => {
  const data = getData();

  const bots = data.bots.filter((bot) =>
    canFriendAccessBot(req.friend, bot)
  );

  res.json({
    bots: bots.map((bot) => publicBot(bot.id))
  });
});

app.post('/api/friend/bots', friendRequired, (req, res) => {
  const name = (req.body?.name || 'Мой бот').trim();

  const bot = createBotRecord(name, 'friend', req.friend.id);

  res.status(201).json({
    bot: publicBot(bot.id)
  });
});

app.post(
  '/api/friend/bots/:id/connect',
  friendRequired,
  async (req, res) => {
    const data = getData();

    const bot = data.bots.find((item) => item.id === req.params.id);

    if (!bot || !canFriendAccessBot(req.friend, bot)) {
      return res.status(404).json({ error: 'Бот не найден' });
    }

    try {
      await connectBot(bot.id);
      res.json({ bot: publicBot(bot.id) });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  }
);

app.post(
  '/api/friend/bots/:id/logout',
  friendRequired,
  async (req, res) => {
    const data = getData();

    const bot = data.bots.find((item) => item.id === req.params.id);

    if (!bot || !canFriendAccessBot(req.friend, bot)) {
      return res.status(404).json({ error: 'Бот не найден' });
    }

    await logoutBot(bot.id);

    res.json({ ok: true });
  }
);

app.delete('/api/friend/bots/:id', friendRequired, async (req, res) => {
  const data = getData();

  const bot = data.bots.find((item) => item.id === req.params.id);

  if (!bot || bot.ownerId !== req.friend.id) {
    return res
      .status(403)
      .json({ error: 'Можно удалять только своих ботов' });
  }

  await deleteBot(bot.id);

  res.json({ ok: true });
});

// ---------- Файловый менеджер ----------

app.get('/api/files', resolveBotId, (req, res) => {
  res.json({ files: filesManager.listFeatureFiles() });
});

app.get('/api/files/:name', resolveBotId, (req, res) => {
  const name = filesManager.safeFileName(req.params.name);
  if (!name) return res.status(400).json({ error: 'Недопустимое имя' });

  try {
    res.json({ name, content: filesManager.readFeatureFile(name) });
  } catch {
    res.status(404).json({ error: 'Файл не найден' });
  }
});

app.post('/api/files/:name', resolveBotId, (req, res) => {
  const name = filesManager.safeFileName(req.params.name);

  if (!name) {
    return res
      .status(400)
      .json({ error: 'Недопустимое имя файла. Пример: my_feature.js' });
  }

  try {
    const result = filesManager.writeFeatureFile(
      name,
      req.body?.content
    );
    res.json({ ok: true, ...result });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.get('/api/files/:name/backups', resolveBotId, (req, res) => {
  const name = filesManager.safeFileName(req.params.name);
  if (!name) return res.status(400).json({ error: 'Недопустимое имя' });

  res.json({ backups: filesManager.listBackups(name) });
});

app.post('/api/files/:name/restore', resolveBotId, (req, res) => {
  const name = filesManager.safeFileName(req.params.name);
  if (!name) return res.status(400).json({ error: 'Недопустимое имя' });

  try {
    const result = filesManager.restoreBackup(name, req.body?.backup);
    res.json({ ok: true, ...result });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});
// ---------- Гостевой веб-клиент (для друзей) ---------- GUEST

app.get('/api/app/list', resolveBotId, (req, res) => {
  if (!req.isGuest) {
    // Создатель видит всех гостей
    return res.json({ guests: listGuests().map((g) => ({ id: g.id, name: g.name, botId: g.botId, createdAt: g.createdAt, status: getGuestState(g.id).status })) });
  }

  res.status(403).json({ error: 'нет' });
});

app.post('/api/app/register', (req, res) => {
  const { name } = req.body || {};
  const guest = createGuest(name);

  connectGuest(guest).catch((e) => console.log('[guest] connect err:', e.message));

  res.json({ token: guest.token, id: guest.id, name: guest.name });
});

app.get('/api/app/status', (req, res) => {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  const guest = findGuestByToken(token);

  if (!guest) return res.status(401).json({ error: 'нет' });

  const st = getGuestState(guest.id);

  res.json({
    status: st.status,
    qr: st.qr || null,
    name: guest.name
  });
});

app.post('/api/app/connect', (req, res) => {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  const guest = findGuestByToken(token);

  if (!guest) return res.status(401).json({ error: 'нет' });

  connectGuest(guest).catch(() => {});
  res.json({ ok: true });
});

app.post('/api/app/disconnect', (req, res) => {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  const guest = findGuestByToken(token);

  if (!guest) return res.status(401).json({ error: 'нет' });

  disconnectGuest(guest.id);
  res.json({ ok: true });
});

app.delete('/api/app/guest/:id', (req, res) => {
  // Только создатель
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  if (!getData().appSessions?.[token]) return res.status(401).json({ error: 'нет' });

  disconnectGuest(req.params.id);
  removeGuest(req.params.id);
  res.json({ ok: true });
});
// ---------- Раздача собранной веб-панели ----------
if (fs.existsSync(webDist)) {
  app.use(express.static(webDist));

  app.get('*', (req, res) => {
    if (req.path.startsWith('/api/')) {
      return res.status(404).json({ error: 'Not found' });
    }

    res.sendFile(path.join(webDist, 'index.html'));
  });
} else {
  app.get('/', (req, res) => {
    res.send(
      'Панель не собрана. Выполните: cd web && npm install && npm run build'
    );
  });
}

// ---------- Старт ----------
async function start() {
  await loadFeatures();
  autoConnectBots();
  initScheduler();
  watchFeatures(() => {
    io.to('owners').emit('feature:update', {});
  });

  server.on('error', (error) => {
    if (error.code === 'EADDRINUSE') {
      console.error('');
      console.error(`ОШИБКА: порт ${config.port} уже занят.`);
      console.error('Закройте лишнюю копию сервера или выполните:');
      console.error('  netstat -ano | findstr :4000');
      console.error('  taskkill /PID <номер> /F');
      console.error('');
      process.exit(1);
    }

    throw error;
  });

  server.listen(config.port, () => {
    console.log(`Сервер запущен: http://localhost:${config.port}`);
    console.log(`Публичный адрес панели: ${config.clientUrl}`);
// GUEST — автопереподключение гостей
for (const g of listGuests()) {
  connectGuest(g).catch(() => {});
}
    if (config.ownerPassword === 'admin123') {
      console.log('ВНИМАНИЕ: пароль создателя всё ещё admin123!');
      console.log('Смените его через переменную OWNER_PASSWORD.');
    }
  });
}

start().catch((error) => {
  console.error(error);
  process.exit(1);
});
