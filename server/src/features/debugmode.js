import { isOwnerSender, parseDurationMs } from '../groupUtils.js';
import { updateData } from '../storage.js';

export default {
  id: 'debugmode',
  name: 'Отладка',
  description:
    'Режим отладки: бот игнорирует всех, кроме создателя (на время или до выключения).',
  category: 'Сервис',
  defaultEnabled: true,

  menu: [
    { cmd: 'отладка на X', desc: 'включить отладку на время', creator: true },
    { cmd: 'отладка выкл', desc: 'выключить отладку', creator: true }
  ],

  async execute(ctx) {
    const { bot, message, command, args, text, senderJid, api } = ctx;

    if (command !== 'отладка') return;
    if (!isOwnerSender(senderJid)) return;

    if (args[0] === 'выкл' || args[0] === 'стоп') {
      updateData((data) => {
        data.debugMode = data.debugMode || {};
        delete data.debugMode[bot.id];
      });

      return api.reply(
        message,
        '✅ Отладка выключена. Бот снова слушает всех.'
      );
    }

    const duration = parseDurationMs(text);
    const until = duration ? Date.now() + duration : null;

    updateData((data) => {
      data.debugMode = data.debugMode || {};
      data.debugMode[bot.id] = { until, startedAt: Date.now() };
    });

    await api.reply(
      message,
      until
        ? `🛠 Отладка включена на ${Math.round(duration / 60000)} мин. Бот слушает только тебя.`
        : '🛠 Отладка включена без таймера. Выключи: отладка выкл.'
    );
  }
};