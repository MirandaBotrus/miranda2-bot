export default {
  id: 'admins',
  name: 'Админы',
  description: 'Красивая табличка со списком админов группы. Для всех.',
  category: 'Группы',
  defaultEnabled: true,

  menu: [
    { cmd: 'админы', desc: 'список админов группы', admin: false }
  ],

  async execute({ sock, message, command, chatJid, api, isGroup }) {
    if (!isGroup || command !== 'админы') return;

    const meta = await sock.groupMetadata(chatJid);
    const admins = meta.participants.filter((p) => p.admin);

    if (admins.length === 0) {
      return api.reply(message, 'Админов не найдено.');
    }

    const lines = admins.map((p, i) => {
      const role = p.admin === 'superadmin' ? '👑 создатель' : '🛡️ админ';
      return `┃ ${i + 1}. @${p.id.split('@')[0].split(':')[0]} — ${role}`;
    });

    await api.reply(
      message,
      `┏━━ *АДМИНЫ ГРУППЫ* ━━┓\n${lines.join('\n')}\n┗━━━━━━━━━━━━┛`,
      { mentions: admins.map((p) => p.id) }
    );
  }
};