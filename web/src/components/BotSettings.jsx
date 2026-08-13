import { useEffect, useState } from 'react';

import { api } from '../api.js';

export default function BotSettings({ botId }) {
  const [settings, setSettings] = useState(null);
  const [groupWhitelistText, setGroupWhitelistText] = useState('');
  const [userWhitelistText, setUserWhitelistText] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const data = await api(`/api/bots/${botId}/settings`);
        setSettings(data.settings);
        setGroupWhitelistText(
          (data.settings.groupWhitelist || []).join('\n')
        );
        setUserWhitelistText(
          (data.settings.userWhitelist || []).join('\n')
        );
      } catch (err) {
        setError(err.message);
      }
    })();
  }, [botId]);

  if (!settings) {
    return <p className="muted">Загрузка настроек...</p>;
  }

  function set(key, value) {
    setSaved(false);
    setSettings((current) => ({ ...current, [key]: value }));
  }

  async function save(event) {
    event.preventDefault();
    setError('');
    setSaved(false);

    try {
      const payload = {
        ...settings,
        groupWhitelist: groupWhitelistText
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean),
        userWhitelist: userWhitelistText
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean)
      };

      const data = await api(`/api/bots/${botId}/settings`, {
        method: 'PATCH',
        body: payload
      });

      setSettings(data.settings);
      setSaved(true);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <form className="bot-settings" onSubmit={save}>
      <div className="grid cols-2">
        <label>
          Префикс команд
          <input
            value={settings.prefix}
            maxLength={5}
            onChange={(event) => set('prefix', event.target.value)}
          />
        </label>

        <label className="switch">
          <input
            type="checkbox"
            checked={settings.autoConnect}
            onChange={(event) => set('autoConnect', event.target.checked)}
          />
          <span>Автоподключение при старте сервера</span>
        </label>

        <label>
          Поведение в группах
          <select
            value={settings.groupPolicy}
            onChange={(event) => set('groupPolicy', event.target.value)}
          >
            <option value="all">Отвечать во всех группах</option>
            <option value="whitelist">Только в группах из белого списка</option>
            <option value="disabled">Не отвечать в группах</option>
          </select>
        </label>

        <label>
          Кто может писать в личку
          <select
            value={settings.userPolicy}
            onChange={(event) => set('userPolicy', event.target.value)}
          >
            <option value="all">Все</option>
            <option value="whitelist">Только белый список</option>
          </select>
        </label>
      </div>

      <label>
        Белый список групп (один JID на строку; узнать JID можно командой
        chatinfo)
        <textarea
          rows={3}
          value={groupWhitelistText}
          onChange={(event) => {
            setSaved(false);
            setGroupWhitelistText(event.target.value);
          }}
        />
      </label>

      <label>
        Белый список пользователей (один номер на строку, цифры)
        <textarea
          rows={3}
          value={userWhitelistText}
          onChange={(event) => {
            setSaved(false);
            setUserWhitelistText(event.target.value);
          }}
        />
      </label>

      <div className="row">
        <button>Сохранить настройки</button>
        {saved ? <span className="muted">Сохранено ✓</span> : null}
      </div>

      {error ? <p className="error">{error}</p> : null}
    </form>
  );
}