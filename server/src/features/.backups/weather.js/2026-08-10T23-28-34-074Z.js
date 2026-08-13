import { config } from '../config.js';

const WMO = {
  0: ['ясно', '☀️'],
  1: ['в основном ясно', '🌤'],
  2: ['переменная облачность', '⛅'],
  3: ['пасмурно', '☁️'],
  45: ['туман', '🌫'],
  48: ['изморозь', '🌫'],
  51: ['лёгкая морось', '🌦'],
  53: ['морось', '🌦'],
  55: ['сильная морось', '🌧'],
  61: ['небольшой дождь', '🌧'],
  63: ['дождь', '🌧'],
  65: ['сильный дождь', '🌧'],
  66: ['ледяной дождь', '🌧'],
  67: ['сильный ледяной дождь', '🌧'],
  71: ['небольшой снег', '🌨'],
  73: ['снег', '❄️'],
  75: ['сильный снег', '❄️'],
  77: ['снежные зёрна', '❄️'],
  80: ['небольшой ливень', '🌧'],
  81: ['ливень', '🌧'],
  82: ['сильный ливень', '⛈'],
  85: ['снегопад', '❄️'],
  86: ['сильный снегопад', '❄️'],
  95: ['гроза', '⛈'],
  96: ['гроза с градом', '⛈'],
  99: ['сильная гроза с градом', '⛈']
};

// Приводит «в Аксае» → «Аксай»
async function extractCity(text) {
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
                'Извлеки название города из сообщения и верни его в именительном падеже. Только название, без комментариев. Если город не упомянут — верни NONE.'
            },
            { role: 'user', content: text }
          ],
          temperature: 0,
          max_tokens: 20
        })
      }
    );

    if (!res.ok) return null;

    const data = await res.json();
    const out = (data.choices?.[0]?.message?.content || '').trim();

    if (!out || /NONE/i.test(out)) return null;

    return out;
  } catch {
    return null;
  }
}

export default {
  id: 'weather',
  name: 'Погода',
  description:
    'Точная погода по городу: «погода», «погода Москва», «какая погода в Аксае». Город по умолчанию — в настройках.',
  category: 'Инфо',
  defaultEnabled: true,

  settingsSchema: [
    {
      key: 'defaultCity',
      type: 'text',
      label: 'Город по умолчанию (если не указан)',
      default: 'Аксай'
    }
  ],

  menu: [
    { cmd: 'погода', desc: 'погода в городе по умолчанию', admin: false },
    { cmd: 'погода <город>', desc: 'погода в любом городе', admin: false }
  ],

  async execute(ctx) {
    const { bot, message, command, args, text, api, settings } = ctx;

    if (command !== 'погода') return;

    const city =
      (await extractCity(text || '')) ||
      args.join(' ').trim() ||
      settings.defaultCity ||
      'Аксай';

    try {
      // 1) Геокодинг: название → координаты
      const geoRes = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
          city
        )}&language=ru&count=1`
      );

      if (!geoRes.ok) throw new Error(`геокодинг HTTP ${geoRes.status}`);

      const geo = await geoRes.json();
      const place = geo.results?.[0];

      if (!place) {
        return api.reply(
          message,
          `🌍 Не нашла город «${city}». Проверь название или скажи просто: погода.`
        );
      }

      // 2) Прогноз (Open-Meteo, лучшие модели)
      const wxRes = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}` +
          `&longitude=${place.longitude}` +
          `&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m` +
          `&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max` +
          `&timezone=auto&forecast_days=1`
      );

      if (!wxRes.ok) throw new Error(`прогноз HTTP ${wxRes.status}`);

      const wx = await wxRes.json();
      const cur = wx.current;
      const daily = wx.daily;

      const [desc, emoji] = WMO[cur.weather_code] || ['погода', '🌡'];

      const where =
        place.name + (place.admin1 ? `, ${place.admin1}` : '');

      await api.reply(
        message,
        `${emoji} *Погода — ${where}:*\n` +
          `🌡 Сейчас: *${Math.round(cur.temperature_2m)}°* ` +
          `(ощущается как ${Math.round(cur.apparent_temperature)}°)\n` +
          `📝 ${desc}\n` +
          `💧 Влажность: ${cur.relative_humidity_2m}%\n` +
          `💨 Ветер: ${Math.round(cur.wind_speed_10m)} км/ч\n` +
          `⬆️ Макс: ${Math.round(daily.temperature_2m_max[0])}°  ` +
          `⬇️ Мин: ${Math.round(daily.temperature_2m_min[0])}°\n` +
          `☔ Вероятность осадков: ${
            daily.precipitation_probability_max?.[0] ?? 0
          }%`
      );
    } catch (error) {
      await api.reply(
        message,
        `❌ Не удалось получить погоду: ${error.message}`
      );
    }
  }
};