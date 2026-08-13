import { useCallback, useEffect, useState } from 'react';

import { api } from '../api.js';

export default function AccessPanel({ refresh }) {
  const [links, setLinks] = useState([]);
  const [features, setFeatures] = useState([]);
  const [label, setLabel] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [linksData, featuresData] = await Promise.all([
        api('/api/access/links'),
        api('/api/features')
      ]);

      setLinks(linksData.links || []);
      setFeatures(featuresData.features || []);
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [refresh, load]);

  async function createLink(event) {
    event.preventDefault();

    try {
      await api('/api/access/links', {
        method: 'POST',
        body: {
          label: label || 'Друг'
        }
      });

      setLabel('');
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function toggleActive(link) {
    try {
      await api(`/api/access/links/${link.id}`, {
        method: 'PATCH',
        body: {
          active: !link.active
        }
      });

      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function remove(linkId) {
    if (!window.confirm('Удалить ссылку доступа?')) return;

    try {
      await api(`/api/access/links/${linkId}`, {
        method: 'DELETE'
      });

      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function copy(url) {
    try {
      await navigator.clipboard.writeText(url);
      alert('Ссылка скопирована');
    } catch {
      window.prompt('Скопируйте ссылку вручную:', url);
    }
  }

  async function toggleLinkFeature(link, feature) {
    const current =
      link.features?.[feature.id]?.enabled !== false;

    try {
      await api(`/api/access/links/${link.id}/features/${feature.id}`, {
        method: 'PATCH',
        body: {
          enabled: !current
        }
      });

      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <section className="panel">
      <form className="card row" onSubmit={createLink}>
        <input
          placeholder="Имя друга или метка ссылки"
          value={label}
          onChange={(event) => setLabel(event.target.value)}
        />

        <button>Создать ссылку доступа</button>
      </form>

      {error ? <p className="error">{error}</p> : null}

      <div className="grid">
        {links.length === 0 ? (
          <div className="card muted">
            Пока нет ссылок доступа. Создай ссылку и отправь другу.
          </div>
        ) : (
          links.map((link) => (
            <article className="card link-card" key={link.id}>
              <div className="row space-between">
                <div>
                  <strong>{link.friendName}</strong>
                  <p className="muted">
                    Создана: {new Date(link.createdAt).toLocaleString()}
                  </p>
                </div>

                <label className="switch">
                  <input
                    type="checkbox"
                    checked={link.active}
                    onChange={() => toggleActive(link)}
                  />
                  <span>Активна</span>
                </label>
              </div>

              <div className="link-url">{link.url}</div>

              <div className="row">
                <button onClick={() => copy(link.url)}>
                  Копировать ссылку
                </button>

                <button
                  className="danger"
                  onClick={() => remove(link.id)}
                >
                  Удалить
                </button>
              </div>

              <details>
                <summary>Функции для этого друга</summary>

                {features.length === 0 ? (
                  <p className="muted">Функции не найдены.</p>
                ) : (
                  features.map((feature) => {
                    const enabled =
                      link.features?.[feature.id]?.enabled !== false;

                    return (
                      <div className="feature-item" key={feature.id}>
                        <div>
                          <strong>{feature.name}</strong>

                          {!feature.enabled ? (
                            <p className="muted">
                              Глобально выключено
                            </p>
                          ) : null}

                          <p className="muted">
                            {feature.description}
                          </p>
                        </div>

                        <label className="switch">
                          <input
                            type="checkbox"
                            checked={enabled}
                            onChange={() =>
                              toggleLinkFeature(link, feature)
                            }
                          />
                          <span>Разрешено</span>
                        </label>
                      </div>
                    );
                  })
                )}
              </details>
            </article>
          ))
        )}
      </div>
    </section>
  );
}