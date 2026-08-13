export default {
  id: 'creator',
  name: 'Создатель',
  description:
    'Карточка с контактами создателя. Данные заполняются в веб-панели.',
  category: 'Сервис',
  defaultEnabled: true,

  settingsSchema: [
    {
      key: 'name',
      type: 'text',
      label: 'Имя создателя',
      default: ''
    },
    {
      key: 'about',
      type: 'text',
      label: 'Пара слов о себе',
      default: ''
    },
    {
      key: 'contacts',
      type: 'textarea',
      label: 'Контакты (по одному на строку: телефон, Telegram и т.д.)',
      default: ''
    }
  ],

  menu: [
    { cmd: 'создатель', desc: 'карточка с контактами создателя', admin: false }
  ],

  async execute({ message, command, settings, api }) {
    if (command !== 'создатель') return;

    if (!settings.name && !settings.contacts) {
      return api.reply(
        message,
        '👤 Создатель пока не заполнил карточку. Данные добавляются в веб-панели.'
      );
    }

    const lines = ['┏━━ *СОЗДАТЕЛЬ БОТА* ━━┓'];

    if (settings.name) lines.push(`┃ 🧑 Имя: *${settings.name}*`);
    if (settings.about) lines.push(`┃ 💬 ${settings.about}`);

    if (settings.contacts) {
      for (const line of String(settings.contacts).split('\n')) {
        if (line.trim()) lines.push(`┃ 🔗 ${line.trim()}`);
      }
    }

    lines.push('┗━━━━━━━━━━━━┛');

    await api.reply(message, lines.join('\n'));
  }
};