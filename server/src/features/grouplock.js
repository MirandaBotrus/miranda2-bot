import { addEvent, nextDailyAt, on } from '../scheduler.js';
import { getSock } from '../whatsapp.js';
import {
  isGroupAdmin,
  parseDurationMs,
  parseDailyTime
} from '../groupUtils.js';

on('group-close', async (event) => {
  const sock = getSock(event.botId);
  if (!sock) return;
  await sock.groupSettingUpdate(event.groupJid, 'announcement');
  await sock.sendMessage(event.groupJid, {
    text: '🔒 Группа закрыта: писать могут только админы.'
  });
});

on('group-open', async (event) => {
  const sock = getSock(event.botId);
  if (!sock) return;
  await sock.groupSettingUpdate(event.groupJid, 'not_announcement');
  await sock.sendMessage(event.groupJid, {
    text: '🔓 Группа открыта: писать могут все.'
  });
});

export default {
  id: 'grouplock',
  name: 'Открыть / закрыть группу',
  description:
    'Закрытие/открытие чата, таймеры и ежедневное расписание. Только админы.',
  category: 'Группы',
  defaultEnabled: true,
    needsBotAdmin: true,

  menu: [
    { cmd: 'закрыть [через X | на X | ежедневно в HH:MM]', desc: 'закрыть группу', admin: true },
    { cmd: 'открыть [через X | ежедневно в HH:MM]', desc: 'открыть группу', admin: true }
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
    if (!['закрыть', 'открыть'].includes(command)) return;

    if (!(await isGroupAdmin(sock, chatJid, senderJid))) {
      return api.reply(message, 'Это команда только для админов группы.');
    }

    const close = command === 'закрыть';
    const type = close ? 'group-close' : 'group-open';

    const daily = parseDailyTime(args);

    if (daily) {
      addEvent({
        botId: bot.id,
        groupJid: chatJid,
        type,
        daily,
        fireAt: nextDailyAt(daily)
      });
      return api.reply(
        message,
        `⏰ Готово: ${close ? 'закрытие' : 'открытие'} ежедневно в ${daily}.`
      );
    }

    const duration = parseDurationMs(args);

    if (args.includes('через') && duration) {
      addEvent({
        botId: bot.id,
        groupJid: chatJid,
        type,
        fireAt: Date.now() + duration
      });
      return api.reply(
        message,
        `⏰ Запланировано: ${close ? 'закрыть' : 'открыть'} группу ${args.join(' ')}.`
      );
    }

    if (close && args.includes('на') && duration) {
      await sock.groupSettingUpdate(chatJid, 'announcement');
      addEvent({
        botId: bot.id,
        groupJid: chatJid,
        type: 'group-open',
        fireAt: Date.now() + duration
      });
      return api.reply(message, `🔒 Группа закрыта ${args.join(' ')}.`);
    }

    await sock.groupSettingUpdate(
      chatJid,
      close ? 'announcement' : 'not_announcement'
    );

    await api.reply(message, close ? '🔒 Группа закрыта.' : '🔓 Группа открыта.');
  }
};