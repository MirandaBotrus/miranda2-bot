import { useCallback, useEffect, useState } from 'react';

export default function AdminPanel({ token }) {
  const [info, setInfo] = useState(null);
  const [features, setFeatures] = useState([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    try {
      const [fi, fv] = await Promise.all([
        fetch(`/api/admin/${token}/info`).then((r) => {
          if (!r.ok) throw new Error('Доступ отклонён');
          return r.json();
        }),
        fetch('/api/public/features').then((r) => r.json())
      ]);

      setInfo(fi);
      setFeatures(fv.features || []);
      setError('');
    } catch (e) {
      setError(e.message);
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  async function toggle(f) {
    const current = info.overrides?.[f.id]?.enabled ?? f.enabled;

    try {
      const r = await fetch(`/api/admin/${token}/features/${f.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: !current })
      });

      if (!r.ok) {
        const d = await r.json();
        throw new Error(d.error || 'Ошибка');
      }

      setNotice(`«${f.name}» → ${!current ? 'ВКЛ' : 'ВЫКЛ'}`);
      load();
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <section className="panel" style={{ maxWidth: 700, margin: '0 auto' }}>
      <div className="card">
        <strong>🎛 Панель админа группы</strong>
        {info?.groupName ? (
          <p className="muted">Группа: {info.groupName}</p>
        ) : null}
      </div>

      {error ? <p className="error">{error}</p> : null}
      {notice ? <p className="muted">{notice}</p> : null}

      {!info ? null : (
        <div className="card">
          {features.map((f) => {
            const enabled = info.overrides?.[f.id]?.enabled ?? f.enabled;

            return (
              <div className="feature-item" key={f.id}>
                <div>
                  <strong>{f.name}</strong>
                  <p className="muted">{f.description}</p>
                </div>

                <label className="switch">
                  <input
                    type="checkbox"
                    checked={enabled}
                    onChange={() => toggle(f)}
                  />
                  <span>Вкл</span>
                </label>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}