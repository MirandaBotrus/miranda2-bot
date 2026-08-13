import { on } from '../scheduler.js';
import { getSock } from '../whatsapp.js';
import { unapproveGroup } from '../approvalsStore.js';
import { creatorCardText } from '../creatorCard.js';

function mentionToken(jid) {
  return `@${jid.split('@')[0].split(':')[0]}`;
}

function fmtDate(ts) {
  return new Date(ts).toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

async function adminsMention(sock, groupJid) {
  try {
    const meta = await sock.groupMetadata(groupJid);
    const admins = meta.participants.filter((p) => p.admin).map((p) => p.id);
    return { text: admins.map(mentionToken).join(' '), mentions: admins };
  } catch {
    return { text: '', mentions: [] };
  }
}

on('trial-warn-2h', async (event) => {
  const sock = getSock(event.botId);
  if (!sock) return;

  const admins = await adminsMention(sock, event.groupJid);

  await sock
    .sendMessage(event.groupJid, {
      text:
        '📢 ВНИМАНИЕ ⚠️⚠️\n' +
        `Админы: ${admins.text}\n` +
        'Пробный период истекает через *2 часа*.\n' +
        'Для продолжения работы бота в вашей группе свяжитесь с создателем.\n\n' +
        creatorCardText({ id: event.botId }),
      mentions: admins.mentions
    })
    .catch(() => {});
});

on('group-trial-expire', async (event) => {
  unapproveGroup(event.botId, event.groupJid);

  const sock = getSock(event.botId);
  if (!sock) return;

  try {
    await sock.sendMessage(event.groupJid, {
      text:
        '⏰ Пробный период (48 часов) закончен. Бот покидает группу.\n' +
        'Для продления свяжитесь с создателем.'
    });
  } catch {}

  try {
    await sock.groupLeave(event.groupJid);
  } catch {}
});

on('group-expiry-warn', async (event) => {
  const sock = getSock(event.botId);
  if (!sock) return;

  const label = event.payload?.label || '';
  const admins = await adminsMention(sock, event.groupJid);

  await sock
    .sendMessage(event.groupJid, {
      text:
        '📢 ВНИМАНИЕ ⚠️️\n' +
        `Админы: ${admins.text}\n` +
        `Срок нахождения бота в группе закончится *${fmtDate(
          event.payload?.until || Date.now()
        )}* (осталось: ${label}).\n` +
        'Для продления свяжитесь с создателем.\n\n' +
        creatorCardText({ id: event.botId }),
      mentions: admins.mentions
    })
    .catch(() => {});
});

on('group-expiry', async (event) => {
  unapproveGroup(event.botId, event.groupJid);

  const sock = getSock(event.botId);
  if (!sock) return;

  try {
    await sock.sendMessage(event.groupJid, {
      text:
        '⏰ Срок нахождения бота в группе закончился. Бот покидает группу.\n' +
        'Для продления свяжитесь с создателем.'
    });
  } catch {}

  try {
    await sock.groupLeave(event.groupJid);
  } catch {}
});

export default {
  id: 'trial',
  name: 'Пробный период и сроки',
  description:
    'Предупреждения об окончании пробного/срока и автоуход бота из группы.',
  category: 'Сервис',
  defaultEnabled: true,
  menu: [],

  async execute() {}
};