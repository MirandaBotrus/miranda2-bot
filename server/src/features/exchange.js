import {
  isRatingEnabled,
  getPoints,
  addPoints
} from '../ratingStore.js';
import { isGroupAdmin } from '../groupUtils.js';
import { approveGroup } from '../approvalsStore.js';
import { scheduleGroupExpiry } from '../groupExpiry.js';

const EXCHANGE_COST = 50000;
const MONTH_MS = 30 * 24 * 3600 * 1000;

export default {
  id: 'exchange',
  name: 'Обмен баллов на месяц бота',
  description:
    '50000 баллов = 30 дней работы бота в группе. Только админы.',
  category: 'Рейтинг',
  defaultEnabled: true,

  menu: [
    {
      cmd: 'обмен 50000',
      desc: 'оплатить 30 дней работы бота в группе',
      admin: true
    }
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
    if (command !== 'обмен') return;

    if (!(await isGroupAdmin(sock, chatJid, senderJid))) {
      return api.reply(message, 'Это команда только для админов группы.');
    }

    if (!isRatingEnabled(bot.id, chatJid)) {
      return api.reply(
        message,
        '⭐ Рейтинг в этой группе выключен. Включите командой: рейтинг вкл.'
      );
    }

    const want = Number(args[0]);

    if (want !== EXCHANGE_COST) {
      return api.reply(
        message,
        `💱 Доступен только обмен ${EXCHANGE_COST} баллов на 30 дней работы бота.\nПример: обмен ${EXCHANGE_COST}`
      );
    }

    // Суммируем баллы всех игроков группы (общий банк)
    const state = require('../groupStore.js').getGroupState(
      bot.id,
      chatJid
    );
    const rating = state?.rating;

    if (!rating?.enabled) {
      return api.reply(message, 'Рейтинг не активен.');
    }

    const totalPool = Object.values(rating.users || {}).reduce(
      (sum, u) => sum + (u.points || 0),
      0
    );

    if (totalPool < EXCHANGE_COST) {
      return api.reply(
        message,
        `💱 В общем банке группы только ${totalPool} баллов. Нужно ${EXCHANGE_COST}.`
      );
    }

    // Списываем пропорционально у всех игроков
    let remaining = EXCHANGE_COST;
    const users = Object.entries(rating.users || {}).sort(
      (a, b) => (b[1].points || 0) - (a[1].points || 0)
    );

    for (const [jid] of users) {
      if (remaining <= 0) break;

      const take = Math.min(
        getPoints(bot.id, chatJid, jid) || 0,
        remaining
      );

      if (take > 0) {
        addPoints(bot.id, chatJid, jid, -take);
        remaining -= take;
      }
    }

    const until = Date.now() + MONTH_MS;

    approveGroup(bot.id, chatJid, until, false);
    scheduleGroupExpiry(bot.id, chatJid, until, false);

    const date = new Date(until).toLocaleDateString('ru-RU');

    await api.reply(
      message,
      `✅ Обмен совершён!\n` +
        `Списано: ${EXCHANGE_COST} баллов из общего банка группы.\n` +
        `📅 Бот работает в этой группе до: *${date}* (30 дней).\n\n` +
        `Предупреждения придут за 3 дня, 1 день, 12 и 2 часа до окончания.`
    );
  }
};