import { isOwnerSender, mentionedJids } from '../groupUtils.js';
import { changePoints } from '../pointsStore.js';

function resolveTarget(message, args) {
  const mention = mentionedJids(message)[0];

  const replyJid =
    message.message?.extendedTextMessage?.contextInfo?.participant;

  const digitsArg = args.find((a) => /^@?\d{7,15}$/.test(a));

  return (
    mention ||
    replyJid ||
    (digitsArg ? `${digitsArg.replace('@', '')}@s.whatsapp.net` : null)
  );
}

export default {
  id: 'pointsmanage',
  name: 'Баллы: добавить/списать',
  description:
    'Создатель: управлять баллами участника (ответом на сообщение, @ или номером).',
  category: 'Рейтинг',
  defaultEnabled: true,

  menu: [
    {
      cmd: 'баллы добавить @user N',
      desc: 'начислить баллы участнику',
      creator: true
    },
    {
      cmd: 'баллы списать @user N',
      desc: 'списать баллы участника',
      creator: true
    }
  ],

  async execute(ctx) {
    const {
      bot,
      message,
      command,
      args,
      chatJid,
      senderJid,
      api,
      isGroup
    } = ctx;

    if (!isGroup || command !== 'баллы') return;

    const action = args[0];
    if (action !== 'добавить' && action !== 'списать') return;

    if (!isOwnerSender(senderJid)) {
      return api.reply(message, 'Это команда только для создателя бота.');
    }

    const target = resolveTarget(message, args);

    if (!target) {
      return api.reply(
        message,
        'Укажи участника: ответом на сообщение, @упоминанием или номером.'
      );
    }

    const digitsTarget = target.split('@')[0].split(':')[0];

    const amount = Number(
      args.find(
        (a) => /^\d+$/.test(a) && a !== digitsTarget && a.replace('@', '') !== digitsTarget
      )
    );

    if (!amount || amount <= 0) {
      return api.reply(message, 'Укажи сумму: например, баллы добавить 500.');
    }

    const delta = action === 'добавить' ? amount : -amount;

    const r = changePoints(bot.id, chatJid, target, delta);

    if (!r.ok) return api.reply(message, r.error);

    await api.reply(
      message,
      `💳 Готово: ${delta > 0 ? '+' : ''}${delta} баллов. Новый баланс: ${r.points}.`
    );
  }
};