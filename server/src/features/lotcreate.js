import { isGroupAdmin, parseDurationMs } from '../groupUtils.js';
import { parseLot, createLot } from '../lotStore.js';

export default {
  id: 'lotcreate',
  name: 'Лотерея: создать лот',
  description:
    '#создать [N] [на X часов] с полями. Только админы.',
  category: 'Лотерея',
  defaultEnabled: true,

  menu: [
    {
      cmd: 'создать [N] [на X] ...',
      desc: 'создать лот (номер, таймер, места, цена, копилка)',
      admin: true
    }
  ],

  async execute(ctx) {
    const {
      sock,
      bot,
      message,
      text,
      prefix,
      chatJid,
      senderJid,
      api,
      isGroup
    } = ctx;

    if (!isGroup) return;

    const parsed = parseLot(text, prefix);
    if (!parsed || parsed.cmd !== 'создать') return;

    if (!(await isGroupAdmin(sock, chatJid, senderJid))) {
      return api.reply(message, 'Это команда только для админов группы.');
    }

    const numMatch = /создать\s+(\d+)/i.exec(text);
    const duration = parseDurationMs(text);

    const cleanText = text.replace(
      /на\s+\d+\s*(?:минут|мин|час|часа|часов|ч)\w*/i,
      ''
    );

    const title =
      (/создать\s*(?:\d+\s+)?(.+?)(?=\s*смайлики:|\s*номерки:|\s*места:|$)/is.exec(
        cleanText
      ) || [])[1] || 'Лот';

    const emojis =
      (/смайлики:\s*(.+?)(?=\s*номерки:|\s*половинка:|\s*места:|\s*цена:|\s*копилка:|$)/is.exec(
        cleanText
      ) || [])[1] || '🪙';

    const slots = Number((/номерки:\s*(\d+)/i.exec(cleanText) || [])[1]) || 10;
    const half = /половинка:\s*да/i.test(cleanText);

    const placesRaw =
      (/места:\s*(.+?)(?=\s*цена:|\s*копилка:|$)/is.exec(cleanText) || [])[1] ||
      '';

    const price = Number((/цена:\s*(\d+)/i.exec(cleanText) || [])[1]) || null;
    const kopilkaAdd =
      Number((/копилка:\s*(\d+)/i.exec(cleanText) || [])[1]) || null;

    const lot = createLot(bot.id, chatJid, {
      num: numMatch ? numMatch[1] : undefined,
      durationMs: duration || null,
      title: title.trim(),
      emojis: emojis.trim(),
      slots,
      half,
      places: placesRaw.split(',').map((s) => s.trim()).filter(Boolean),
      price,
      kopilkaAdd
    });

    await api.reply(
      message,
      `🎰 Лот ${lot.num} «${lot.title}» создан.\n` +
        `${lot.emojis} Номерков: ${lot.slots} (половинка: ${lot.half ? 'да' : 'нет'})\n` +
        `🏆 Места: ${lot.places.map((p) => p.label).join(', ') || '—'}\n` +
        `💵 Цена номерка: ${lot.price ?? '—'}\n` +
        `🐷 В копилку: ${lot.kopilkaAdd ?? '—'}\n` +
        (lot.closesAt
          ? `⏰ Автозакрытие: ${new Date(lot.closesAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}\n`
          : '') +
        `\nЗанять: «лот ${lot.num} 1,2,3».`
    );
  }
};