export default {
  id: 'ping',
  name: 'Ping',
  description: 'Команда <префикс>ping отвечает pong',
  category: 'Базовые',
  defaultEnabled: true,

  async execute({ command, api, message }) {
    if (command === 'ping') {
      await api.reply(message, 'pong');
    }
  }
};