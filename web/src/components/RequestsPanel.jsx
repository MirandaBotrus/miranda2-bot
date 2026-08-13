import { useCallback, useEffect, useState } from 'react';

import { api } from '../api.js';

function fmtDate(ts) {
  if (!ts) return '—';
  return new Date(ts).toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export default function RequestsPanel({ refresh }) {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const data = await api('/api/approvals');
      setRequests(data.approvals || []);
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

  async function approve(id) {
    try {
      await api(`/api/approvals/${id}/approve`, { method: 'POST' });
      setNotice('✅ Заявка одобрена.');
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function reject(id) {
    try {
      await api(`/api/approvals/${id}/reject`, { method: 'POST' });
      setNotice('❌ Заявка отклонена.');
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <section className="panel">
      <div className="card">
        <strong>📨 Заявки на подключение</strong>
        <p className="muted">
          Группы, которые ждут одобрения создателя.
        </p>
      </div>

      {error ? <p className="error">{error}</p> : null}
      {notice ? <p className="muted">{notice}</p> : null}

      {loading ? (
        <div className="card muted">Загрузка...</div>
      ) : requests.length === 0 ? (
        <div className="card muted">Заявок нет.</div>
      ) : (
        requests.map((req) => (
          <div className="card" key={req.id}>
            <div className="row space-between">
              <strong>{req.name || 'Без имени'}</strong>
              <span className="muted">{fmtDate(req.createdAt)}</span>
            </div>

            {req.phone ? (
              <p className="muted">📱 {req.phone}</p>
            ) : null}

            {req.groupName ? (
              <p className="muted">👥 Группа: {req.groupName}</p>
            ) : null}

            {req.groupLink ? (
              <p className="muted">
                🔗{' '}
                <a
                  href={req.groupLink}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Ссылка на группу
                </a>
              </p>
            ) : null}

            {req.code ? (
              <p className="muted">🔑 Код: {req.code}</p>
            ) : null}

            {req.trial ? (
              <p className="muted">⏳ Пробный период: {req.trial}</p>
            ) : null}

            {req.text ? (
              <p className="muted">💬 {req.text}</p>
            ) : null}

            <div className="row">
              <button onClick={() => approve(req.id)}>✅ Одобрить</button>
              <button
                className="danger"
                onClick={() => reject(req.id)}
              >
                ❌ Отклонить
              </button>
              {req.applicantJid ? (
                <button
                  onClick={() => {
                    const phone = String(req.applicantJid)
                      .split('@')[0]
                      .split(':')[0];
                    window.open(
                      `https://wa.me/${phone}`,
                      '_blank'
                    );
                  }}
                >
                  💬 Написать
                </button>
              ) : null}
            </div>
          </div>
        ))
      )}
    </section>
  );
}