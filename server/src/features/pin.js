import { addEvent, on } from '../scheduler.js';
import { getSock } from '../whatsapp.js';
import { isGroupAdmin, parseDurationMs } from '../groupUtils.js';

on('unpin', async (event) => {
  const sock = getSock(event.botId);
  if (!sock) return;

  try {
    await sock.sendMessage(event.groupJid, {
      pin: { key: event.payload.key, type: 2 }
    });
  } catch {}
});

function quotedKey(message, chatJid, botJid) {
  const ctxInfo =
    message?.message?.extendedTextMessage?.contextInfo;

  if (!ctxInfo?.stanzaId) return null;

  return {
    id: ctxInfo.stanzaId,
    remoteJid: chatJid,
    fromMe: ctxInfo.participant === botJid
  };
}

export default {
  id: 'pin',
  name: 'Закрепить сообщение',
  description:
    'Закрепление текста или отвеченного сообщения, можно на время. Только админы.',
  category: 'Группы',
  defaultEnabled: true,
    needsBotAdmin: true,

  menu: [
    { cmd: 'закрепи [на X] текст', desc: 'закрепить сообщение (можно на время)', admin: true },
    { cmd: 'закрепи (ответ)', desc: 'закрепить отвеченное сообщение', admin: true },
    { cmd: 'открепи (ответ)', desc: 'открепить сообщение', admin: true }
  ],

  async execute(ctx) {
    const {
      sock,
      bot,
      message,
      command,
      args,
      chatJid,
      senderJid,
      api,
      isGroup
    } = ctx;

    if (!isGroup) return;
    if (!['закрепи', 'открепи'].includes(command)) return;

    if (!(await isGroupAdmin(sock, chatJid, senderJid))) {
      return api.reply(message, 'Это команда только для админов группы.');
    }

    const duration = parseDurationMs(args);
    const durationSec = duration ? Math.round(duration / 1000) : null;

    if (command === 'открепи') {
      const key = quotedKey(message, chatJid, sock.user?.id);

      if (!key) {
        return api.reply(message, 'Ответь на сообщение, которое нужно открепить.');
      }

      try {
        await sock.sendMessage(chatJid, { pin: { key, type: 2 } });
        return api.reply(message, '✅ Сообщение откреплено.');
      } catch (error) {
        return api.reply(message, `Не удалось открепить: ${error.message}`);
      }
    }

    // закрепи
    const text = args.join(' ').trim();

    try {
      let key;

      if (text) {
        const sent = await sock.sendMessage(chatJid, { text });
        key = sent.key;
      } else {
        key = quotedKey(message, chatJid, sock.user?.id);
        if (!key) {
          return api.reply(
            message,
            'Напиши текст после «закрепи» или ответь на сообщение.'
          );
        }
      }

      await sock.sendMessage(chatJid, {
        pin: { key, type: 1, time: durationSec || 604800 }
      });

      if (duration) {
        addEvent({
          botId: bot.id,
          groupJid: chatJid,
          type: 'unpin',
          fireAt: Date.now() + duration,
          payload: { key }
        });
      }

      return api.reply(message, '📌 Сообщение закреплено.');
    } catch (error) {
      return api.reply(message, `Не удалось закрепить: ${error.message}`);
    }
  }
};