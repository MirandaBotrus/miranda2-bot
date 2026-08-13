import { getGroupState, setGroupState } from '../groupStore.js';
import { changePoints } from '../pointsStore.js';
import { mentionedJids } from '../groupUtils.js';
import { config } from '../config.js';

const VISIT_WINDOW = 60 * 60 * 1000; // 1 час на сопоставление перехода и вступления

function ensureRef(state) {
  state.referrals = state.referrals || {
    referred: {},
    daily: {},
    counts: {},
    codes: {}
  };
  return state.referrals;
}

function norm(jid) {
  return String(jid || '').split('@')[0].split(':')[0];
}

function normPhone(value) {
  return String(value || '').replace(/\D/g, '');
}

function mention(jid) {
  return `@${norm(jid)}`;
}

function generateCode(state) {
  const abc = 'abcdefghjkkmnpqrstuvwxyz23456789';
  let code;

  do {
    code = Array.from(
      { length: 9 },
      () => abc[Math.floor(Math.random() * abc.length)]
    ).join('');
  } while (state.referrals?.codes?.[code]);

  return code;
}

export default {
  id: 'refprogram',
  name: 'Реферальная программа',
  description:
    '«дай реф» — ссылка в ЛС. Перешёл по ссылке, ввёл номер и вступил — пригласивший получил баллы.',
  category: 'Рейтинг',
  defaultEnabled: true,

  settingsSchema: [
    { key: 'reward', type: 'number', label: 'Баллов за реферала', default: 100 },
    { key: 'windowHours', type: 'number', label: 'Окно для команды реф @user (часов)', default: 24 },
    { key: 'dailyCap', type: 'number', label: 'Максимум рефералов в день на одного', default: 5 }
  ],

  menu: [
    { cmd: 'дай реф', desc: 'моя реф-ссылка (придёт в ЛС)', admin: false },
    { cmd: 'моя рефка', desc: 'моя реф-ссылка (придёт в ЛС)', admin: false },
    { cmd: 'реф @user', desc: 'зарегистрировать реферала вручную', admin: false },
    { cmd: 'рефтоп', desc: 'топ пригласивших', admin: false }
  ],

  async execute(ctx) {
    const {
      sock,
      bot,
      message,
      command,
      args,
      chatJid,
      senderJid,
      api,
      isGroup,
      settings
    } = ctx;

    if (!isGroup) return;

    const state = getGroupState(bot.id, chatJid);
    const ref = ensureRef(state);
    const now = Date.now();
    const reward = Number(settings.reward) || 100;

    // ---------- ТОП ----------
    if (command === 'рефтоп') {
      const rows = Object.entries(ref.counts || {})
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10);

      if (rows.length === 0) return api.reply(message, '🤝 Рефералов пока нет.');

      const lines = rows.map(([jid, n], i) => `${i + 1}. ${mention(jid)} — ${n}`);

      return api.reply(message, `🤝 *Топ по рефералам:*\n${lines.join('\n')}`, {
        mentions: rows.map((r) => r[0])
      });
    }

    // ---------- ВЫДАЧА ССЫЛКИ В ЛС ----------
    const wantsLink =
      command === 'рефссылка' ||
      (command === 'дай' && args[0] === 'реф') ||
      (command === 'моя' && (args[0] === 'рефка' || args[0] === 'реф')) ||
      (command === 'реф' && args.length === 0);

    if (wantsLink) {
      let code = Object.entries(ref.codes || {}).find(
        ([, r]) => r.by === norm(senderJid)
      )?.[0];

      if (!code) {
        code = generateCode(state);
        ref.codes[code] = {
          by: norm(senderJid),
          createdAt: now,
          uses: 0,
          visits: []
        };
        setGroupState(bot.id, chatJid, { referrals: ref });
      }

      const link = `${config.clientUrl}/referal/${code}`;

      const dmText =
        `🔗 Твоя реферальная ссылка:\n${link}\n\n` +
        `Перешедший по ней и вступивший в группу принесёт тебе +${reward} баллов. ` +
        `Бонус начислится автоматически.`;

      try {
        await sock.sendMessage(senderJid, { text: dmText });
        await api.reply(message, '📨 Реферальная ссылка отправлена тебе в ЛС.');
      } catch {
        await api.reply(message, dmText);
      }

      return;
    }

    if (command !== 'реф') return;

    // ---------- РУЧНАЯ РЕГИСТРАЦИЯ @user ----------
    const target =
      mentionedJids(message)[0] ||
      (args[0] ? `${args[0].replace(/\D/g, '')}@s.whatsapp.net` : null);

    if (!target) return api.reply(message, 'Отметь участника: реф @user — или напиши «дай реф».');
    if (norm(target) === norm(senderJid)) return api.reply(message, 'Себя приглашать нельзя 🙂');

    const joins = state.joins || {};
    const windowMs = (Number(settings.windowHours) || 24) * 3600 * 1000;
    const senderJoined = joins[senderJid] || 0;
    const targetJoined = joins[target] || 0;

    let inviter = null;

    if (
      targetJoined &&
      now - targetJoined < windowMs &&
      (!senderJoined || senderJoined < targetJoined)
    ) {
      inviter = senderJid;
    } else if (
      senderJoined &&
      now - senderJoined < windowMs &&
      (!targetJoined || targetJoined < senderJoined)
    ) {
      inviter = target;
    }

    if (!inviter) {
      return api.reply(message, 'Не получилось: новенький должен вступить в течение окна, и его ещё никто не регистрировал.');
    }

    const newcomer = norm(inviter) === norm(senderJid) ? target : senderJid;

    if (ref.referred[norm(newcomer)]) {
      return api.reply(message, 'Этот участник уже зарегистрирован как реферал.');
    }

    const today = new Date().toISOString().slice(0, 10);
    let d = ref.daily[norm(inviter)] || { date: today, count: 0 };
    if (d.date !== today) d = { date: today, count: 0 };

    const cap = Number(settings.dailyCap) || 5;
    if (d.count >= cap) return api.reply(message, `Лимит рефералов на сегодня: ${cap}.`);

    const r = changePoints(bot.id, chatJid, inviter, reward);
    if (!r.ok) return api.reply(message, r.error);

    d.count++;
    ref.daily[norm(inviter)] = d;
    ref.referred[norm(newcomer)] = { by: norm(inviter), at: now, via: 'manual' };
    ref.counts[norm(inviter)] = (ref.counts[norm(inviter)] || 0) + 1;

    setGroupState(bot.id, chatJid, { referrals: ref });

    await api.reply(
      message,
      `🤝 Реферал зарегистрирован: ${mention(inviter)} получает +${reward} баллов за ${mention(newcomer)}.`,
      { mentions: [inviter, newcomer] }
    );
  },

  // ---------- Вступление: сопоставляем с переходом по реф-ссылке ----------
  async onGroupParticipantsUpdate({ bot, update, settings, api }) {
    const { id, participants, action, author } = update;

    const state = getGroupState(bot.id, id);
    state.joins = state.joins || {};
    const ref = ensureRef(state);

    if (action !== 'add') {
      setGroupState(bot.id, id, { joins: state.joins, referrals: ref });
      return;
    }

    const now = Date.now();
    const reward = Number(settings.reward) || 100;
    const cap = Number(settings.dailyCap) || 5;

    for (const jid of participants || []) {
      state.joins[jid] = now;

      if (ref.referred[norm(jid)]) continue;

      let inviter = null;
      let via = null;
      let matchedCode = null;

      // 1) Свежий неиспользованный переход с номером, совпадающим с номером вступившего
      const phoneNorm = normPhone(norm(jid));

      for (const [code, c] of Object.entries(ref.codes || {})) {
        if (c.by === norm(jid)) continue;

        for (const v of c.visits || []) {
          if (!v.used && now - v.at < VISIT_WINDOW && normPhone(v.phone) === phoneNorm) {
            inviter = `${c.by}@s.whatsapp.net`;
            via = 'link+phone';
            matchedCode = code;
            v.used = true;
            break;
          }
        }
        if (inviter) break;
      }

      // 2) Свежий неиспользованный переход без номера (фолбэк)
      if (!inviter) {
        let bestCode = null;
        let bestAt = 0;

        for (const [code, c] of Object.entries(ref.codes || {})) {
          if (c.by === norm(jid)) continue;

          for (const v of c.visits || []) {
            if (!v.used && now - v.at < VISIT_WINDOW && v.at > bestAt) {
              bestAt = v.at;
              bestCode = code;
            }
          }
        }

        if (bestCode) {
          inviter = `${ref.codes[bestCode].by}@s.whatsapp.net`;
          via = 'link';
          matchedCode = bestCode;

          const visit = ref.codes[bestCode].visits.find(
            (v) => v.at === bestAt && !v.used
          );
          if (visit) visit.used = true;
        }
      }

      // 3) Авто: WhatsApp указал, кто добавил
      if (
        !inviter &&
        author &&
        author !== jid &&
        author.endsWith('@s.whatsapp.net')
      ) {
        inviter = author;
        via = 'auto';
      }

      if (!inviter) continue;

      const today = new Date().toISOString().slice(0, 10);
      let d = ref.daily[norm(inviter)] || { date: today, count: 0 };
      if (d.date !== today) d = { date: today, count: 0 };

      if (d.count >= cap) continue;

      const r = changePoints(bot.id, id, inviter, reward);
      if (!r.ok) continue;

      d.count++;
      ref.daily[norm(inviter)] = d;
      ref.referred[norm(jid)] = { by: norm(inviter), at: now, via };
      ref.counts[norm(inviter)] = (ref.counts[norm(inviter)] || 0) + 1;

      if (matchedCode) {
        ref.codes[matchedCode].uses = (ref.codes[matchedCode].uses || 0) + 1;
      }

      if (api?.sock) {
        await api.sock
          .sendMessage(id, {
            text: `🤝 ${mention(inviter)} получает +${reward} баллов за приглашённого ${mention(jid)}.`,
            mentions: [inviter, jid]
          })
          .catch(() => {});
      }
    }

    setGroupState(bot.id, id, { joins: state.joins, referrals: ref });
  }
};