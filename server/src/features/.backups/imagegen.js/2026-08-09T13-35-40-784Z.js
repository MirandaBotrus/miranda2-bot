import { isRatingEnabled, getPoints, addPoints } from '../ratingStore.js';
import { countImage } from '../pointsStore.js';
import { enhanceImagePrompt, translateToEnglish } from '../nlp.js';
import { config } from '../config.js';

// ---------- Eden AI — единственный генератор ----------
async function genEden(prompt) {
  if (!config.edenApiKey) {
    throw new Error('EDEN_API_KEY не настроен (строка в start-server.bat)');
  }

  const res = await fetch('https://api.edenai.run/v3/images/generations', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.edenApiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: 'google/gemini-2.5-flash-image',
      prompt,
      size: '1024x1024',
      n: 1
    })
  });

  if (!res.ok) {
    const t = await res.text();
    throw new Error(`Eden HTTP ${res.status}: ${t.slice(0, 200)}`);
  }

  const data = await res.json();
  const image = data.data?.[0];

  if (!image) throw new Error('Eden: нет изображения в ответе');

  if (image.b64_json) {
    return {
      buffer: Buffer.from(image.b64_json, 'base64'),
      provider: data.provider || 'ai'
    };
  }

  if (image.url) {
    const imgRes = await fetch(image.url, {
      signal: AbortSignal.timeout(60000)
    });

    if (!imgRes.ok) throw new Error(`Eden image HTTP ${imgRes.status}`);

    return {
      buffer: Buffer.from(await imgRes.arrayBuffer()),
      provider: data.provider || 'ai'
    };
  }

  throw new Error('Eden: нет ни url, ни base64');
}

export default {
  id: 'imagegen',
  name: 'Генерация картинок',
  description: 'Картинки за баллы: промпт собирает Groq, рисует Eden AI.',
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
      result = await genEden(enPrompt);
    } catch (error) {
      console.log('[imagegen] Eden ошибка:', error.message);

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
        `⚙️ Промпт: Groq | Картинка: Eden/${result.provider} (−${cost} баллов)`
    });
  }
};