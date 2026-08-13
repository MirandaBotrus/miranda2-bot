import { isRatingEnabled, getPoints, addPoints } from '../ratingStore.js';
import { countImage } from '../pointsStore.js';
import { translateToEnglish, enhanceImagePrompt } from '../nlp.js';
import { config } from '../config.js';

// ---------- Pollinations (flux / turbo) ----------
async function genPollinations(prompt, model) {
  const url =
    `https://image.pollinations.ai/prompt/${encodeURIComponent(
      prompt
    )}?width=512&height=512&nologo=true&model=${model}`;

  const res = await fetch(url, {
    signal: AbortSignal.timeout(120000),
    headers: { 'User-Agent': 'MirandaBot' }
  });

  if (!res.ok) throw new Error(`Pollinations HTTP ${res.status}`);

  const type = res.headers.get('content-type') || '';
  if (!type.startsWith('image')) {
    throw new Error('Pollinations: ответ не картинка');
  }

  return { buffer: Buffer.from(await res.arrayBuffer()), engine: model };
}

// ---------- AI Horde (Stable Diffusion) ----------
async function genHorde(prompt) {
  const createRes = await fetch(
    'https://aihorde.net/api/v2/generate/async',
    {
      method: 'POST',
      headers: { apikey: '0000000000', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt,
        params: { width: 512, height: 512, steps: 20 },
        models: ['stable_diffusion']
      })
    }
  );

  if (!createRes.ok) throw new Error(`Horde HTTP ${createRes.status}`);

  const { id } = await createRes.json();
  const deadline = Date.now() + 150000;

  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 5000));

    const check = await fetch(
      `https://aihorde.net/api/v2/generate/check/${id}`
    );

    if (!check.ok) continue;

    const st = await check.json();
    if (st.faulted) throw new Error('Horde: генерация сорвалась');
    if (st.done) break;
  }

  const status = await fetch(
    `https://aihorde.net/api/v2/generate/status/${id}`
  );

  if (!status.ok) throw new Error(`Horde status HTTP ${status.status}`);

  const data = await status.json();
  const gen = data.generations?.[0];
  if (!gen?.img) throw new Error('Horde: нет картинки');

  let buffer;

  if (gen.img.startsWith('http')) {
    const imgRes = await fetch(gen.img, {
      signal: AbortSignal.timeout(60000)
    });

    if (!imgRes.ok) throw new Error(`Horde image HTTP ${imgRes.status}`);

    buffer = Buffer.from(await imgRes.arrayBuffer());
  } else {
    buffer = Buffer.from(gen.img, 'base64');
  }

  return { buffer, engine: 'horde' };
}

// ---------- Eden AI ----------
async function genEden(prompt) {
  if (!config.edenApiKey) {
    throw new Error('EDEN_API_KEY не настроен');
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
    const errText = await res.text();
    throw new Error(`Eden HTTP ${res.status}: ${errText.slice(0, 200)}`);
  }

  const data = await res.json();
  const image = data.data?.[0];
  if (!image) throw new Error('Eden: нет изображения в ответе');

  let buffer;

  if (image.b64_json) {
    buffer = Buffer.from(image.b64_json, 'base64');
  } else if (image.url) {
    const imgRes = await fetch(image.url, {
      signal: AbortSignal.timeout(60000)
    });

    if (!imgRes.ok) throw new Error(`Eden image HTTP ${imgRes.status}`);

    buffer = Buffer.from(await imgRes.arrayBuffer());
  } else {
    throw new Error('Eden: нет ни url, ни base64');
  }

  return { buffer, engine: `eden/${data.provider || 'unknown'}` };
}

export default {
  id: 'imagegen',
  name: 'Генерация картинок',
  description:
    'Картинки по описанию за баллы. Движки: auto, flux, turbo, horde, eden. Внутренний промпт-инженер.',
  category: 'Рейтинг',
  defaultEnabled: true,

  settingsSchema: [
    { key: 'cost', type: 'number', label: 'Стоимость генерации (баллов)', default: 50 },
    { key: 'maxChars', type: 'number', label: 'Максимальная длина промпта', default: 300 },
    {
      key: 'engine',
      type: 'select',
      options: [
        { value: 'auto', label: 'Авто (Pollinations + Horde)' },
        { value: 'flux', label: 'Flux (качество)' },
        { value: 'turbo', label: 'Turbo (быстрый)' },
        { value: 'horde', label: 'Horde (Stable Diffusion)' },
        { value: 'eden', label: 'Eden AI (Gemini/GPT-Image/SD)' }
      ],
      label: 'Движок генерации',
      default: 'auto'
    }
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
    const engine = settings.engine || 'auto';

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

    // Внутренний промпт-инженер (в чат не шлётся)
    const enPrompt =
      (await enhanceImagePrompt(cleanPrompt)) ||
      (await translateToEnglish(cleanPrompt)) ||
      cleanPrompt;

    console.log('[imagegen] внутренний промпт:', enPrompt);

    let result = null;

    try {
      if (engine === 'horde') {
        result = await genHorde(enPrompt);
      } else if (engine === 'turbo') {
        result = await genPollinations(enPrompt, 'turbo');
      } else if (engine === 'flux') {
        result = await genPollinations(enPrompt, 'flux');
      } else if (engine === 'eden') {
        result = await genEden(enPrompt);
      } else {
        const pick = Math.random() < 0.5 ? 'flux' : 'turbo';

        try {
          result = await genPollinations(enPrompt, pick);
        } catch {
          result = await genHorde(enPrompt);
        }
      }
    } catch (error) {
      const direct =
        `https://image.pollinations.ai/prompt/${encodeURIComponent(
          enPrompt
        )}?width=512&height=512&nologo=true`;

      return api.reply(
        message,
        `❌ Не удалось сгенерировать (${error.message}).\nПрямая ссылка: ${direct}`
      );
    }

    if (isGroup) {
      addPoints(bot.id, chatJid, senderJid, -cost);
      countImage(bot.id, chatJid, senderJid);
    }

    await sock.sendMessage(chatJid, {
      image: result.buffer,
      caption: `🎨 «${cleanPrompt}»\n⚙️ Движок: ${result.engine} (−${cost} баллов)`
    });
  }
};