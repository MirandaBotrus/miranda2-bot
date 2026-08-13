import { mentionedJids, quotedParticipant } from '../groupUtils.js';
import {
  isRatingEnabled,
  addPoints,
  getRatingSettings
} from '../ratingStore.js';

function mentionToken(jid) {
  return `@${jid.split('@')[0].split(':')[0]}`;
}

export default {
  id: 'complaint',
  name: 'Жалоба',
  description:
    'Жалоба на участника с цитатой и оповещением админов. Снимает баллы рейтинга. Для всех.',
  category: 'Группы',
  defaultEnabled: true,

  menu: [
    { cmd: 'жалоба (@user / ответ)', desc: 'пожаловаться на участника', admin: false }
  ],

  async execute(ctx) {
    const { sock, bot, message, command, chatJid, senderJid, api, isGroup } = ctx;

    if (!isGroup || command !== 'жалоба') return;

    const target =
      mentionedJids(message)[0] || quotedParticipant(message);

    if (!target) {
      return api.reply(
        message,
        'Отметь пользователя через @ или ответь на его сообщение.'
      );
    }

    const meta = await sock.groupMetadata(chatJid);
    const admins = meta.participants
      .filter((p) => p.admin)
      .map((p) => p.id);

    const quoted =
      message?.message?.extendedTextMessage?.contextInfo?.quotedMessage;

    const quotedText =
      quoted?.conversation ||
      quoted?.extendedTextMessage?.text ||
      quoted?.imageMessage?.caption ||
      '';

    const lines = [
      '🚨 *ЖАЛОБА*',
      `${mentionToken(senderJid)} пожаловался на ${mentionToken(target)}.`
    ];

    if (quotedText) {
      lines.push(`💬 Цитата: "${String(quotedText).slice(0, 300)}"`);
    }

    if (isRatingEnabled(bot.id, chatJid)) {
      const settings = getRatingSettings(bot);
      const total = addPoints(
        bot.id,
        chatJid,
        target,
        -settings.complaintPenalty
      );
      lines.push(`⭐ Баллы: -${settings.complaintPenalty} (всего ${total}).`);
    }

    lines.push(`🛡️ Админы: ${admins.map(mentionToken).join(' ')}`);

    await api.reply(message, lines.join('\n'), {
      mentions: [senderJid, target, ...admins]
    });
  }
};