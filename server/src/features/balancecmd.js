import { isOwnerSender, mentionedJids } from '../groupUtils.js';
import { getPointsInfo } from '../pointsStore.js';

export default {
  id: 'balancecmd',
  name: 'Баланс баллов',
  description:
    'Показывает баллы и число сгенерированных картинок. Создатель может запросить чужой баланс.',
  category: 'Рейтинг',
  defaultEnabled: true,

  menu: [
    {
      cmd: 'баланс',
      desc: 'твои баллы и число картинок',
      admin: false
    }
  ],

  async execute(ctx) {
    const { bot, message, command, args, chatJid, senderJid, api, isGroup } =
      ctx;

    if (!isGroup || command !== 'баланс') return;

    let target = senderJid;

    if (isOwnerSender(senderJid)) {
      const mention = mentionedJids(message)[0];

      const replyJid =
        message.message?.extendedTextMessage?.contextInfo?.participant;

      const digitsArg = args.find((a) => /^@?\d{7,15}$/.test(a));

      target =
        mention ||
        replyJid ||
        (digitsArg
          ? `${digitsArg.replace('@', '')}@s.whatsapp.net`
          : senderJid);
    }

    const info = getPointsInfo(bot.id, chatJid, target);

    if (info.points === null) {
      return api.reply(
        message,
        'У этого участника пока нет баллов — рейтинг начинается с 1000 при первой активности.'
      );
    }

    await api.reply(
      message,
      `💳 Баллы: *${info.points}*\n🎨 Сгенерировано картинок: *${info.images}*`
    );
  }
};