import { translateToEnglish } from '../nlp.js';

const KNOWN = [
  'Москва', 'Санкт-Петербург', 'Новосибирск', 'Екатеринбург', 'Казань',
  'Нижний Новгород', 'Челябинск', 'Самара', 'Омск', 'Ростов-на-Дону',
  'Уфа', 'Красноярск', 'Воронеж', 'Пермь', 'Волгоград', 'Краснодар',
  'Саратов', 'Тюмень', 'Тольятти', 'Барнаул', 'Ижевск', 'Хабаровск',
  'Ульяновск', 'Иркутск', 'Владивосток', 'Ярославль', 'Махачкала',
  'Томск', 'Оренбург', 'Кемерово', 'Новокузнецк', 'Рязань', 'Астрахань',
  'Пенза', 'Липецк', 'Киров', 'Чебоксары', 'Тула', 'Калининград',
  'Курск', 'Ставрополь', 'Пятигорск', 'Сочи', 'Минеральные Воды',
  'Кисловодск', 'Ессентуки', 'Георгиевск', 'Лермонтов', 'Железноводск'
];

function lev(a, b) {
  const m = a.length;
  const n = b.length;

  if (!m) return n;
  if (!n) return m;

  let prev = Array.from({ length: n + 1 }, (_, i) => i);

  for (let i = 1; i <= m; i++) {
    const cur = [i];

    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(
        prev[j] + 1,
        cur[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }

    prev = cur;
  }

  return prev[n];
}

// Варианты слова без падежных окончаний
function stemVariants(s) {
  const out = [s];

  for (const end of ['е', 'е', 'а', 'и', 'ы', 'о', 'у', 'ю', 'ске', 'ске', 'ой', 'ий', 'ый', 'ая', 'яя']) {
    if (s.endsWith(end) && s.length - end.length >= 3) {
      out.push(s.slice(0, -end.length));
    }
  }

  return out;
}

async function geocode(name, lang) {
  try {
    const res = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
        name
      )}&count=1&language=${lang}&format=json`,
      { signal: AbortSignal.timeout(15000) }
    );

    if (!res.ok) return null;

    const d = await res.json();

    return d.results?.[0] || null;
  } catch {
    return null;
  }
}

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

export default {
  id: 'weather',
  name: 'Погода',
  description:
    'Погода по городу: понимает падежи и опечатки (пятигорске / пятегорск).',
  category: 'Сервис',
  defaultEnabled: true,

  settingsSchema: [],

  menu: [
    { cmd: 'погода <город>', desc: 'показать погоду в городе', admin: false }
  ],

  async execute(ctx) {
    const { message, command, args, api } = ctx;

    if (command !== 'погода') return;

    const city = args
      .join(' ')
      .trim()
      .replace(/^(в|во|для|на)\s+/i, '')
      .replace(/[.,!?;:«»"']+$/g, '')
      .trim();

    if (!city) {
      return api.reply(message, '🌦 Укажи город: погода Пятигорск');
    }

    let place = null;

    // 1) Прямой поиск + варианты без окончаний
    for (const v of stemVariants(city.toLowerCase())) {
      place = await geocode(v, 'ru');
      if (place) break;
    }

    // 2) Исправление/перевод через Groq
    if (!place) {
      try {
        const en = await translateToEnglish(city);

        if (en) {
          place = await geocode(en.split(',')[0].trim(), 'en');
        }
      } catch {}
    }

    // 3) Нечёткий поиск по списку городов (опечатки)
    if (!place) {
      const fuzzy = KNOWN.find(
        (k) => lev(k.toLowerCase(), city.toLowerCase()) <= 2
      );

      if (fuzzy) place = await geocode(fuzzy, 'ru');
    }

    if (!place) {
      return api.reply(
        message,
        `❌ Не нашёл город «${city}». Проверь написание.`
      );
    }

    const url =
      'https://api.open-meteo.com/v1/forecast?' +
      `latitude=${place.latitude}&longitude=${place.longitude}` +
      '&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m' +
      '&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max' +
      '&timezone=auto&forecast_days=1';

    const res = await fetch(url, { signal: AbortSignal.timeout(15000) });

    if (!res.ok) {
      return api.reply(message, '❌ Сервис погоды недоступен.');
    }

    const w = await res.json();
    const c = w.current || {};
    const d = w.daily || {};

    const region = place.admin1 ? `, ${place.admin1}` : '';

    return api.reply(
      message,
      `🌤 Погода — ${place.name}${region}:\n` +
        `🌡 Сейчас: ${Math.round(c.temperature_2m)}° (ощущается как ${Math.round(
          c.apparent_temperature
        )}°)\n` +
        `📝 ${WMO[c.weather_code] || 'нет данных'}\n` +
        `💧 Влажность: ${c.relative_humidity_2m}%\n` +
        `💨 Ветер: ${Math.round(c.wind_speed_10m)} км/ч\n` +
        `⬆️ Макс: ${Math.round(d.temperature_2m_max?.[0])}° ⬇️ Мин: ${Math.round(
          d.temperature_2m_min?.[0]
        )}°\n` +
        `☔ Вероятность осадков: ${d.precipitation_probability_max?.[0] ?? 0}%`
    );
  }
};