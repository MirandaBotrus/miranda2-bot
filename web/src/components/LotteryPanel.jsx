import { useCallback, useEffect, useState } from 'react';

import { api } from '../api.js';

function shortJid(jid) {
  const d = String(jid || '').split('@')[0].split(':')[0];
  return d.length > 10 ? `…${d.slice(-4)}` : d;
}

export default function LotteryPanel({ refresh }) {
  const [groups, setGroups] = useState([]);
  const [sel, setSel] = useState(null);
  const [state, setState] = useState(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    title: '',
    emojis: '🪙',
    slots: 10,
    half: false,
    places: '700, 500, 300',
    price: '',
    kopilkaAdd: '',
    num: '',
    hours: ''
  });

  const loadGroups = useCallback(async () => {
    try {
      const d = await api('/api/groups');
      setGroups(d.groups || []);
      setError('');
    } catch (e) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    loadGroups();
  }, [refresh, loadGroups]);

  const base = sel
    ? `/api/lottery/${encodeURIComponent(sel.botId)}/${encodeURIComponent(sel.groupJid)}`
    : null;

  const loadState = useCallback(async () => {
    if (!base) return;

    try {
      const d = await api(base);
      setState(d.state);
    } catch (e) {
      setError(e.message);
    }
  }, [base]);

  useEffect(() => {
    loadState();
  }, [loadState, refresh]);

  async function post(path, body = {}) {
    try {
      await api(`${base}${path}`, { method: 'POST', body });
      await loadState();
    } catch (e) {
      setError(e.message);
    }
  }

  async function patch(path, body = {}) {
    try {
      await api(`${base}${path}`, { method: 'PATCH', body });
      await loadState();
    } catch (e) {
      setError(e.message);
    }
  }

  async function del(path) {
    try {
      await api(`${base}${path}`, { method: 'DELETE' });
      await loadState();
    } catch (e) {
      setError(e.message);
    }
  }

  async function createLot() {
    try {
      await api(`${base}/lots`, {
        method: 'POST',
        body: {
          title: form.title,
          emojis: form.emojis,
          slots: Number(form.slots) || 10,
          half: form.half,
          places: form.places
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          price: form.price ? Number(form.price) : null,
          kopilkaAdd: form.kopilkaAdd ? Number(form.kopilkaAdd) : null,
          num: form.num ? Number(form.num) : undefined,
          durationMs: form.hours ? Number(form.hours) * 3600000 : null
        }
      });

      await loadState();
    } catch (e) {
      setError(e.message);
    }
  }

  async function addComment(lotId) {
    const slot = Number(form[`cslot_${lotId}`]);
    const text = form[`ctext_${lotId}`] || '';

    if (!slot) return;

    await patch(`/lots/${lotId}/comment`, { slot, text });
  }

  return (
    <section className="panel">
      <div className="card">
        <strong>🎰 Лотерея и копилка</strong>
        <p className="muted">Выбери группу для управления лотами.</p>

        <select
          onChange={(e) => {
            const [botId, groupJid] = (e.target.value || '').split('|');
            if (botId && groupJid) setSel({ botId, groupJid });
            else setSel(null);
          }}
        >
          <option value="">— выбери группу —</option>
          {groups.map((bg) =>
            bg.groups.map((g) => (
              <option key={g.id} value={`${bg.botId}|${g.id}`}>
                {bg.botName} · {g.name}
              </option>
            ))
          )}
        </select>
      </div>

      {error ? <p className="error">{error}</p> : null}

      {!sel || !state ? null : (
        <>
          {/* ---------- Копилка ---------- */}
          <div className="card">
            <div className="row space-between">
              <strong>🐷 Копилка: {state.kopilka?.sum || 0}</strong>

              <label className="switch">
                <input
                  type="checkbox"
                  checked={Boolean(state.kopilka?.enabled)}
                  onChange={(e) =>
                    patch('/kopilka', { enabled: e.target.checked })
                  }
                />
                <span>Вкл</span>
              </label>
            </div>

            <div className="row">
              <button onClick={() => post('/kopilka/award')}>
                Выдать лидеру
              </button>
              <button className="danger" onClick={() => post('/reset')}>
                Сброс периода
              </button>
            </div>
          </div>

          {/* ---------- Создание лота ---------- */}
          <div className="card bot-settings">
            <strong>Создать лот</strong>

            <label>
              Название
              <input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </label>

            <div className="grid cols-2">
              <label>
                Номер лота (пусто = авто)
                <input
                  value={form.num}
                  onChange={(e) => setForm({ ...form, num: e.target.value })}
                />
              </label>
              <label>
                Автозакрытие через (часов)
                <input
                  value={form.hours}
                  onChange={(e) => setForm({ ...form, hours: e.target.value })}
                />
              </label>
              <label>
                Смайлики
                <input
                  value={form.emojis}
                  onChange={(e) => setForm({ ...form, emojis: e.target.value })}
                />
              </label>
              <label>
                Номерков
                <input
                  type="number"
                  value={form.slots}
                  onChange={(e) => setForm({ ...form, slots: e.target.value })}
                />
              </label>
              <label>
                Цена номерка
                <input
                  value={form.price}
                  onChange={(e) => setForm({ ...form, price: e.target.value })}
                />
              </label>
              <label>
                В копилку
                <input
                  value={form.kopilkaAdd}
                  onChange={(e) =>
                    setForm({ ...form, kopilkaAdd: e.target.value })
                  }
                />
              </label>
            </div>

            <label>
              Места (призы через запятую)
              <input
                value={form.places}
                onChange={(e) => setForm({ ...form, places: e.target.value })}
              />
            </label>

            <label className="switch">
              <input
                type="checkbox"
                checked={form.half}
                onChange={(e) => setForm({ ...form, half: e.target.checked })}
              />
              <span>Можно половинку</span>
            </label>

            <div className="row">
              <button onClick={createLot}>Создать лот</button>
            </div>
          </div>

          {/* ---------- Лоты ---------- */}
          {Object.values(state.lots || {})
            .sort((a, b) => a.num - b.num)
            .map((lot) => (
              <article className="card" key={lot.id}>
                <div className="row space-between">
                  <strong>
                    {lot.emojis} Лот {lot.num} «{lot.title}»
                  </strong>
                  <span
                    className={`badge ${
                      lot.status === 'open' ? 'connected' : 'disconnected'
                    }`}
                  >
                    {lot.status === 'open' ? 'Открыт' : 'Закрыт'}
                  </span>
                </div>

                <p className="muted">
                  Места: {lot.places.map((p) => p.label).join(', ') || '—'} ·
                  Цена: {lot.price ?? '—'} · Копилка: {lot.kopilkaAdd ?? '—'}
                  {lot.closesAt
                    ? ` · ⏰ до ${new Date(lot.closesAt).toLocaleString('ru-RU', {
                        day: '2-digit',
                        month: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit'
                      })}`
                    : ''}
                </p>

                <div className="row" style={{ flexWrap: 'wrap' }}>
                  {Array.from({ length: lot.slots }, (_, i) => i + 1).map(
                    (slot) => {
                      const entries = (lot.taken || []).filter(
                        (e) => e.slot === slot
                      );
                      const comment = lot.comments?.[slot];

                      return (
                        <span
                          key={slot}
                          className="badge"
                          style={entries.length ? { background: '#14532d' } : {}}
                          title={comment || ''}
                        >
                          {slot}:{' '}
                          {entries.length
                            ? entries
                                .map(
                                  (e) => shortJid(e.jid) + (e.half ? '½' : '')
                                )
                                .join('+')
                            : '—'}
                          {comment ? ` 💬` : ''}
                        </span>
                      );
                    }
                  )}
                </div>

                {/* Комментарий к номерку */}
                <div className="row">
                  <input
                    placeholder="Номерок"
                    style={{ width: 90 }}
                    value={form[`cslot_${lot.id}`] || ''}
                    onChange={(e) =>
                      setForm({ ...form, [`cslot_${lot.id}`]: e.target.value })
                    }
                  />
                  <input
                    placeholder="Комментарий (бронь)"
                    value={form[`ctext_${lot.id}`] || ''}
                    onChange={(e) =>
                      setForm({ ...form, [`ctext_${lot.id}`]: e.target.value })
                    }
                  />
                  <button onClick={() => addComment(lot.id)}>💬</button>
                </div>

                <div className="row">
                  <button
                    onClick={() => post(`/lots/${lot.id}/draw`, { winners: 3 })}
                  >
                    Рандом 3
                  </button>
                  <button onClick={() => post(`/lots/${lot.id}/close`)}>
                    Закрыть
                  </button>
                  <button className="danger" onClick={() => del(`/lots/${lot.id}`)}>
                    Удалить
                  </button>
                </div>

                {lot.winners?.length ? (
                  <p className="muted">
                    🏆{' '}
                    {lot.winners
                      .map(
                        (w) =>
                          `${w.place}: ${shortJid(w.jid)} (${w.prize ?? '—'})`
                      )
                      .join(' · ')}
                  </p>
                ) : null}
              </article>
            ))}

          {/* ---------- Игроки ---------- */}
          <div className="card">
            <strong>📊 Игроки</strong>

            {Object.entries(state.players || {}).length === 0 ? (
              <p className="muted">Игроков пока нет.</p>
            ) : (
              Object.entries(state.players || {}).map(([jid, p]) => (
                <div className="feature-item" key={jid}>
                  <div>
                    <strong>{shortJid(jid)}</strong>
                    <p className="muted">
                      {p.tickets || 0}
                      {state.kopilka?.emoji || '🎇'} / лотов {p.lots || 0} /
                      баланс {p.balance || 0}
                    </p>
                  </div>

                  <div className="row">
                    <button onClick={() => post('/kopilka/award', { jid })}>
                      Выдать копилку
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </>
      )}
    </section>
  );
}