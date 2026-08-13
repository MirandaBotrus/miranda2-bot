import { isOwnerSender } from '../groupUtils.js';
import { approveGroup } from '../approvalsStore.js';
import { scheduleGroupExpiry } from '../groupExpiry.js';
import { features } from './loader.js';
import { getFeatureSettings } from '../whatsapp.js';

function parseCode(link) {
  const m = String(link || '').match(
    /chat\.whatsapp\.com\/([A-Za-z0-9]+)/
  );
  return m?.[1] || null;
}

function fmtDate(ts) {
  return new Date(ts).toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
}

export default {
  id: 'join',
  name: 'Вступи',
  description:
    'Создатель: одобрить группу. вступи <ссылка> 48 — пробный, вступи <ссылка> ДД.ММ.ГГГГ — до даты.',
  category: 'Сервис',
  defaultEnabled: true,

  menu: [
    {
      cmd: 'вступи <ссылка> [48 | дата]',
      desc: 'одобрить группу (пробный/срок/полный)',
      creator: true
    }
  ],

  async execute({ sock, bot, message, command, args, senderJid, api }) {
    if (command !== 'вступи') return;
    if (!isOwnerSender(senderJid)) return;

    const linkArg =
      args.find((a) => a.includes('chat.whatsapp.com/')) || args[0];

    const code = parseCode(linkArg);

    if (!code) {
      return api.reply(
        message,
        'Пришли: вступи https://chat.whatsapp.com/... [48 | ДД.ММ.ГГГГ]'
      );
    }

    const rest = args.filter((a) => a !== linkArg);

    let until = null;
    let trial = false;

    if (rest.includes('48')) {
      trial = true;
      until = Date.now() + 48 * 3600 * 1000;
    } else {
      const dateArg = rest.find((a) => /\d{2}\.\d{2}\.\d{4}/.test(a));

      if (dateArg) {
        const [d, m, y] = dateArg.split('.').map(Number);
        until = new Date(y, m - 1, d, 23, 59).getTime();
      }
    }

    try {
      const info = await sock.groupGetInviteInfo(code);

      approveGroup(bot.id, info.id, until, trial);
      scheduleGroupExpiry(bot.id, info.id, until, trial);

      try {
        await sock.groupAcceptInvite(code);
      } catch {}

            // Приветственное сообщение
      const design = getFeatureSettings(
        features.get('welcomemessage'),
        bot
      );

      let welcomeText = String(design.text || 'Добро пожаловать!')
        .replaceAll('{group}', info.subject)
        .replaceAll('{prefix}', settings.prefix);

      if (trial) {
        welcomeText += `\n\n⏳ Активирован пробный период (48 часов).`;
      } else if (until) {
        welcomeText += `\n\n📅 Срок пребывания бота до: ${fmtDate(until)}.`;
      } else {
        welcomeText += `\n\n♾ Включён полный доступ.`;
      }

      await sock.sendMessage(info.id, { text: welcomeText }).catch(() => {});

      await api.reply(
        message,
        `✅ Группа «${info.subject}» одобрена` +
          (trial
            ? ' (пробный 48 часов).'
            : until
            ? ` (до ${fmtDate(until)}).`
            : ' (полный доступ).')
      );
    } catch (error) {
      await api.reply(message, `Не удалось: ${error.message}`);
    }
  }
};