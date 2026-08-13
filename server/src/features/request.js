import { createApproval } from '../approvalsStore.js';
import {
  isOwnerSender,
  normalizeDigits,
  humanJid,
  formatPhone
} from '../groupUtils.js';
import { rememberLid, recallLid } from '../lidMap.js';
import { emitToOwners } from '../whatsapp.js';
import { getData, updateData } from '../storage.js';

function parseVcard(vcard) {
  const text = String(vcard || '');
  const name = ((text.match(/FN:([^\r\n]+)/) || [])[1] || '').trim();
  const rawPhone =
    ((text.match(/TEL[^:\r\n]*:([+\d][^\r\n;]*)/) || [])[1] || '');
  return { name, phone: rawPhone.replace(/\D/g, '') };
}

function getSession(jid) {
  return getData().appSessions?.[jid] || null;
}

function setSession(jid, session) {
  updateData((data) => {
    data.appSessions = data.appSessions || {};
    data.appSessions[jid] = session;
  });
}

function clearSession(jid) {
  updateData((data) => {
    if (data.appSessions) delete data.appSessions[jid];
  });
}

function parseYesNo(t) {
  if (/(да|yes|нужен|пробн|хочу)/.test(t)) return true;
  if (/(нет|no|не нуж)/.test(t)) return false;
  return null;
}

export default {
  id: 'request',
  name: 'Заявка на добавление',
  description:
    'Диалог заявки: ссылка → номер для связи → пробный период → передача создателю с wa.me.',
  category: 'Сервис',
  defaultEnabled: true,
    passive: true,
  menu: [],

  async execute({ sock, bot, message, text, chatJid, senderJid, api }) {
    if (chatJid.endsWith('@g.us')) return;
    if (isOwnerSender(senderJid)) return;

    const t = (text || '').toLowerCase();

    // Контакт (если прислали) — как источник номера
    const contact = message.message?.contactMessage;

    if (contact?.vcard) {
      const { name, phone } = parseVcard(contact.vcard);

      if (phone) {
        rememberLid(senderJid, { phone, name: name || undefined });

        const session = getSession(senderJid);
        if (session) setSession(senderJid, { ...session, phone });

        updateData((data) => {
          const rec = (data.approvals || []).find(
            (a) => a.applicantJid === senderJid && a.status === 'new'
          );
          if (rec) {
            rec.phone = phone;
            if (name) rec.name = name;
          }
        });

        emitToOwners('approval:update', {});

        return api.reply(
          message,
          `✅ Контакт получен${name ? `: ${name}` : ''} (${formatPhone(phone)}).`
        );
      }
    }

    const linkMatch = (text || '').match(
      /https:\/\/chat\.whatsapp\.com\/([A-Za-z0-9]+)/
    );

    const phoneRaw = (text.match(/\+?\d[\d\s()-]{6,}\d/) || [])[0];
    const phone = phoneRaw ? normalizeDigits(phoneRaw) : '';

    const session = getSession(senderJid);

    // Шаг 0: пришла ссылка — начинаем диалог
    if (linkMatch) {
      const newSession = {
        code: linkMatch[1],
        link: linkMatch[0],
        phone: '',
        trial: null,
        step: 'phone'
      };

      if (phone) {
        newSession.phone = phone;
        newSession.step = 'trial';
      }

      setSession(senderJid, newSession);

      if (newSession.step === 'phone') {
        return api.reply(
          message,
          '📝 Ссылку на группу получил. Напиши номер телефона для связи (или «нет»).'
        );
      }

      return api.reply(
        message,
        '⏳ Нужен пробный период 48 часов? (да / нет)'
      );
    }

    // Если сессии нет и ссылки нет — просим ссылку
    if (!session) {
      if (/заявк/.test(t) || (/(добав|вступи)/.test(t) && /групп/.test(t))) {
        return api.reply(
          message,
          '📝 Пришли ссылку-приглашение на группу: https://chat.whatsapp.com/...'
        );
      }
      return;
    }

    // Шаг 1: ждём номер
    if (session.step === 'phone') {
      if (/нет|none|не нужно/.test(t)) {
        session.phone = '';
      } else if (phone) {
        session.phone = phone;
      } else {
        return api.reply(
          message,
          'Не распознал номер. Напиши цифрами (например 79991234567) или «нет».'
        );
      }

      session.step = 'trial';
      setSession(senderJid, session);

      return api.reply(
        message,
        '⏳ Нужен пробный период 48 часов? (да / нет)'
      );
    }

    // Шаг 2: ждём да/нет и отправляем заявку
    if (session.step === 'trial') {
      const answer = parseYesNo(t);

      if (answer === null) {
        return api.reply(
          message,
          'Ответь «да» или «нет» — нужен ли пробный период 48 часов.'
        );
      }

      session.trial = answer;

      const known = recallLid(senderJid);
      const finalPhone = session.phone || known?.phone || '';

      let groupName = '';
      try {
        const info = await sock.groupGetInviteInfo(session.code);
        groupName = info?.subject || '';
      } catch {}

      createApproval({
        botId: bot.id,
        applicantJid: senderJid,
        phone: finalPhone || normalizeDigits(senderJid),
        contactPhone: finalPhone,
        name: known?.name || '',
        groupName,
        trial: session.trial,
        groupLink: session.link,
        code: session.code,
        text: String(text || '').slice(0, 500)
      });

      clearSession(senderJid);

      await api.reply(
        message,
        '✅ Заявка собрана и передана создателю. Решение придёт после одобрения.'
      );

      const ownerJid = getData().ownerJid;

      if (ownerJid) {
        const wa = finalPhone ? `https://wa.me/${finalPhone}` : '';

        try {
          await sock.sendMessage(ownerJid, {
            text:
              '📥 *Новая заявка на добавление бота*\n' +
              `👤 От: ${known?.name || humanJid(senderJid)}\n` +
              `📞 Номер: ${
                finalPhone
                  ? `${formatPhone(finalPhone)} → ${wa}`
                  : 'не указан'
              }\n` +
              `🏷 Группа: ${groupName || 'неизвестно'}\n` +
              `⏳ Хочет пробный: ${session.trial ? 'да' : 'нет'}\n` +
              `🔗 Ссылка: ${session.link}\n\n` +
              'Решение — в веб-панели, вкладка «Заявки».'
          });
        } catch {}
      }

      emitToOwners('approval:update', {});
    }
  }
};