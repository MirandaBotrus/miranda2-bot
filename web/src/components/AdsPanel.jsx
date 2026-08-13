import { useCallback, useEffect, useState } from 'react';

import { api } from '../api.js';

export default function AdsPanel({ refresh }) {
  const [ads, setAds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState({
    text: '',
    link: '',
    active: true
  });

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const data = await api('/api/ads');
      setAds(data.ads || []);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [refresh, load]);

  async function addAd() {
    if (!form.text.trim()) {
      setError('Текст рекламы обязателен.');
      return;
    }

    try {
      await api('/api/ads', {
        method: 'POST',
        body: {
          text: form.text,
          link: form.link || '',
          active: form.active
        }
      });

      setNotice('✅ Реклама добавлена.');
      setForm({ text: '', link: '', active: true });
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function toggleAd(id, active) {
    try {
      await api(`/api/ads/${id}`, {
        method: 'PATCH',
        body: { active }
      });

      setNotice(`Реклама ${active ? 'включена' : 'выключена'}.`);
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function deleteAd(id) {
    if (!confirm('Удалить эту рекламу?')) return;

    try {
      await api(`/api/ads/${id}`, { method: 'DELETE' });
      setNotice('❌ Реклама удалена.');
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <section className="panel">
      <div className="card">
        <strong>📢 Реклама</strong>
        <p className="muted">
          Добавляй рекламные сообщения, которые бот будет показывать пользователям.
        </p>
      </div>

      {error ? <p className="error">{error}</p> : null}
      {notice ? <p className="muted">{notice}</p> : null}

      <div className="card">
        <strong>➕ Новая реклама</strong>

        <label>
          Текст рекламы
          <textarea
            value={form.text}
            onChange={(e) => setForm({ ...form, text: e.target.value })}
            placeholder="🎉 Специальное предложение! Переходи по ссылке..."
            rows={3}
          />
        </label>

        <label>
          Ссылка (необязательно)
          <input
            type="url"
            value={form.link}
            onChange={(e) => setForm({ ...form, link: e.target.value })}
            placeholder="https://example.com"
          />
        </label>

        <div className="row">
          <label className="switch">
            <input
              type="checkbox"
              checked={form.active}
              onChange={(e) => setForm({ ...form, active: e.target.checked })}
            />
            <span>Активна</span>
          </label>
        </div>

        <div className="row">
          <button onClick={addAd}>Добавить</button>
        </div>
      </div>

      {loading ? (
        <div className="card muted">Загрузка...</div>
      ) : ads.length === 0 ? (
        <div className="card muted">Рекламы пока нет.</div>
      ) : (
        ads.map((ad) => (
          <div className="card" key={ad.id}>
            <div className="row space-between">
              <strong>{ad.text.slice(0, 50)}...</strong>
              <span className={ad.active ? 'success' : 'muted'}>
                {ad.active ? '✅ Активна' : '⏸ Выключена'}
              </span>
            </div>

            <p className="muted">{ad.text}</p>

            {ad.link ? (
              <p className="muted">
                🔗{' '}
                <a href={ad.link} target="_blank" rel="noopener noreferrer">
                  {ad.link}
                </a>
              </p>
            ) : null}

            <div className="row">
              <button onClick={() => toggleAd(ad.id, !ad.active)}>
                {ad.active ? 'Выключить' : 'Включить'}
              </button>
              <button className="danger" onClick={() => deleteAd(ad.id)}>
                Удалить
              </button>
            </div>
          </div>
        ))
      )}
    </section>
  );
}