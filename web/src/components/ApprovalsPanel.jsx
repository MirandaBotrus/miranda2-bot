import { useCallback, useEffect, useState } from 'react';

import { api } from '../api.js';

const statusLabels = {
  new: '🆕 новая',
  approved: '✅ одобрена',
  rejected: '❌ отклонена'
};

function formatPhone(value) {
  const d = String(value || '').replace(/\D/g, '');
  if (!d) return 'номер неизвестен';

  if (d.length === 11 && (d[0] === '7' || d[0] === '8')) {
    const p = d[0] === '8' ? '7' + d.slice(1) : d;
    return `+7 ${p.slice(1, 4)} ${p.slice(4, 7)}-${p.slice(7, 9)}-${p.slice(9)}`;
  }

  if (d.length > 13) return `ID …${d.slice(-4)}`;

  return `+${d}`;
}

function fmtDate(ts) {
  if (!ts) return '';
  return new Date(ts).toLocaleString('ru-RU');
}

export default function ApprovalsPanel({ refresh }) {
  const [approvals, setApprovals] = useState([]);
  const [history, setHistory] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const data = await api('/api/approvals');
      setApprovals(data.approvals || []);
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [refresh, load]);

  async function approve(id, trial) {
    try {
      await api(`/api/approvals/${id}/approve`, {
        method: 'POST',
        body: { trial }
      });
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function reject(id) {
    try {
      await api(`/api/approvals/${id}/reject`, { method: 'POST' });
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function toggleHistory() {
    if (history) {
      setHistory(null);
      return;
    }
    try {
      const data = await api('/api/approvals/history');
      setHistory(data.history || []);
    } catch (err) {
      setError(err.message);
    }
  }

  function exportHistory() {
    if (!history) return;

    const lines = [
      'Дата,Статус,Имя,Номер,Группа,Пробный,Ссылка,Текст'
    ];

    for (const h of history) {
      lines.push(
        [
          fmtDate(h.createdAt),
          h.status,
          h.name || '',
          formatPhone(h.contactPhone || h.phone),
          h.groupName || '',
          h.trial ? 'да' : h.trial === false ? 'нет' : '',
          h.groupLink || '',
          (h.text || '').replace(/[",\n]/g, ' ').slice(0, 100)
        ]
          .map((v) => `"${v}"`)
          .join(',')
      );
    }

    const blob = new Blob(['\uFEFF' + lines.join('\n')], {
      type: 'text/csv;charset=utf-8'
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `approvals_history_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="panel">
      <div className="card">
        <strong>Заявки на добавление бота в группы</strong>
        <p className="muted">
          Пробный доступ — 48 часов (бот сам уйдёт по окончании), полный —
          без ограничения.
        </p>

        <div className="row">
          <button onClick={toggleHistory}>
            {history ? 'Скрыть историю' : 'Показать историю'}
          </button>

          {history ? (
            <button onClick={exportHistory}>Экспорт CSV</button>
          ) : null}
        </div>
      </div>

      {error ? <p className="error">{error}</p> : null}

      <h3>Активные заявки ({approvals.length})</h3>

      <div className="grid">
        {approvals.filter((a) => a.status === 'new').length === 0 ? (
          <div className="card muted">Новых заявок нет.</div>
        ) : (
          approvals
            .filter((a) => a.status === 'new')
            .map((a) => (
              <article className="card" key={a.id}>
                <div className="row space-between">
                  <strong>
                    {a.name ? `${a.name} · ` : ''}
                    {formatPhone(a.contactPhone || a.phone)}
                  </strong>
                  <span className="muted">
                    {statusLabels[a.status] || a.status}
                  </span>
                </div>

                <p className="muted">
                  {new Date(a.createdAt).toLocaleString()}
                </p>

                {a.groupName ? (
                  <p className="muted">🏷 {a.groupName}</p>
                ) : null}
              {a.source === 'promo' ? (
                <p className="muted">📢 С рекламной страницы</p>
              ) : null}
                {typeof a.trial === 'boolean' ? (
                  <p className="muted">
                    ⏳ Хочет пробный: {a.trial ? 'да' : 'нет'}
                  </p>
                ) : null}

                <div className="link-url">{a.groupLink}</div>

                {a.text ? <p className="muted">{a.text}</p> : null}

                <div className="row">
                  <button onClick={() => approve(a.id, true)}>
                    Одобрить (48 часов)
                  </button>
                  <button onClick={() => approve(a.id, false)}>
                    Одобрить (полный)
                  </button>
                  <button className="danger" onClick={() => reject(a.id)}>
                    Отклонить
                  </button>
                </div>
              </article>
            ))
        )}
      </div>

      {history ? (
        <>
          <h3>История заявок ({history.length})</h3>

          <div className="grid">
            {history.map((h) => (
              <article className="card" key={h.id}>
                <div className="row space-between">
                  <strong>
                    {h.name ? `${h.name} · ` : ''}
                    {formatPhone(h.contactPhone || h.phone)}
                  </strong>
                  <span className="muted">
                    {statusLabels[h.status] || h.status}
                  </span>
                </div>

                <p className="muted">
                  Подана: {fmtDate(h.createdAt)}
                  {h.resolvedAt ? ` · Решена: ${fmtDate(h.resolvedAt)}` : ''}
                </p>

                {h.groupName ? (
                  <p className="muted">🏷 {h.groupName}</p>
                ) : null}

                {h.until ? (
                  <p className="muted">📅 Срок до: {fmtDate(h.until)}</p>
                ) : null}

                {typeof h.trial === 'boolean' ? (
                  <p className="muted">
                    ⏳ Пробный: {h.trial ? 'да' : 'нет'}
                  </p>
                ) : null}

                <div className="link-url">{h.groupLink}</div>

                {h.text ? <p className="muted">{h.text}</p> : null}
              </article>
            ))}
          </div>
        </>
      ) : null}
    </section>
  );
}