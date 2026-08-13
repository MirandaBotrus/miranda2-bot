import { config } from '../config.js';
import { ttsToBuffer, mp3ToOgg } from '../tts.js';

const rate = new Map();

function rateLimited(key) {
  const now = Date.now();
  const r = rate.get(key) || { count: 0, reset: now + 60000 };

  if (now > r.reset) {
    r.count = 0;
    r.reset = now + 60000;
  }

  r.count++;
  rate.set(key, r);

  return r.count > 3;
}

async function chatReply(userText) {
  if (!config.groqApiKey) return null;

  try {
    const res = await fetch(
      'https://api.groq.com/openai/v1/chat/completions',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${config.groqApiKey}`
        },
        body: JSON.stringify({
          model: 'llama-3.1-8b-instant',
          messages: [
            {
              role: 'system',
              content:
                'Ты — Миранда, дружелюбная и остроумная помощница в WhatsApp. Отвечай по-русски,с юмором,коротко (1–3 предложения), живо и по делу. Без списков и команд.'
            },
            { role: 'user', content: userText }
          ],
          temperature: 0.8,
          max_tokens: 200
        })
      }
    );

    if (!res.ok) return null;

    const data = await res.json();

    return (data.choices?.[0]?.message?.content || '').trim() || null;
  } catch {
    return null;
  }
}

export default {
  id: 'voicereply',
  name: 'Голосовые ответы',
  description:
    'Бот отвечает голосом (Edge TTS) на голосовые и, опционально, на текст.',
  category: 'Сервис',
  defaultEnabled: true,
  passive: true,
  menu: [],

  settingsSchema: [
    {
      key: 'voice',
      type: 'text',
      label:
        'Голос Edge TTS: ru-RU-DariyaNeural (жен) или ru-RU-DmitryNeural (муж)',
      default: 'ru-RU-DariyaNeural'
    },
	    {
      key: 'rate',
      type: 'number',
      label: 'Скорость речи (0.5–2, где 1 = обычная)',
      default: 1
    },
    {
      key: 'pitch',
      type: 'number',
      label: 'Тембр/высота голоса (0.5–2, где 1 = обычный)',
      default: 1
    },
    {
      key: 'voiceForText',
      type: 'boolean',
      label: 'Отвечать голосом и на текстовые обращения',
      default: false
    },
    {
      key: 'inGroups',
      type: 'boolean',
      label: 'Работать в группах (только при обращении)',
      default: true
    },
    {
      key: 'maxChars',
      type: 'number',
      label: 'Максимальная длина озвучки',
      default: 400
    }
  ],

  async execute(ctx) {
    const {
      sock,
      message,
      text,
      command,
      isGroup,
      chatJid,
      senderJid,
      settings
    } = ctx;

    // Строгие команды и распознанные ИИ — не озвучиваем
    if (command) return;
        if (ctx.nluHandled) {
      console.log('[voice] пропуск: команду уже выполнил NLU');
      return;
    }

    const isVoice = Boolean(message.message?.audioMessage?.ptt);
    console.log(
      '[voice] вход:',
      'isVoice:', isVoice,
      '| nluHandled:', Boolean(ctx.nluHandled),
      '| text:', (text || '').slice(0, 40)
    );
    if (!isVoice && !settings.voiceForText) return;
    if (!text || !text.trim()) return;

    if (isGroup) {
      if (!settings.inGroups) return;

      const t = text.toLowerCase();

      if (!['миранда', 'бот', 'miranda'].some((w) => t.includes(w))) {
        return;
      }
    }

    if (rateLimited(senderJid)) return;

        const replyText = await chatReply(text.slice(0, 500));

    console.log('[voice] Groq ответ:', (replyText || 'null').slice(0, 80));

    // Если Groq не ответил — фолбэк на простой живой ответ
    const finalText =
      replyText ||
      'Привет! Я здесь, слушаю тебя. Расскажи, что у тебя нового?';

    const speak = finalText.slice(0, Number(settings.maxChars) || 400);

    const mp3 = await ttsToBuffer(
      speak,
      settings.voice || 'ru-RU-SvetlanaNeural'
    );
    console.log('[voice] TTS готов:', Boolean(mp3));
    if (!mp3) {
      await sock
        .sendMessage(chatJid, { text: replyText }, { quoted: message })
        .catch(() => {});
      return;
    }

    let sent = false;

    // 1) Настоящее голосовое (ptt)
    try {
      const ogg = await mp3ToOgg(mp3, {
        rate: settings.rate,
        pitch: settings.pitch
      });

      await sock.sendMessage(
        chatJid,
        { audio: ogg, mimetype: 'audio/ogg; codecs=opus', ptt: true },
        { quoted: message }
      );

      sent = true;
    } catch (e) {
      console.error('[voice] ogg/ptt не удалось:', e.message);
    }

    // 2) Аудиофайл mp3
    if (!sent) {
      try {
        await sock.sendMessage(
          chatJid,
          { audio: mp3, mimetype: 'audio/mpeg' },
          { quoted: message }
        );

        sent = true;
      } catch (e) {
        console.error('[voice] mp3 не удалось:', e.message);
      }
    }

    // 3) Текст
    if (!sent) {
      await sock
        .sendMessage(chatJid, { text: replyText }, { quoted: message })
        .catch(() => {});
    }
  }
};


