import { config } from './config.js';

export async function classifyCommand(text, commandList, provider) {
  const systemPrompt =
    'Ты — модуль понимания команд бота Миранда.\n' +
    'Ниже список команд бота в формате: «команда — описание».\n' +
    'Верни команду ТОЛЬКО если пользователь ЯВНО просит действие из списка ' +
    '(закрыть/открыть группу, дать ссылку, выдать варн, создать лот и т.п.).\n' +
    'Верни ОДНУ строку: команда + аргументы, взятые ИЗ СООБЩЕНИЯ пользователя.\n' +
    'НЕ копируй описание команды из списка. Сохраняй аргументы дословно, ' +
    'включая единицы времени (минут, часов, дней).\n' +
    'Если это приветствие, small talk, вопросы «как дела», «что нового», ' +
    '«кто ты», благодарности или просто разговор — верни NONE.\n' +
    'Если подходящей команды нет — верни NONE.';

  const userPrompt =
    `Команды:\n${commandList}\n\n` +
    'Пример 1.\n' +
    'Сообщение пользователя: Миранда закрой группу на 5 минут\n' +
    'Ответ: закрыть на 5 минут\n\n' +
    'Пример 2.\n' +
    'Сообщение пользователя: задай правила: не спамить, не оскорблять\n' +
    'Ответ: правила задать не спамить, не оскорблять\n\n' +
    'Пример 3.\n' +
    'Сообщение пользователя: Миранда дай ссылку на группу на полчаса\n' +
    'Ответ: ссылка на 30 минут\n\n' +
    'Пример 4.\n' +
    'Сообщение пользователя: Миранда привет, что нового\n' +
    'Ответ: NONE\n\n' +
    'Пример 5.\n' +
    'Сообщение пользователя: как у тебя дела?\n' +
    'Ответ: NONE\n\n' +
    'Пример 6.\n' +
    'Сообщение пользователя: Миранда нарисуй лисицу в неоне\n' +
    'Ответ: картинка лисицу в неоне\n\n' +
    `Сообщение пользователя: ${text}\nОтвет:`;

  try {
    if (provider === 'gemini' && config.geminiApiKey) {
      return await callGemini(`${systemPrompt}\n\n${userPrompt}`);
    }

    if (provider === 'groq' && config.groqApiKey) {
      return await callGroq(systemPrompt, userPrompt);
    }

    if (config.groqApiKey) {
      return await callGroq(systemPrompt, userPrompt);
    }

    if (config.geminiApiKey) {
      return await callGemini(`${systemPrompt}\n\n${userPrompt}`);
    }

    return null;
  } catch (error) {
    console.error('[nlu] Ошибка ИИ:', error.message);
    return null;
  }
}

async function callGroq(systemPrompt, userPrompt) {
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
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ],
        temperature: 0,
        max_tokens: 60
      })
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Groq ${res.status}: ${errText.slice(0, 200)}`);
  }

  const data = await res.json();

  return (data.choices?.[0]?.message?.content || '').trim();
}

async function callGemini(prompt) {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${config.geminiApiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }]
      })
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini ${res.status}: ${errText.slice(0, 200)}`);
  }

  const data = await res.json();

  return (
    data.candidates?.[0]?.content?.parts?.[0]?.text || ''
  ).trim();
}

// Перевод промптов для генераторов картинок
export async function translateToEnglish(text) {
  if (!/[а-яё]/i.test(text)) return text;

  try {
    if (config.groqApiKey) {
      return await callGroq(
        'Ты — переводчик. Переведи текст на английский и верни ТОЛЬКО перевод, без комментариев.',
        text
      );
    }

    if (config.geminiApiKey) {
      return await callGemini(
        `Переведи на английский и верни только перевод:\n${text}`
      );
    }

    return null;
  } catch {
    return null;
  }
}

// Внутренний промпт-инженер для генерации картинок (в чат не шлётся)
export async function enhanceImagePrompt(text) {
  const system =
    'Ты — промпт-инженер для нейросетевой генерации изображений. ' +
    'Из описания пользователя составь ОДИН подробный английский промпт для text-to-image модели. ' +
    'Обязательно сохрани указанный стиль (pixel art, anime, фото и т.п.), субъект, позу, место, время суток, освещение и настроение. ' +
    'Добавь уместные детали: композиция, цвета, атмосфера, качество. ' +
    'Верни ТОЛЬКО английский промпт, без комментариев.';

  try {
    if (config.groqApiKey) {
      return await callGroq(system, text);
    }

    if (config.geminiApiKey) {
      return await callGemini(`${system}\n\n${text}`);
    }

    return null;
  } catch {
    return null;
  }
}