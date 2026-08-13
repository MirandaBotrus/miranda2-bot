import { isGroupAdmin } from '../groupUtils.js';

function norm(jid) {
  return String(jid || '').split('@')[0].split(':')[0];
}

export default {
  id: 'clean',
  name: 'Почисти',
  description:
    'Удаляет процитированное сообщение (ответом) или своё («почисти моё»).',
  category: 'Модерация',
  defaultEnabled: true,

  menu: [
    { cmd: 'почисти', desc: 'удалить процитированное сообщение (ответом)', admin: true },
    { cmd: 'почисти моё', desc: 'удалить своё сообщение', admin: false }
  ],

  async execute(ctx) {
    const {
      sock,
      message,
      command,
      args,
      chatJid,
      senderJid,
      api,
      isGroup
    } = ctx;

    if (command !== 'почисти') return;

    const ctxInfo =
      message.message?.extendedTextMessage?.contextInfo;

    const botNorm = norm(sock.user?.id);
    const quotedId = ctxInfo?.stanzaId;
    const quotedAuthor = ctxInfo?.participant;

    let target = null;
    let isBotMsg = false;
    let isOwn = false;

    // «почисти моё» — удаляем сообщение с командой (своё)
    if (args[0] === 'моё') {
      target = message.key;
      isOwn = true;
    } else if (quotedId) {
      // иначе — удаляем процитированное
      isBotMsg = norm(quotedAuthor) === botNorm;
      isOwn = norm(quotedAuthor) === norm(senderJid);

      target = {
        remoteJid: chatJid,
        fromMe: isBotMsg,
        id: quotedId,
        ...(isBotMsg ? {} : { participant: quotedAuthor })
      };
    }

    if (!target) {
      return api.reply(
        message,
        'Ответь на сообщение, которое нужно удалить, или напиши: почисти моё'
      );
    }

    // Чужое сообщение в группе — только для админов
    if (!isBotMsg && !isOwn && isGroup) {
      if (!(await isGroupAdmin(sock, chatJid, senderJid))) {
        return api.reply(
          message,
          'Удалять чужие сообщения могут только админы группы.'
        );
      }
    }

    try {
      await sock.sendMessage(chatJid, { delete: target });

      // убираем и саму команду, чтобы не оставалось следа
      await sock
        .sendMessage(chatJid, { delete: message.key })
        .catch(() => {});
    } catch (error) {
      await api.reply(message, `❌ Не удалось удалить: ${error.message}`);
    }
  }
};