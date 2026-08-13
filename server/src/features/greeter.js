function mentionToken(jid) {
  const user = jid.split('@')[0];
  const digits = user.split(':')[0];
  return `@${digits}`;
}

export default {
  id: 'greeter',
  name: 'Приветствие новичков',
  description:
    'Приветствует новых участников: @упоминание, жирное имя группы, описание, правила, число участников и админы.',
  category: 'Группы',
  defaultEnabled: false,

  settingsSchema: [
    {
      key: 'welcomeText',
      type: 'textarea',
      label:
        'Шапка приветствия ({name} — упоминание новичка, {group} — название группы)',
      default: 'Привет, {name}! Добро пожаловать в {group}.'
    },
    {
      key: 'rulesText',
      type: 'textarea',
      label: 'Правила группы (если пусто — блок не показывается)',
      default: ''
    },
    {
      key: 'showMembersCount',
      type: 'boolean',
      label: 'Показывать количество участников',
      default: true
    },
    {
      key: 'showAdmins',
      type: 'boolean',
      label: 'Показывать админов через @',
      default: true
    },
    {
      key: 'leaveText',
      type: 'text',
      label: 'Текст прощания (пусто — не писать)',
      default: ''
    }
  ],

  async onGroupParticipantsUpdate({ sock, update, settings }) {
    const groupJid = update.id;
    const participants = update.participants || [];

    if (update.action === 'add' && settings.welcomeText) {
      let meta = null;

      try {
        meta = await sock.groupMetadata(groupJid);
      } catch {}

      const groupName = meta?.subject || 'группу';
      const mentions = [...participants];

      const nameTokens = participants
        .map((jid) => `*${mentionToken(jid)}*`)
        .join(', ');

      const header = String(settings.welcomeText)
        .replaceAll('{name}', nameTokens)
        .replaceAll('{group}', `*${groupName}*`);

      const blocks = [header];

      const desc =
        typeof meta?.desc === 'string' ? meta.desc.trim() : '';

      if (desc) {
        blocks.push(`📖 *Описание группы:*\n${desc}`);
      }

      const rules = String(settings.rulesText || '').trim();

      if (rules) {
        blocks.push(`📜 *Правила:*\n${rules}`);
      }

      if (meta && settings.showMembersCount) {
        blocks.push(`👥 *Участников:* ${meta.participants.length}`);
      }

      if (meta && settings.showAdmins) {
        const admins = (meta.participants || []).filter((p) => p.admin);

        if (admins.length > 0) {
          const adminTokens = admins
            .map((p) => mentionToken(p.id))
            .join(' ');

          mentions.push(...admins.map((p) => p.id));

          blocks.push(`🛡️ *Админы:* ${adminTokens}`);
        }
      }

      await sock.sendMessage(groupJid, {
        text: blocks.join('\n\n'),
        mentions: [...new Set(mentions)]
      });
    }

    if (update.action === 'remove' && settings.leaveText) {
      const nameTokens = participants
        .map((jid) => `*${mentionToken(jid)}*`)
        .join(', ');

      const text = String(settings.leaveText).replaceAll(
        '{name}',
        nameTokens
      );

      await sock.sendMessage(groupJid, {
        text,
        mentions: participants
      });
    }
  }
};