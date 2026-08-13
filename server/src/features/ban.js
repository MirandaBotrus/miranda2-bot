import {
  isOwnerSender,
  mentionedJids,
  quotedParticipant,
  phoneToJid
} from '../groupUtils.js';
import { addBan } from '../bansStore.js';

export default {
  id: 'ban',
  name: 'Бан',
  description:
    'Бот перестаёт отвечать пользователю в группах и ЛС. В ЛС: бан + номер. Только создатель.',
  category: 'Сервис',
  defaultEnabled: true,

  menu: [
    { cmd: 'бан @user/ответ/номер', desc: 'забанить пользователя', creator: true }
  ],

  async execute({ bot, message, command, args, senderJid, api }) {
    if (command !== 'бан') return;

    if (!isOwnerSender(senderJid)) return;

    let target =
      mentionedJids(message)[0] || quotedParticipant(message);

    if (!target && args[0]) {
      target = phoneToJid(args[0]);
    }

    if (!target) {
      return api.reply(
        message,
        'Отметь пользователя через @, ответь на сообщение или укажи номер.'
      );
    }

    addBan(bot.id, target);

    return api.reply(
      message,
      '🚫 Пользователь забанен. Бот больше не будет ему отвечать.'
    );
  }
};