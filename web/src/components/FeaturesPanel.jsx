import { useCallback, useEffect, useState } from 'react';

import { api } from '../api.js';
import FeatureSettingsForm from './FeatureSettingsForm.jsx';

export default function FeaturesPanel({ refresh }) {
  const [features, setFeatures] = useState([]);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const data = await api('/api/features');
      setFeatures(data.features || []);
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [refresh, load]);

  async function toggle(feature) {
    try {
      await api(`/api/features/${feature.id}`, {
        method: 'PATCH',
        body: { enabled: !feature.enabled }
      });
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function saveSettings(feature, values) {
    await api(`/api/features/${feature.id}/settings`, {
      method: 'PATCH',
      body: values
    });
    await load();
  }

  const groups = features.reduce((acc, feature) => {
    const category = feature.category || 'Другое';

    if (!acc[category]) acc[category] = [];

    acc[category].push(feature);

    return acc;
  }, {});

  return (
    <section className="panel">
      {error ? <p className="error">{error}</p> : null}

      {Object.entries(groups).length === 0 ? (
        <div className="card muted">
          Функции пока не загружены. Добавь файлы в server/src/features.
        </div>
      ) : (
        Object.entries(groups).map(([category, items]) => (
          <div className="card" key={category}>
            <h3>{category}</h3>

            {items.map((feature) => (
              <div className="feature-block" key={feature.id}>
                <div className="feature-item">
                  <div>
                    <strong>{feature.name}</strong>
                    <p className="muted">{feature.description}</p>
                  </div>

                  <label className="switch">
                    <input
                      type="checkbox"
                      checked={feature.enabled}
                      onChange={() => toggle(feature)}
                    />
                    <span>Вкл</span>
                  </label>
                </div>

                {(feature.settingsSchema || []).length > 0 ? (
                  <details>
                    <summary>Настройки функции</summary>
                    <FeatureSettingsForm
                      schema={feature.settingsSchema}
                      values={feature.settings}
                      onSave={(values) => saveSettings(feature, values)}
                    />
                  </details>
                ) : null}
              </div>
            ))}
          </div>
        ))
      )}
    </section>
  );
}