import { isGroupAdmin, isOwnerSender } from '../groupUtils.js';
import { getGroupState, setGroupState } from '../groupStore.js';

const TYPES = {
  tiktok: { label: 'TikTok', re: /(tiktok\.com|vm\.tiktok\.com|vt\.tiktok\.com)/i },
  wa: { label: 'группы WhatsApp', re: /chat\.whatsapp\.com/i },
  tg: { label: 'Telegram', re: /(t\.me\/|telegram\.me|telegram\.org)/i },
  insta: { label: 'Instagram', re: /(instagram\.com|instagr\.am)/i }
};

const KEYWORDS = {
  tiktok: ['tiktok', 'тикток'],
  wa: ['whatsapp', 'ватсап', 'вотсап', 'вотс ап'],
  tg: ['telegram', 'телеграм', 'телега'],
  insta: ['instagram', 'инстаграм', 'insta']
};

function parseTypes(text) {
  const t = String(text || '').toLowerCase();

  if (/(все|всё|\ball\b)/.test(t)) return Object.keys(TYPES);

  const found = [];

  for (const [key, words] of Object.entries(KEYWORDS)) {
    if (words.some((w) => t.includes(w))) found.push(key);
  }

  return found;
}

function ensureAL(state) {
  state.antilink = state.antilink || {
    enabled: false,
    types: [],
    maxWarns: 3,
    punish: 'kick',
    warns: {},
    setup: null
  };

  return state.antilink;
}

function mention(jid) {
  return `@${String(jid).split('@')[0].split(':')[0]}`;
}

export default {
  id: 'antilink',
  name: 'Антиссылка',
  description:
    'Защита от ссылок (TikTok, WhatsApp-группы, Telegram, Instagram): удаление, предупреждения, лимит.',
  category: 'Модерация',
  defaultEnabled: true,
  needsBotAdmin: true,

  settingsSchema: [
    { key: 'maxWarns', type: 'number', label: 'Предупреждений по умолчанию', default: 3 },
    {
      key: 'punish',
      type: 'select',
      options: [
        { value: 'kick', label: 'После лимита — удалить из группы' },
        { value: 'none', label: 'Только предупреждения' }
      ],
      label: 'Наказание после лимита',
      default: 'kick'
    }
  ],

  menu: [
    { cmd: 'антиссылка вкл', desc: 'включить защиту от ссылок', admin: true },
    { cmd: 'антиссылка выкл', desc: 'выключить защиту от ссылок', admin: true },
    { cmd: 'антиссылка лимит N', desc: 'сколько предупреждений разрешено', admin: true },
    { cmd: 'антиссылка', desc: 'статус защиты', admin: false }
  ],

  async execute(ctx) {
    const {
      sock,
      bot,
      message,
      command,
      args,
      text,
      chatJid,
      senderJid,
      api,
      isGroup,
      settings
    } = ctx;

    if (!isGroup) return;

    const state = getGroupState(bot.id, chatJid);
    const al = ensureAL(state);

    // ---------- Интерактив: ждём ответ с типами ссылок ----------
    if (
      al.setup &&
      al.setup.by === senderJid &&
      Date.now() < al.setup.until &&
      command !== 'антиссылка'
    ) {
      const t = (text || '').toLowerCase();

      if (/отмен/.test(t)) {
        al.setup = null;
        setGroupState(bot.id, chatJid, { antilink: al });
        return api.reply(message, '❎ Настройка антиссылки отменена.');
      }

      const types = parseTypes(text);

      if (types.length > 0) {
        al.enabled = true;
        al.types = types;
        al.setup = null;
        al.maxWarns = al.maxWarns || Number(settings.maxWarns) || 3;
        al.punish = al.punish || settings.punish || 'kick';

        setGroupState(bot.id, chatJid, { antilink: al });

        return api.reply(
          message,
          `🛡 Режим защиты от ссылок АКТИВИРОВАН.\n` +
            `Запрещены: ${types.map((k) => TYPES[k].label).join(', ')}.\n` +
            `Разрешено предупреждений: ${al.maxWarns}.`
        );
      }
    }

    // ---------- Команды ----------
    if (command === 'антиссылка') {
      const isAdmin =
        isOwnerSender(senderJid) ||
        (await isGroupAdmin(sock, chatJid, senderJid));

      const sub = (args[0] || '').toLowerCase();

      if (sub === 'выкл' || sub === 'стоп') {
        if (!isAdmin) {
          return api.reply(message, 'Эта команда доступна только админам группы.');
        }

        al.enabled = false;
        al.setup = null;
        setGroupState(bot.id, chatJid, { antilink: al });

        return api.reply(message, '✅ Защита от ссылок выключена.');
      }

      if (sub === 'вкл') {
        if (!isAdmin) {
          return api.reply(message, 'Эта команда доступна только админам группы.');
        }

        const inlineTypes = parseTypes(args.slice(1).join(' '));

        if (inlineTypes.length > 0) {
          al.enabled = true;
          al.types = inlineTypes;
          al.setup = null;
          al.maxWarns = al.maxWarns || Number(settings.maxWarns) || 3;
          al.punish = al.punish || settings.punish || 'kick';

          setGroupState(bot.id, chatJid, { antilink: al });

          return api.reply(
            message,
            `🛡 Режим защиты от ссылок АКТИВИРОВАН.\n` +
              `Запрещены: ${inlineTypes.map((k) => TYPES[k].label).join(', ')}.\n` +
              `Разрешено предупреждений: ${al.maxWarns}.`
          );
        }

        al.setup = { by: senderJid, until: Date.now() + 120000 };
        setGroupState(bot.id, chatJid, { antilink: al });

        return api.reply(
          message,
          '🛡 Какие ссылки запрещаем? Перечисли: TikTok, группы WhatsApp, Telegram, Instagram (или «все»).'
        );
      }

      if (sub === 'лимит') {
        if (!isAdmin) {
          return api.reply(message, 'Эта команда доступна только админам группы.');
        }

        const n = Number(args[1]);

        if (!n || n < 1) {
          return api.reply(message, 'Укажи лимит: антиссылка лимит 3');
        }

        al.maxWarns = n;
        setGroupState(bot.id, chatJid, { antilink: al });

        return api.reply(message, `✅ Разрешено предупреждений: ${n}.`);
      }

      return api.reply(
        message,
        al.enabled
          ? `🛡 Антиссылка ВКЛ.\nЗапрещены: ${al.types
              .map((k) => TYPES[k]?.label)
              .join(', ')}.\nЛимит предупреждений: ${al.maxWarns}.`
          : '🛡 Антиссылка выключена. Включи: антиссылка вкл'
      );
    }

    // ---------- Модерация ----------
    if (!al.enabled || al.types.length === 0) return;
    if (message.key?.fromMe) return;
    if (isOwnerSender(senderJid)) return;
    if (await isGroupAdmin(sock, chatJid, senderJid)) return;

    const body = text || '';
    const hit = al.types.find((k) => TYPES[k]?.re.test(body));

    if (!hit) return;

    // Удаляем сообщение с запрещённой ссылкой
    await sock
      .sendMessage(chatJid, { delete: message.key })
      .catch(() => {});

    const warns = (al.warns[senderJid] || 0) + 1;
    al.warns[senderJid] = warns;

    let extra = '';

    if (warns >= al.maxWarns) {
      al.warns[senderJid] = 0;

      if (al.punish === 'kick') {
        await sock
          .groupParticipantsUpdate(chatJid, [senderJid], 'remove')
          .catch(() => {});

        extra = '\n🚫 Участник удалён из группы (исчерпан лимит предупреждений).';
      }
    }

    setGroupState(bot.id, chatJid, { antilink: al });

    await api.reply(
      message,
      `⚠️ ${mention(senderJid)}, запрещённая ссылка (${TYPES[hit].label}). ` +
        `Предупреждение ${warns} из ${al.maxWarns}.${extra}`,
      { mentions: [senderJid] }
    );
  }
};