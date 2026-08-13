import { features } from './features/loader.js';
import { getFeatureSettings } from './whatsapp.js';

export function creatorCardText(bot) {
  const feature = features.get('creator');
  const settings = feature ? getFeatureSettings(feature, bot) : {};

  const lines = ['👤 *Создатель бота*'];

  if (settings.name) lines.push(`Имя: *${settings.name}*`);

  if (settings.contacts) {
    for (const line of String(settings.contacts).split('\n')) {
      if (line.trim()) lines.push(`🔗 ${line.trim()}`);
    }
  }

  if (!settings.name && !settings.contacts) {
    lines.push('Контакты не заполнены (панель → Функции → Создатель).');
  }

  return lines.join('\n');
}