import {
  isOwnerSender,
  mentionedJids,
  quotedParticipant,
  phoneToJid
} from '../groupUtils.js';
import { removeBan } from '../bansStore.js';

export default {
  id: 'unban',
  name: 'Разбан',
  description: 'Снимает бан с пользователя. Только создатель.',
  category: 'Сервис',
  defaultEnabled: true,

  menu: [
    { cmd: 'разбан @user/ответ/номер', desc: 'разбанить пользователя', creator: true }
  ],

  async execute({ bot, message, command, args, senderJid, api }) {
    if (command !== 'разбан') return;

    if (!isOwnerSender(senderJid)) return;

    const target =
      mentionedJids(message)[0] ||
      quotedParticipant(message) ||
      phoneToJid(args[0]);

    if (!target) {
      return api.reply(
        message,
        'Отметь пользователя через @, ответь на сообщение или укажи номер.'
      );
    }

    removeBan(bot.id, target);
    return api.reply(message, '✅ Пользователь разбанен.');
  }
};