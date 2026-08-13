import { useCallback, useEffect, useState } from 'react';

import { api } from '../api.js';

export default function BotSelfPanel({ refresh }) {
  const [bots, setBots] = useState([]);
  const [sel, setSel] = useState('');
  const [name, setName] = useState('');
  const [minutes, setMinutes] = useState('60');
  const [debug, setDebug] = useState(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const d = await api('/api/bots');
      setBots(d.bots || []);
      setError('');
    } catch (e) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [refresh, load]);

  useEffect(() => {
    if (!sel) return;

    api(`/api/bot/${sel}/debug`)
      .then((d) => setDebug(d.debug || null))
      .catch(() => setDebug(null));
  }, [sel, refresh]);

  async function applyName() {
    try {
      await api(`/api/bot/${sel}/name`, {
        method: 'POST',
        body: { name }
      });
      setNotice('✅ Имя обновлено.');
      load();
    } catch (e) {
      setError(e.message);
    }
  }

  function onFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();

    reader.onload = async () => {
      const base64 = String(reader.result).split(',')[1];

      try {
        await api(`/api/bot/${sel}/avatar`, {
          method: 'POST',
          body: { image: base64 }
        });
        setNotice('✅ Аватар обновлён.');
      } catch (e) {
        setError(e.message);
      }
    };

    reader.readAsDataURL(file);
  }

  async function setDebugMode(off) {
    try {
      await api(`/api/bot/${sel}/debug`, {
        method: 'POST',
        body: off ? { off: true } : { minutes: Number(minutes) || 60 }
      });

      const d = await api(`/api/bot/${sel}/debug`);
      setDebug(d.debug || null);
      setNotice(off ? 'Отладка выключена.' : 'Отладка включена.');
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <section className="panel">
      <div className="card">
        <strong>🤖 Управление ботом</strong>
        <p className="muted">Имя, аватар и режим отладки.</p>

        <select
          onChange={(e) => setSel(e.target.value)}
          value={sel}
        >
          <option value="">— выбери бота —</option>
          {bots.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name} · {b.phone || 'не подключен'}
            </option>
          ))}
        </select>
      </div>

      {error ? <p className="error">{error}</p> : null}
      {notice ? <p className="muted">{notice}</p> : null}

      {!sel ? null : (
        <>
          <div className="card bot-settings">
            <strong>✏️ Имя бота</strong>

            <label>
              Новое имя
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Миранда"
              />
            </label>

            <div className="row">
              <button onClick={applyName}>Сменить имя</button>
            </div>
          </div>

          <div className="card bot-settings">
            <strong>🖼 Аватар бота</strong>

            <label>
              Картинка (jpg/png)
              <input type="file" accept="image/*" onChange={onFile} />
            </label>
          </div>

          <div className="card bot-settings">
            <strong>🛠 Отладка</strong>

            <p className="muted">
              {debug
                ? debug.until
                  ? `Активна до ${new Date(debug.until).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}. Бот слушает только создателя.`
                  : 'Активна без таймера. Бот слушает только создателя.'
                : 'Выключена — бот слушает всех.'}
            </p>

            <label>
              Длительность (минут)
              <input
                type="number"
                value={minutes}
                onChange={(e) => setMinutes(e.target.value)}
              />
            </label>

            <div className="row">
              <button onClick={() => setDebugMode(false)}>
                Включить отладку
              </button>
              <button className="danger" onClick={() => setDebugMode(true)}>
                Выключить
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}