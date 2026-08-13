import { isOwnerSender } from '../groupUtils.js';
import { config } from '../config.js';

export default {
  id: 'callhandler',
  name: 'Обработка звонков',
  description:
    'Автоотклонение звонков: бот сбрасывает, уведомляет создателя в ЛС, может писать звонящему.',
  category: 'Сервис',
  defaultEnabled: true,
  passive: true,

  settingsSchema: [
    {
      key: 'autoReject',
      type: 'boolean',
      label: 'Автоотклонение звонков',
      default: true
    },
    {
      key: 'notifyOwner',
      type: 'boolean',
      label: 'Уведомлять создателя в ЛС',
      default: true
    },
    {
      key: 'replyMessage',
      type: 'text',
      label: 'Сообщение звонящему (пусто — не слать)',
      default: '📵 Бот не принимает звонки. Напиши текстом.'
    },
    {
      key: 'blockCaller',
      type: 'boolean',
      label: 'Блокировать звонящего после сброса',
      default: false
    }
  ],

  menu: [],

  async execute() {},

  async onCall({ sock, bot, call, settings }) {
    if (!settings.autoReject) return;

    const { id, from, status } = call;

    // Реагируем только на сам факт входящего звонка
    if (status !== 'offer') return;

    // Создателя не трогаем
    if (isOwnerSender(from)) return;

    // 1) Сбрасываем звонок
    try {
      await sock.rejectCall(id, from);
      console.log('[calls] сброшен звонок от', from);
    } catch (e) {
      console.log('[calls] reject error:', e.message);
    }

    // 2) Сообщение звонящему
    if (settings.replyMessage) {
      await sock
        .sendMessage(from, { text: settings.replyMessage })
        .catch(() => {});
    }

    // 3) Блокировка
    if (settings.blockCaller) {
      await sock.updateBlockStatus(from, 'block').catch(() => {});
    }

    // 4) Уведомление создателю в ЛС
    if (settings.notifyOwner && config.ownerPhone) {
      const ownerJid = `${String(config.ownerPhone)
        .replace(/\D/g, '')}@s.whatsapp.net`;

      const time = new Date().toLocaleString('ru-RU');
      const pushName = call.pushName || 'без имени';
      const isGroup = Boolean(call.isGroup);

      await sock
        .sendMessage(ownerJid, {
          text:
            `📵 *Звонок отклонён*\n\n` +
            `👤 Имя: ${pushName}\n` +
            `📱 JID: \`${from}\`\n` +
            `🕒 Время: ${time}\n` +
            `👥 Группа: ${isGroup ? 'да' : 'ЛС'}`
        })
        .catch((e) => console.log('[calls] notify error:', e.message));
    }
  }
};