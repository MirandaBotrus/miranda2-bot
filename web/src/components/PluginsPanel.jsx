import { useCallback, useEffect, useState } from 'react';

import { api } from '../api.js';

const ITEMS = [
  {
    key: 'antiDelete',
    label: '🚫 Антиудаление',
    desc: 'Сохранять удалённые сообщения с пометкой'
  },
  {
    key: 'antiDeleteNotify',
    label: '📨 Уведомление об удалении',
    desc: 'Присылать тебе в ЛС текст удалённого'
  },
  {
    key: 'unread',
    label: '🙈 Нечиталка',
    desc: 'Скрыть синие галки и «прослушано»'
  },
  {
    key: 'notyping',
    label: '✍️ Неписалка',
    desc: 'Не показывать «печатает…» при отправке из веб-клиента'
  },
  {
    key: 'hideOnline',
    label: '👻 Скрыть онлайн',
    desc: 'Не показывать «в сети»'
  },
  {
    key: 'hideForwarded',
    label: '↪ Без «переслано»',
    desc: 'Убирать пометку пересылки при отправке'
  }
];

export default function PluginsPanel({ refresh }) {
  const [plugins, setPlugins] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    try {
      const data = await api('/api/plugins');
      setPlugins(data.plugins || {});
    } catch (e) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [refresh, load]);

  async function toggle(key) {
    const next = { ...plugins, [key]: !plugins[key] };

    setPlugins(next);

    try {
      await api('/api/plugins', {
        method: 'POST',
        body: { [key]: next[key] }
      });

      const item = ITEMS.find((i) => i.key === key);

      setNotice(`«${item?.label}» → ${next[key] ? 'ВКЛ' : 'ВЫКЛ'}`);
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <section className="panel">
      <div className="card">
        <strong>🧩 Плагины</strong>
        <p className="muted">
          Юзербот‑фишки подключённого аккаунта. Приватность применяется
          при следующем подключении (или сразу).
        </p>
      </div>

      {error ? <p className="error">{error}</p> : null}
      {notice ? <p className="muted">{notice}</p> : null}

      {!plugins ? null : (
        <div className="card">
          {ITEMS.map((it) => (
            <div className="feature-item" key={it.key}>
              <div>
                <strong>{it.label}</strong>
                <p className="muted">{it.desc}</p>
              </div>

              <label className="switch">
                <input
                  type="checkbox"
                  checked={Boolean(plugins[it.key])}
                  onChange={() => toggle(it.key)}
                />
                <span>Вкл</span>
              </label>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}