import { isRatingEnabled, getPoints, addPoints } from '../ratingStore.js';
import { countImage } from '../pointsStore.js';
import { enhanceImagePrompt, translateToEnglish } from '../nlp.js';
import { config } from '../config.js';

// ---------- Google Gemini / Imagen — единственный генератор ----------
async function genGemini(prompt) {
  if (!config.geminiApiKey) {
    throw new Error('GEMINI_API_KEY не настроен');
  }

  const models = ['gemini-2.5-flash-image', 'gemini-2.0-flash-exp'];
  let lastError = null;

  for (const model of models) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${config.geminiApiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(120000),
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              responseModalities: ['TEXT', 'IMAGE']
            }
          })
        }
      );

      if (!res.ok) {
        lastError = new Error(`Gemini ${model} HTTP ${res.status}`);
        continue;
      }

      const data = await res.json();
      const parts = data.candidates?.[0]?.content?.parts || [];

      for (const part of parts) {
        const b64 = part.inline_data?.data || part.inlineData?.data;

        if (b64) {
          return {
            buffer: Buffer.from(b64, 'base64'),
            engine: 'gemini'
          };
        }
      }

      lastError = new Error(`Gemini ${model}: в ответе нет картинки`);
    } catch (e) {
      lastError = e;
    }
  }

  // Запасной внутри Google: Imagen 3
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/imagen-3.0-generate-002:predict?key=${config.geminiApiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(120000),
        body: JSON.stringify({
          instances: [{ prompt }],
          parameters: { sampleCount: 1 }
        })
      }
    );

    if (res.ok) {
      const data = await res.json();
      const b64 = data.predictions?.[0]?.bytesBase64Encoded;

      if (b64) {
        return { buffer: Buffer.from(b64, 'base64'), engine: 'imagen3' };
      }
    }

    lastError = lastError || new Error(`Imagen HTTP ${res.status}`);
  } catch (e) {
    lastError = e;
  }

  throw lastError || new Error('Gemini: не удалось');
}

export default {
  id: 'imagegen',
  name: 'Генерация картинок',
  description:
    'Картинки за баллы: промпт собирает Groq, рисует только Google Gemini/Imagen.',
  category: 'Рейтинг',
  defaultEnabled: true,

  settingsSchema: [
    { key: 'cost', type: 'number', label: 'Стоимость генерации (баллов)', default: 50 },
    { key: 'maxChars', type: 'number', label: 'Максимальная длина промпта', default: 300 }
  ],

  menu: [
    { cmd: 'картинка <описание>', desc: 'сгенерировать картинку за баллы', admin: false }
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

    if (command !== 'картинка') return;

    const cost = Number(settings.cost) || 50;
    const maxChars = Number(settings.maxChars) || 300;

    const prompt = args.join(' ').trim();

    if (!prompt) {
      return api.reply(
        message,
        `🎨 Пример: картинка кот в космосе\nСтоимость: ${cost} баллов.`
      );
    }

    const cleanPrompt = prompt.slice(0, maxChars);

    if (isGroup && !isRatingEnabled(bot.id, chatJid)) {
      return api.reply(
        message,
        '⭐ Рейтинг в этой группе выключен. Генерация недоступна.'
      );
    }

    const current = isGroup ? getPoints(bot.id, chatJid, senderJid) : 1000;

    if (current !== null && current < cost) {
      return api.reply(
        message,
        `Недостаточно баллов. Нужно ${cost}, у тебя ${current}.`
      );
    }

    await api.reply(message, `🎨 Рисую: «${cleanPrompt}»...`);

    // Groq собирает подробный английский промпт (внутренний, в чат не шлётся)
    const enPrompt =
      (await enhanceImagePrompt(cleanPrompt)) ||
      (await translateToEnglish(cleanPrompt)) ||
      cleanPrompt;

    console.log('[imagegen] промпт (Groq):', enPrompt);

    let result;

    try {
      result = await genGemini(enPrompt);
    } catch (error) {
      console.log('[imagegen] ошибка:', error.message);

      return api.reply(
        message,
        `❌ Не удалось сгенерировать: ${error.message}`
      );
    }

    if (isGroup) {
      addPoints(bot.id, chatJid, senderJid, -cost);
      countImage(bot.id, chatJid, senderJid);
    }

    await sock.sendMessage(chatJid, {
      image: result.buffer,
      caption:
        `🎨 «${cleanPrompt}»\n` +
        `⚙️ Промпт: Groq | Картинка: ${result.engine} (−${cost} баллов)`
    });
  }
};