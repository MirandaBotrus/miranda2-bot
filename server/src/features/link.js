import { addEvent, on } from '../scheduler.js';
import { getSock } from '../whatsapp.js';
import {
  isGroupAdmin,
  mentionedJids,
  phoneToJid,
  parseDurationMs
} from '../groupUtils.js';

on('revoke-link', async (event) => {
  const sock = getSock(event.botId);
  if (!sock) return;

  try {
    await sock.groupRevokeInvite(event.groupJid);
    await sock.sendMessage(event.groupJid, {
      text: '⚠️ Предыдущая ссылка на группу больше не действительна.'
    });
  } catch {}
});

export default {
  id: 'link',
  name: 'Ссылка на группу',
  description:
    'Выдать ссылку в группу, лично в ЛС или с автоотзывом через время. Только админы.',
  category: 'Группы',
  defaultEnabled: true,
    needsBotAdmin: true,

  menu: [
    { cmd: 'ссылка', desc: 'ссылка на группу', admin: true },
    { cmd: 'ссылка лично @user/номер', desc: 'отправить ссылку в ЛС', admin: true },
    { cmd: 'ссылка на X', desc: 'ссылка с автоотзывом через время', admin: true }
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

    const isLinkCmd =
      command === 'ссылка' ||
      (command === 'дай' && args.some((a) => /ссылк/.test(a)));

    if (!isGroup || !isLinkCmd) return;

    if (!(await isGroupAdmin(sock, chatJid, senderJid))) {
      return api.reply(message, 'Это команда только для админов группы.');
    }

    const code = await sock.groupInviteCode(chatJid);
    const link = `https://chat.whatsapp.com/${code}`;

    // лично
    if (args[0] === 'лично') {
      const target =
        mentionedJids(message)[0] || phoneToJid(args[1]);

      if (!target) {
        return api.reply(
          message,
          'Отметь участника через @ или укажи номер: ссылка лично 7999...'
        );
      }

      try {
        await sock.sendMessage(target, {
          text: `Ссылка на группу: ${link}`
        });
        return api.reply(message, '✅ Ссылка отправлена лично.');
      } catch (error) {
        return api.reply(message, `Не удалось отправить: ${error.message}`);
      }
    }

    // с автоотзывом
    const duration = parseDurationMs(args);

    if (args[0] === 'на' && duration) {
      await sock.sendMessage(chatJid, { text: link });

      addEvent({
        botId: bot.id,
        groupJid: chatJid,
        type: 'revoke-link',
        fireAt: Date.now() + duration
      });

      return api.reply(
        message,
        `⏰ Ссылка выдана и будет отозвана ${args.slice(1).join(' ')}.`
      );
    }

    await sock.sendMessage(chatJid, { text: link });
  }
};