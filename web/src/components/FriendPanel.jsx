import { useCallback, useEffect, useState } from 'react';

import { api } from '../api.js';

const statusLabels = {
  connected: 'Подключен',
  qr: 'QR',
  connecting: 'Подключение...',
  disconnected: 'Отключен'
};

export default function FriendPanel({ refresh }) {
  const [bots, setBots] = useState([]);
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const data = await api('/api/friend/bots');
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
      await api('/api/friend/bots', {
        method: 'POST',
        body: {
          name: name || 'Мой бот'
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
      await api(`/api/friend/bots/${id}/connect`, {
        method: 'POST'
      });

      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function logout(id) {
    try {
      await api(`/api/friend/bots/${id}/logout`, {
        method: 'POST'
      });

      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function remove(id) {
    if (!window.confirm('Удалить бота?')) return;

    try {
      await api(`/api/friend/bots/${id}`, {
        method: 'DELETE'
      });

      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <section className="panel">
      <div className="card muted">
        Это интерфейс друга. Интерфейс создателя недоступен.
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
            Пока нет ботов. Создай бота и подключи WhatsApp по QR.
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
                {bot.phone ? bot.phone : 'Не подключен'}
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
            </article>
          ))
        )}
      </div>
    </section>
  );
}