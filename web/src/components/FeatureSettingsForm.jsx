import { useEffect, useState } from 'react';

export default function FeatureSettingsForm({
  schema,
  values,
  onSave,
  onReset
}) {
  const [local, setLocal] = useState(values);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setLocal(values);
  }, [values]);

  function set(key, value) {
    setSaved(false);
    setLocal((current) => ({ ...current, [key]: value }));
  }

  async function submit(event) {
    event.preventDefault();
    setError('');
    setSaved(false);

    try {
      await onSave(local);
      setSaved(true);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <form className="bot-settings" onSubmit={submit}>
      {(schema || []).map((field) => (
        <label key={field.key}>
          {field.label}

          {field.type === 'boolean' ? (
            <input
              type="checkbox"
              checked={Boolean(local[field.key])}
              onChange={(event) => set(field.key, event.target.checked)}
            />
          ) : field.type === 'textarea' ? (
            <textarea
              rows={3}
              value={local[field.key] ?? ''}
              onChange={(event) => set(field.key, event.target.value)}
            />
          ) : field.type === 'select' ? (
            <select
              value={local[field.key]}
              onChange={(event) => set(field.key, event.target.value)}
            >
              {(field.options || []).map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          ) : field.type === 'number' ? (
            <input
              type="number"
              value={local[field.key] ?? 0}
              onChange={(event) =>
                set(field.key, Number(event.target.value))
              }
            />
          ) : (
            <input
              value={local[field.key] ?? ''}
              onChange={(event) => set(field.key, event.target.value)}
            />
          )}
        </label>
      ))}

      <div className="row">
        <button>Сохранить</button>

        {onReset ? (
          <button type="button" onClick={onReset}>
            Сбросить
          </button>
        ) : null}

        {saved ? <span className="muted">Сохранено ✓</span> : null}
      </div>

      {error ? <p className="error">{error}</p> : null}
    </form>
  );
}