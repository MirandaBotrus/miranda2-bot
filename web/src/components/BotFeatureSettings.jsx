import { useCallback, useEffect, useState } from 'react';

import { api } from '../api.js';
import FeatureSettingsForm from './FeatureSettingsForm.jsx';
export default function BotFeatureSettings({ botId, refresh }) {
  const [features, setFeatures] = useState([]);
  const [overrides, setOverrides] = useState({});
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [featuresData, settingsData] = await Promise.all([
        api('/api/features'),
        api(`/api/bots/${botId}/feature-settings`)
      ]);

      setFeatures(
        (featuresData.features || []).filter(
          (feature) => (feature.settingsSchema || []).length > 0
        )
      );

      setOverrides(settingsData.featureSettings || {});
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, [botId, refresh]);

  useEffect(() => {
    load();
  }, [load]);

  async function save(feature, values) {
    await api(`/api/bots/${botId}/feature-settings/${feature.id}`, {
      method: 'PATCH',
      body: values
    });
    await load();
  }

  async function reset(feature) {
    await api(`/api/bots/${botId}/feature-settings/${feature.id}`, {
      method: 'DELETE'
    });
    await load();
  }

  if (error) return <p className="error">{error}</p>;

  if (features.length === 0) {
    return <p className="muted">Нет функций с настройками.</p>;
  }

  return (
    <div>
      {features.map((feature) => {
        const values = {
          ...feature.settings,
          ...(overrides[feature.id] || {})
        };

        return (
          <div className="feature-block" key={feature.id}>
            <strong>{feature.name}</strong>
            <p className="muted">
              {overrides[feature.id]
                ? 'Персональные настройки этого бота'
                : 'Используются глобальные настройки'}
            </p>

            <FeatureSettingsForm
              schema={feature.settingsSchema}
              values={values}
              onSave={(next) => save(feature, next)}
              onReset={() => reset(feature)}
            />
          </div>
        );
      })}
    </div>
  );
}