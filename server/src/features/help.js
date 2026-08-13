import { features } from './loader.js';
import { isFeatureEnabled, getFeatureSettings } from '../whatsapp.js';
import { isOwnerSender, isGroupAdmin } from '../groupUtils.js';

const catEmoji = {
  'Базовые': '🧩',
  'Группы': '👥',
  'Сервис': '🛠️',
  'Рейтинг': '⭐',
  'Другое': '📦'
};

export default {
  id: 'help',
  name: 'Меню / помощь',
  description: 'Меню команд по ролям и справка по каждой команде.',
  category: 'Базовые',
  defaultEnabled: true,

  menu: [
    { cmd: 'меню', desc: 'список команд', admin: false }
  ],

  async execute(ctx) {
    const {
      sock,
      bot,
      command,
      args,
      prefix,
      api,
      message,
      isGroup,
      senderJid,
      chatJid
    } = ctx;

    if (!isGroup) return;

    // Команда "<команда> помощь"
    if (args[0] === 'помощь' && args.length === 1) {
      const targetCmd = command;

      for (const feature of features.values()) {
        if (!isFeatureEnabled(bot, feature.id, chatJid)) continue;

        for (const entry of feature.menu || []) {
          const cmdName = entry.cmd.split(' ')[0].toLowerCase();

          if (cmdName === targetCmd) {
            return api.reply(
              message,
              `📖 *${prefix}${entry.cmd}*\n\n${entry.desc}\n\n` +
                (entry.admin
                  ? '🔒 Только для админов группы.'
                  : '👥 Для всех участников.')
            );
          }
        }
      }

      return api.reply(
        message,
        'Команда не найдена. Напиши «меню» чтобы увидеть список.'
      );
    }

    if (!['меню', 'помощь', 'help', 'menu'].includes(command)) return;

    const owner = isOwnerSender(senderJid);
    const admin =
      owner || (await isGroupAdmin(sock, chatJid, senderJid));

    const design = getFeatureSettings(features.get('menudesign'), bot);

    let groupName = 'группе';
    try {
      const meta = await sock.groupMetadata(chatJid);
      groupName = meta.subject || groupName;
    } catch {}

    const header = String(
      design.header || '🤖 *КОМАНДЫ БОТА*'
    ).replaceAll('{group}', groupName);

    const footer = String(
      design.footer || '━━━━━━━━━━━━━━'
    ).replaceAll('{group}', groupName);

    const general = [];
    const adminLines = [];
    const creatorLines = [];

    for (const feature of features.values()) {
      if (!isFeatureEnabled(bot, feature.id, chatJid)) continue;

      const emoji = catEmoji[feature.category] || '📦';

      for (const entry of feature.menu || []) {
        const line = `${emoji} ${prefix}${entry.cmd} — ${entry.desc}`;

        if (entry.creator) creatorLines.push(line);
        else if (entry.admin) adminLines.push(line);
        else general.push(line);
      }
    }

    const blocks = [];

    blocks.push(`👥 *ДЛЯ ВСЕХ*\n${general.join('\n') || '—'}`);

    if (admin && adminLines.length > 0) {
      blocks.push(`🛡️ *ДЛЯ АДМИНОВ*\n${adminLines.join('\n')}`);
    }

    if (owner && creatorLines.length > 0) {
      blocks.push(`👑 *ДЛЯ СОЗДАТЕЛЯ*\n${creatorLines.join('\n')}`);
    }

    blocks.push(
      `💡 *Подсказка*: напиши «${prefix}<команда> помощь» чтобы узнать подробности о команде.`
    );

    await api.reply(
      message,
      `${header}\n\n${blocks.join(
        '\n\n┈┈┈┈┈┈┈┈┈┈┈\n\n'
      )}\n\n${footer}`
    );
  }
};