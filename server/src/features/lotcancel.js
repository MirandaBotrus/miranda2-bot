import { isGroupAdmin, mentionedJids } from '../groupUtils.js';
import { getLotState, getLotByNum, releaseSlot } from '../lotStore.js';

export default {
  id: 'lotcancel',
  name: 'Лотерея: отмена номерка',
  description: '«#отмена лот 2 5» — освободить свой номерок (возврат цены).',
  category: 'Лотерея',
  defaultEnabled: true,

  menu: [
    { cmd: 'отмена лот N номера', desc: 'освободить свои номерки', admin: false }
  ],

  async execute(ctx) {
    const { sock, bot, message, text, chatJid, senderJid, api, isGroup } = ctx;

    if (!isGroup) return;

    const m = /отмена\s+лот\s*(\d+)\s*([\d\s,]+)/i.exec(text || '');
    if (!m) return;

    const state = getLotState(bot.id, chatJid);
    const lot = getLotByNum(state, m[1]);

    if (!lot) return api.reply(message, `Лот ${m[1]} не найден.`);

    const isAdmin = await isGroupAdmin(sock, chatJid, senderJid);
    const target = mentionedJids(message)[0];

    const who = target && isAdmin ? target : senderJid;

    const nums = (m[2].match(/\d+/g) || []).map(Number);
    const lines = [];

    for (const n of nums) {
      const res = releaseSlot(bot.id, chatJid, lot.id, who, n);

      if (res.ok) {
        lines.push(
          `✅ Лот ${lot.num}: номер ${n} освобождён.` +
            (res.refund ? ` Возврат ${res.refund}р.` : '')
        );
      } else {
        lines.push(`❌ Лот ${lot.num}: ${res.error}`);
      }
    }

    await api.reply(message, lines.join('\n'));
  }
};