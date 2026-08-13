import { isRatingEnabled, getPoints, addPoints } from '../ratingStore.js';
import { countImage } from '../pointsStore.js';
import { enhanceImagePrompt, translateToEnglish } from '../nlp.js';
import { config } from '../config.js';

// ---------- Google Gemini / Imagen — единственный генератор ----------
async function genGemini(prompt) {
  if (!config.geminiApiKey) {
    throw new Error('GEMINI_API_KEY не настроен');
  }

  // 1) Спрашиваем у Google, какие image-модели доступны на ключе
  let available = [];

  try {
    const listRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${config.geminiApiKey}&pageSize=500`
    );

    if (listRes.ok) {
      const list = await listRes.json();

      available = (list.models || []).map((m) =>
        String(m.name || '').replace(/^models\//, '')
      );
    }
  } catch {}

  const geminiModels = available.filter(
    (n) => n.startsWith('gemini') && /image/i.test(n)
  );

  const imagenModels = available.filter((n) => n.startsWith('imagen'));

  const preferred = [
    'gemini-2.5-flash-image',
    'gemini-2.5-flash-image-preview',
    'gemini-3-pro-image-preview'
  ];

  const tryGemini = [
    ...preferred.filter((p) => geminiModels.includes(p)),
    ...geminiModels.filter((n) => !preferred.includes(n))
  ];

  console.log(
    '[imagegen] доступные image-модели:',
    [...tryGemini, ...imagenModels].join(', ') || 'НЕТ'
  );

  let lastError = null;

  // 2) Gemini-модели (Nano Banana и подобные)
  for (const model of tryGemini) {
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
        lastError = new Error(`${model} HTTP ${res.status}`);
        continue;
      }

      const data = await res.json();
      const parts = data.candidates?.[0]?.content?.parts || [];

      for (const part of parts) {
        const b64 = part.inline_data?.data || part.inlineData?.data;

        if (b64) {
          return { buffer: Buffer.from(b64, 'base64'), engine: model };
        }
      }

      lastError = new Error(`${model}: в ответе нет картинки`);
    } catch (e) {
      lastError = e;
    }
  }

  // 3) Imagen-модели (predict)
  for (const model of imagenModels) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:predict?key=${config.geminiApiKey}`,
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

      if (!res.ok) {
        lastError = new Error(`${model} HTTP ${res.status}`);
        continue;
      }

      const data = await res.json();
      const b64 = data.predictions?.[0]?.bytesBase64Encoded;

      if (b64) {
        return { buffer: Buffer.from(b64, 'base64'), engine: model };
      }

      lastError = new Error(`${model}: нет картинки`);
    } catch (e) {
      lastError = e;
    }
  }

  throw lastError || new Error('Gemini: на ключе нет доступных image-моделей');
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