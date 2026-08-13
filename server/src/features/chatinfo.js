export default {
  id: 'chatinfo',
  name: 'Инфо о чате',
  description:
    'Команда <префикс>chatinfo показывает JID чата и отправителя (для белых списков)',
  category: 'Базовые',
  defaultEnabled: true,

  async execute({ command, api, message, chatJid, senderJid }) {
    if (command === 'chatinfo') {
      await api.reply(
        message,
        `Чат: ${chatJid}\nОтправитель: ${senderJid}`
      );
    }
  }
};