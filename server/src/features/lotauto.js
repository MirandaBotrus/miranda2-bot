import { on } from '../scheduler.js';
import { getSock } from '../whatsapp.js';
import { closeLot } from '../lotStore.js';

on('lot-autoclose', async (event) => {
  const sock = getSock(event.botId);

  const r = closeLot(event.botId, event.groupJid, event.payload.lotId);

  if (!r.ok || !sock) return;

  await sock
    .sendMessage(event.groupJid, {
      text: `⏰ Лот ${r.lot.num} закрыт по таймеру. Незанятых номерков: ${r.untaken}.`
    })
    .catch(() => {});
});

export default {
  id: 'lotauto',
  name: 'Лотерея: автозакрытие',
  description: 'Закрывает лоты по таймеру «на 2 часа».',
  category: 'Лотерея',
  defaultEnabled: true,
  menu: [],

  async execute() {}
};