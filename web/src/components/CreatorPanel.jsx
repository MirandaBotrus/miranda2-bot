import { useCallback, useEffect, useState } from 'react';

import { api } from '../api.js';
import BotSettings from './BotSettings.jsx';
import BotFeatureSettings from './BotFeatureSettings.jsx';

const statusLabels = {
  connected: 'Подключен',
  qr: 'QR',
  connecting: 'Подключение...',
  disconnected: 'Отключен'
};

export default function CreatorPanel({ refresh }) {
  const [bots, setBots] = useState([]);
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const data = await api('/api/bots');
      setBots(data.bots || []);
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [refresh, load]);

  async function createBot(event) {
    event.preventDefault();

    try {
      await api('/api/bots', {
        method: 'POST',
        body: {
          name: name || 'Бот'
        }
      });

      setName('');
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function connect(id) {
    try {
      await api(`/api/bots/${id}/connect`, { method: 'POST' });
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function logout(id) {
    try {
      await api(`/api/bots/${id}/logout`, { method: 'POST' });
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function remove(id) {
    if (!window.confirm('Удалить бота и его сессию?')) return;

    try {
      await api(`/api/bots/${id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <section className="panel">
	      <div className="card row space-between">
        <div>
          <strong>📢 Рекламная страница</strong>
          <p className="muted">
            Публичная страница бота с кнопкой заявки на пробный период.
          </p>
        </div>

        <div className="row" style={{ marginTop: 0 }}>
          <button
            onClick={() => {
              const link = `${window.location.origin}/promo`;
              navigator.clipboard?.writeText(link);
              window.open(link, '_blank');
            }}
          >
            Создать и открыть ссылку
          </button>
        </div>
      </div>
      <form className="card row" onSubmit={createBot}>
        <input
          placeholder="Имя бота"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />

        <button>Создать бота</button>
      </form>

      {error ? <p className="error">{error}</p> : null}

      <div className="grid cols-2">
        {bots.length === 0 ? (
          <div className="card muted">
            Пока нет ботов. Создай первого бота и подключи WhatsApp по QR.
          </div>
        ) : (
          bots.map((bot) => (
            <article className="card" key={bot.id}>
              <div className="row space-between">
                <h3>{bot.name}</h3>
                <span className={`badge ${bot.status}`}>
                  {statusLabels[bot.status] || bot.status}
                </span>
              </div>

              <p className="muted">
                {bot.ownerType === 'friend'
                  ? 'Бот друга'
                  : 'Бот создателя'}
                {bot.phone ? ` • ${bot.phone}` : ''}
              </p>

              {bot.status === 'qr' && bot.qr ? (
                <img
                  className="qr"
                  src={bot.qr}
                  alt="QR для подключения WhatsApp"
                />
              ) : null}

              <div className="row">
                {bot.status === 'connected' ? (
                  <button onClick={() => logout(bot.id)}>
                    Отключить
                  </button>
                ) : (
                  <button onClick={() => connect(bot.id)}>
                    Подключить
                  </button>
                )}

                <button className="danger" onClick={() => remove(bot.id)}>
                  Удалить
                </button>
              </div>

              <details>
                <summary>Настройки бота</summary>
                <BotSettings botId={bot.id} />
              </details>

                            <details>
                <summary>Настройки функций</summary>
                <BotFeatureSettings botId={bot.id} refresh={refresh} />
              </details>
            </article>
          ))
        )}
      </div>
    </section>
  );
}