import { useCallback, useEffect, useState } from 'react';

import { api } from '../api.js';

export default function PromoEditor() {
  const [headline, setHeadline] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [cta, setCta] = useState('');
  const [featuresText, setFeaturesText] = useState('');
  const [testLink, setTestLink] = useState('');
  const [saved, setSaved] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const data = await api('/api/public/promo');
      const p = data.promo || {};

      setHeadline(p.headline || '');
      setSubtitle(p.subtitle || '');
      setCta(p.cta || '');
      setFeaturesText((p.features || []).join('\n'));
      setTestLink(p.testGroupLink || '');
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function save(event) {
    event.preventDefault();
    setSaved('');

    try {
      await api('/api/promo', {
        method: 'PATCH',
        body: {
          headline,
          subtitle,
          cta,
          testGroupLink: testLink,
          features: featuresText
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean)
        }
      });

      setSaved('Сохранено ✓');
    } catch (err) {
      setError(err.message);
    }
  }

  const link = `${window.location.origin}/promo`;

  return (
    <section className="panel">
      <div className="card row space-between">
        <div>
          <strong>📢 Рекламная страница</strong>
          <p className="muted">Публичная страница бота: {link}</p>
        </div>

        <div className="row" style={{ marginTop: 0 }}>
          <button onClick={() => navigator.clipboard?.writeText(link)}>
            Скопировать ссылку
          </button>
          <button onClick={() => window.open(link, '_blank')}>
            Открыть
          </button>
        </div>
      </div>

      <form className="card bot-settings" onSubmit={save}>
        <strong>Редактор содержания</strong>

        <label>
          Заголовок
          <input
            value={headline}
            onChange={(e) => setHeadline(e.target.value)}
          />
        </label>

        <label>
          Подзаголовок
          <textarea
            rows={2}
            value={subtitle}
            onChange={(e) => setSubtitle(e.target.value)}
          />
        </label>

        <label>
          Преимущества (по одному на строку)
          <textarea
            rows={7}
            value={featuresText}
            onChange={(e) => setFeaturesText(e.target.value)}
          />
        </label>

        <label>
          Текст кнопки заявки
          <input value={cta} onChange={(e) => setCta(e.target.value)} />
        </label>

        <label>
          Ссылка на тестовую группу (куда добавлять желающих)
          <input
            value={testLink}
            onChange={(e) => setTestLink(e.target.value)}
          />
        </label>

        <div className="row">
          <button>Сохранить</button>
          {saved ? <span className="muted">{saved}</span> : null}
        </div>

        {error ? <p className="error">{error}</p> : null}
      </form>
    </section>
  );
}