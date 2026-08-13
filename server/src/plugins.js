import { getData, updateData } from './storage.js';

const DEFAULTS = {
  antiDelete: false,        // антиудаление с пометкой
  antiDeleteNotify: false,  // слать тебе в ЛС удалённое
  unread: false,           // нечиталка (скрыть синие галки и «прослушано»)
  notyping: false,         // неписалка (не показывать «печатает/записывает»)
  hideOnline: false,       // скрыть «в сети»
  hideForwarded: true,    // убирать пометку «переслано» при отправке
  trigger: false,          // любое сообщение в группе тегает всех
  antiViewOnce: false,     // просмотр одноразовых сообщений без ограничений
  editHistory: false,      // показывать исходный текст правок
};

export function getPlugins(botId) {
  return { ...DEFAULTS, ...(getData().plugins?.[botId] || {}) };
}

export function setPlugins(botId, patch) {
  return updateData((d) => {
    d.plugins = d.plugins || {};
    d.plugins[botId] = { ...DEFAULTS, ...(d.plugins[botId] || {}), ...patch };
  }).plugins[botId];
}

export async function applyPlugins(sock, botId) {
  const p = getPlugins(botId);

  // Нечиталка: трогаем квитанции ТОЛЬКО если плагин включён
  if (p.unread) {
    try {
      if (typeof sock.updateReadReceiptsPrivacy === 'function') {
        await sock.updateReadReceiptsPrivacy(false);
      }
    } catch (e) {
      console.log('[plugins] readReceipts:', e.message);
    }
  }

  // Скрыть «в сети»: только если включено
  if (p.hideOnline) {
    try {
      if (typeof sock.updateOnlinePrivacy === 'function') {
        await sock.updateOnlinePrivacy('none');
      }
    } catch (e) {
      console.log('[plugins] onlinePrivacy:', e.message);
    }

    try {
      await sock.sendPresenceUpdate('unavailable');
    } catch {}
  }
}