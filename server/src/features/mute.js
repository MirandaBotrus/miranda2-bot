import {
  isGroupAdmin,
  mentionedJids,
  quotedParticipant,
  parseDurationMs
} from '../groupUtils.js';
import { getGroupState, setGroupState } from '../groupStore.js';

export default {
  id: 'mute',
  name: 'Мьют',
  description:
    'Пока мьют активен, сообщения пользователя удаляются (если бот админ). Только админы.',
  category: 'Группы',
  defaultEnabled: true,
    needsBotAdmin: true,
	  passive: true,

  menu: [
    { cmd: 'мьют @user/ответ X минут', desc: 'замьютить на время', admin: true },
    { cmd: 'размют @user/ответ', desc: 'снять мьют', admin: true }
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

    const state = getGroupState(bot.id, chatJid);
    const mutes = state.mutes || {};

    // Удаляем сообщения замьюченного пользователя (любые)
    const until = mutes[senderJid]?.until || 0;

    if (until > Date.now()) {
      try {
        await sock.sendMessage(chatJid, { delete: message.key });
      } catch {}
      return;
    }

    if (!['мьют', 'размют'].includes(command)) return;

    if (!(await isGroupAdmin(sock, chatJid, senderJid))) {
      return api.reply(message, 'Это команда только для админов группы.');
    }

    const target =
      mentionedJids(message)[0] || quotedParticipant(message);

    if (!target) {
      return api.reply(
        message,
        'Отметь пользователя через @ или ответь на его сообщение.'
      );
    }

    if (command === 'размют') {
      delete mutes[target];
      setGroupState(bot.id, chatJid, { mutes });
      return api.reply(message, '✅ Мьют снят.');
    }

    const duration = parseDurationMs(args);

    if (!duration) {
      return api.reply(message, 'Укажи время: мьют @user 10 минут');
    }

    mutes[target] = { until: Date.now() + duration };
    setGroupState(bot.id, chatJid, { mutes });

    return api.reply(message, `🔇 Мьют выдан на ${args.join(' ')}.`);
  }
};