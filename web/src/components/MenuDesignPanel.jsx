import { useCallback, useEffect, useState } from 'react';

import { api } from '../api.js';

export default function MenuDesignPanel({ refresh }) {
  const [menuDesign, setMenuDesign] = useState(null);
  const [welcome, setWelcome] = useState(null);
  const [saved, setSaved] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const data = await api('/api/features');

      const md = (data.features || []).find((x) => x.id === 'menudesign');
      const w = (data.features || []).find(
        (x) => x.id === 'welcomemessage'
      );

      if (md) setMenuDesign(md.settings || {});
      if (w) setWelcome(w.settings || {});
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [refresh, load]);

  async function save(event) {
    event.preventDefault();
    setSaved('');

    try {
      await Promise.all([
        api('/api/features/menudesign/settings', {
          method: 'PATCH',
          body: menuDesign
        }),
        api('/api/features/welcomemessage/settings', {
          method: 'PATCH',
          body: welcome
        })
      ]);

      setSaved('Сохранено ✓');
    } catch (err) {
      setError(err.message);
    }
  }

  if (!menuDesign || !welcome) {
    return <div className="card muted">Загрузка...</div>;
  }

  return (
    <section className="panel">
      <form className="card bot-settings" onSubmit={save}>
        <strong>🎨 Дизайн меню и приветствие</strong>

        <label>
          Шапка меню ({'{group}'} — название группы)
          <textarea
            rows={3}
            value={menuDesign.header || ''}
            onChange={(event) => {
              setSaved('');
              setMenuDesign((v) => ({ ...v, header: event.target.value }));
            }}
          />
        </label>

        <label>
          Подвал меню
          <textarea
            rows={3}
            value={menuDesign.footer || ''}
            onChange={(event) => {
              setSaved('');
              setMenuDesign((v) => ({ ...v, footer: event.target.value }));
            }}
          />
        </label>

        <label>
          Текст приветствия при вступлении ({'{group}'} — название,{' '}
          {'{prefix}'} — префикс, {'{until}'} — дата)
          <textarea
            rows={8}
            value={welcome.text || ''}
            onChange={(event) => {
              setSaved('');
              setWelcome((v) => ({ ...v, text: event.target.value }));
            }}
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