import { isGroupAdmin, mentionedJids } from '../groupUtils.js';
import {
  parseLot,
  mutateLottery,
  ensurePlayer,
  awardKopilka,
  resetPeriod
} from '../lotStore.js';

function targetFrom(args, message) {
  const mention = mentionedJids(message)[0];
  if (mention) return mention;

  const at = args.find((a) => a.startsWith('@'));
  if (at) return `${at.slice(1).replace(/\D/g, '')}@s.whatsapp.net`;

  return null;
}

function numFrom(args) {
  const n = args.map(Number).find((x) => !Number.isNaN(x));
  return n === undefined ? null : n;
}

export default {
  id: 'lotmanage',
  name: 'Лотерея: управление',
  description:
    'Управление копилкой, балансами и бонусами. Только админы.',
  category: 'Лотерея',
  defaultEnabled: true,

  menu: [
    { cmd: 'выдатькопилку [@user]', desc: 'выдать банк лидеру/игроку', admin: true },
    { cmd: 'обнулитькопилку', desc: 'сброс периода (балансы сохраняются)', admin: true },
    { cmd: 'начислить @user N', desc: 'начислить рубли', admin: true },
    { cmd: 'списать @user N', desc: 'списать рубли', admin: true }
  ],

  async execute(ctx) {
    const { sock, bot, message, text, prefix, chatJid, senderJid, api, isGroup } = ctx;

    if (!isGroup) return;

    const parsed = parseLot(text, prefix);
    if (!parsed) return;

    const cmds = [
      'выдатькопилку', 'установитькопилку', 'копилкаустановить',
      'обнулитькопилку', 'копилкаобнулить', 'копилкавкл', 'копилкавыкл',
      'копилкатекст', 'копилкаэмодзи', 'копилкапорог', 'копилкапорогот',
      'назначитькопилка', 'начислить', 'списать', 'установитьбаланс',
      'начислитьбонус', 'списатьбонус', 'обнулитьбонус', 'обнулитьбонусы'
    ];

    if (!cmds.includes(parsed.cmd)) return;

    if (!(await isGroupAdmin(sock, chatJid, senderJid))) {
      return api.reply(message, 'Это команда только для админов группы.');
    }

    const { cmd, args, raw } = parsed;

    if (cmd === 'выдатькопилку') {
      const r = awardKopilka(bot.id, chatJid, targetFrom(args, message));
      return api.reply(
        message,
        r.ok
          ? `🐷 Копилка (${r.sum}) выдана игроку.`
          : `❌ ${r.error}`
      );
    }

    if (cmd === 'обнулитькопилку' || cmd === 'копилкаобнулить') {
      resetPeriod(bot.id, chatJid);
      return api.reply(message, '✅ Период обнулён. Балансы сохранены.');
    }

    const result = mutateLottery(bot.id, chatJid, (state) => {
      const target = targetFrom(args, message);
      const num = numFrom(args);
      const k = state.kopilka;

      switch (cmd) {
        case 'установитькопилку':
        case 'копилкаустановить':
          k.sum = num || 0;
          return `✅ Копилка установлена: ${k.sum}`;

        case 'копилкавкл':
          k.enabled = true;
          return '✅ Копилка включена.';

        case 'копилкавыкл':
          k.enabled = false;
          return '✅ Копилка выключена.';

        case 'копилкатекст':
          k.text = raw.replace(/#?копилкатекст/i, '').trim();
          return `✅ Текст таблицы: ${k.text}`;

        case 'копилкаэмодзи':
          k.emoji = args[0] || '🎇';
          return `✅ Эмодзи тикетов: ${k.emoji}`;

        case 'копилкапорог':
          k.threshold = num || 0;
          return `✅ Порог уникальных тикетов: ${k.threshold}`;

        case 'копилкапорогот':
          k.thresholdBonus = num || 0;
          return `✅ Порог бонусных тикетов: ${k.thresholdBonus}`;

        case 'начислить':
        case 'назначитькопилка':
          if (!target || num === null) return '❌ Укажи игрока и сумму.';
          ensurePlayer(state, target).balance += num;
          return `✅ Начислено ${num}.`;

        case 'списать':
          if (!target || num === null) return '❌ Укажи игрока и сумму.';
          ensurePlayer(state, target).balance -= num;
          return `✅ Списано ${num}.`;

        case 'установитьбаланс':
          if (!target || num === null) return '❌ Укажи игрока и сумму.';
          ensurePlayer(state, target).balance = num;
          return `✅ Баланс установлен: ${num}.`;

        case 'начислитьбонус':
          if (!target || num === null) return '❌ Укажи игрока и число.';
          ensurePlayer(state, target).tickets += num;
          return `✅ Добавлено ${num} тикетов.`;

        case 'списатьбонус':
          if (!target || num === null) return '❌ Укажи игрока и число.';
          ensurePlayer(state, target).tickets -= num;
          return `✅ Убрано ${num} тикетов.`;

        case 'обнулитьбонус':
          if (!target) return '❌ Укажи игрока.';
          if (state.players?.[target]) {
            state.players[target].tickets = 0;
            state.players[target].lots = 0;
          }
          return '✅ Тикеты/лоты игрока сброшены.';

        case 'обнулитьбонусы':
          for (const p of Object.values(state.players || {})) {
            p.tickets = 0;
            p.lots = 0;
          }
          return '✅ Тикеты/лоты всех игроков сброшены.';

        default:
          return null;
      }
    });

    if (result) await api.reply(message, result);
  }
};