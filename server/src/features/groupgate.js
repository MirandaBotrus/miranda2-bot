import { isGroupApproved } from '../approvalsStore.js';
import { creatorCardText } from '../creatorCard.js';

async function runGate({ sock, bot, groupJid, author }) {
  if (isGroupApproved(bot.id, groupJid)) return;

  console.log(`[groupgate] Бот в неодобренной группе: ${groupJid}`);

  const text =
    '⛔ Ваша группа не была одобрена создателем.\n' +
    'Для одобрения напишите мне в ЛС заявку: ссылка на группу и ваш номер телефона.\n' +
    'Либо пишите моему создателю:\n' +
    creatorCardText(bot);

  let meta = null;
  try {
    meta = await sock.groupMetadata(groupJid);
  } catch {}

  const locked = meta?.announce === true;

  const inviter =
    author ||
    meta?.participants?.find((p) => p.admin === 'superadmin')?.id;

  if (!locked) {
    try {
      await sock.sendMessage(groupJid, { text });
      console.log('[groupgate] Предупреждение отправлено в группу.');
    } catch (error) {
      console.log('[groupgate] Не удалось написать в группу:', error.message);
    }
  } else if (inviter) {
    try {
      await sock.sendMessage(inviter, { text });
      console.log('[groupgate] Предупреждение отправлено в ЛС добавившему.');
    } catch (error) {
      console.log('[groupgate] Не удалось написать в ЛС:', error.message);
    }
  }

  try {
    await sock.groupLeave(groupJid);
    console.log('[groupgate] Бот покинул группу.');
  } catch (error) {
    console.log('[groupgate] Не удалось выйти:', error.message);
  }
}

export default {
  id: 'groupgate',
  name: 'Контроль групп',
  description:
    'Бот работает только в одобренных создателем группах. В неодобренных оставляет уведомление и уходит.',
  category: 'Сервис',
  defaultEnabled: true,
  menu: [],

    async onGroupParticipantsUpdate({ sock, bot, update }) {
    if (update.action !== 'add') return;

    await runGate({
      sock,
      bot,
      groupJid: update.id,
      author: update.author
    });
  },

  async onBotAdded({ sock, bot, groupJid }) {
    await runGate({ sock, bot, groupJid });
  }
};