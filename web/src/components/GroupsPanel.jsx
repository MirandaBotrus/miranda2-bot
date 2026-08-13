import { useCallback, useEffect, useState } from 'react';

import { api } from '../api.js';

function fmtDate(ts) {
  return new Date(ts).toLocaleDateString('ru-RU');
}

export default function GroupsPanel({ refresh }) {
  const [botsGroups, setBotsGroups] = useState([]);
  const [features, setFeatures] = useState([]);
  const [overrides, setOverrides] = useState({});
  const [dates, setDates] = useState({});
  const [rulesTexts, setRulesTexts] = useState({});
  const [pointsForm, setPointsForm] = useState({});
  const [refsData, setRefsData] = useState({});
  const [pointsUsers, setPointsUsers] = useState({});
    const [alData, setAlData] = useState({});
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [groupsData, featuresData] = await Promise.all([
        api('/api/groups'),
        api('/api/features')
      ]);

      setBotsGroups(groupsData.groups || []);
      setFeatures(featuresData.features || []);
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [refresh, load]);

  async function loadOverrides(botId, groupId) {
    const key = `${botId}:${groupId}`;

    try {
      const data = await api(
        `/api/groups/${encodeURIComponent(botId)}/${encodeURIComponent(groupId)}/features`
      );

      setOverrides((current) => ({
        ...current,
        [key]: data.features || {}
      }));
    } catch (err) {
      setError(err.message);
    }
  }

  async function toggle(botId, groupId, feature) {
    const key = `${botId}:${groupId}`;
    const current =
      overrides[key]?.[feature.id]?.enabled ?? feature.enabled;

    try {
      await api(
        `/api/groups/${encodeURIComponent(botId)}/${encodeURIComponent(groupId)}/features/${feature.id}`,
        { method: 'PATCH', body: { enabled: !current } }
      );

      await loadOverrides(botId, groupId);
    } catch (err) {
      setError(err.message);
    }
  }

  async function setExpiry(botId, groupId, until) {
    try {
      await api(
        `/api/groups/${encodeURIComponent(botId)}/${encodeURIComponent(groupId)}/expiry`,
        { method: 'POST', body: { until } }
      );
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function loadRules(botId, groupId) {
    const key = `${botId}:${groupId}`;

    try {
      const data = await api(
        `/api/groups/${encodeURIComponent(botId)}/${encodeURIComponent(groupId)}/rules`
      );

      setRulesTexts((r) => ({ ...r, [key]: data.rules || '' }));
    } catch (err) {
      setError(err.message);
    }
  }

  async function saveRules(botId, groupId) {
    const key = `${botId}:${groupId}`;

    try {
      await api(
        `/api/groups/${encodeURIComponent(botId)}/${encodeURIComponent(groupId)}/rules`,
        { method: 'POST', body: { rules: rulesTexts[key] || '' } }
      );

      setNotice('📜 Правила сохранены.');
    } catch (err) {
      setError(err.message);
    }
  }

    async function loadPointsUsers(botId, groupId) {
    const key = `${botId}:${groupId}`;

    try {
      const data = await api(
        `/api/groups/${encodeURIComponent(botId)}/${encodeURIComponent(groupId)}/points`
      );

      setPointsUsers((p) => ({ ...p, [key]: data.users || [] }));
    } catch (err) {
      setError(err.message);
    }
  }
  async function loadAL(botId, groupId) {
    const key = `${botId}:${groupId}`;

    try {
      const data = await api(
        `/api/groups/${encodeURIComponent(botId)}/${encodeURIComponent(groupId)}/antilink`
      );

      setAlData((a) => ({ ...a, [key]: data }));
    } catch (err) {
      setError(err.message);
    }
  }

  async function saveAL(botId, groupId) {
    const key = `${botId}:${groupId}`;
    const al = alData[key];

    try {
      await api(
        `/api/groups/${encodeURIComponent(botId)}/${encodeURIComponent(groupId)}/antilink`,
        {
          method: 'POST',
          body: {
            enabled: Boolean(al?.enabled),
            types: al?.types || [],
            maxWarns: Number(al?.maxWarns) || 3,
            punish: al?.punish || 'kick'
          }
        }
      );

      setNotice('🔗 Антиссылка сохранена.');
    } catch (err) {
      setError(err.message);
    }
  }

  function patchAL(key, patch) {
    setAlData((a) => ({
      ...a,
      [key]: {
        enabled: false,
        types: [],
        maxWarns: 3,
        punish: 'kick',
        ...(a[key] || {}),
        ...patch
      }
    }));
  }
  async function changePoints(botId, groupId, sign) {
    const key = `${botId}:${groupId}`;
    const amount = Number(pointsForm[`amt_${key}`]) || 0;
    const selJid = pointsForm[`sel_${key}`] || '';

    if (!amount) {
      setError('Укажи сумму баллов');
      return;
    }

    try {
      const r = await api(
        `/api/groups/${encodeURIComponent(botId)}/${encodeURIComponent(groupId)}/points`,
        {
          method: 'POST',
          body: {
            phone: selJid ? undefined : pointsForm[key] || '',
            jid: selJid || undefined,
            delta: sign * amount
          }
        }
      );

      setNotice(`💳 Новый баланс: ${r.points}`);
      loadPointsUsers(botId, groupId);
    } catch (err) {
      setError(err.message);
    }
  }

  async function loadRefs(botId, groupId) {
    const key = `${botId}:${groupId}`;

    try {
      const data = await api(
        `/api/groups/${encodeURIComponent(botId)}/${encodeURIComponent(groupId)}/referrals`
      );

      setRefsData((r) => ({ ...r, [key]: data }));
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <section className="panel">
      <div className="card">
        <strong>👥 Группы</strong>
        <p className="muted">
          Статус доступа, срок нахождения, правила, баллы и функции каждой
          группы.
        </p>
      </div>

      {error ? <p className="error">{error}</p> : null}
      {notice ? <p className="muted">{notice}</p> : null}

      {botsGroups.length === 0 ? (
        <div className="card muted">Нет подключенных ботов с группами.</div>
      ) : null}

      {botsGroups.map((bg) => (
        <div className="grid" key={bg.botId}>
          <h3 className="muted">Бот: {bg.botName}</h3>

          {bg.groups.map((group) => {
            const key = `${bg.botId}:${group.id}`;
            const ov = overrides[key];
            const ap = group.approval;

            return (
              <article className="card" key={group.id}>
                <div className="row space-between">
                  <strong>{group.name}</strong>
                  <span className="muted">👥 {group.size}</span>
                </div>

                <div className="row">
                  {ap?.trial ? (
                    <span className="badge qr">
                      ⏳ Пробный
                      {ap.until ? ` до ${fmtDate(ap.until)}` : ''}
                    </span>
                  ) : ap?.until ? (
                    <span className="badge connecting">
                      📅 до {fmtDate(ap.until)}
                    </span>
                  ) : ap ? (
                    <span className="badge connected">♾ Постоянно</span>
                  ) : (
                    <span className="badge disconnected">Не одобрена</span>
                  )}
                </div>

                <div className="row">
                  <input
                    type="date"
                    value={dates[key] || ''}
                    onChange={(event) =>
                      setDates((d) => ({ ...d, [key]: event.target.value }))
                    }
                  />
                  <button
                    onClick={() => {
                      if (!dates[key]) return;

                      const until = new Date(
                        `${dates[key]}T23:59:00`
                      ).getTime();

                      setExpiry(bg.botId, group.id, until);
                    }}
                  >
                    Задать срок
                  </button>
                  <button onClick={() => setExpiry(bg.botId, group.id, null)}>
                    Постоянно
                  </button>
                </div>

                <details
                  onToggle={(event) => {
                    if (event.target.open && !ov) {
                      loadOverrides(bg.botId, group.id);
                    }
                  }}
                >
                  <summary>Функции группы</summary>

                  {!ov ? (
                    <p className="muted">Загрузка...</p>
                  ) : (
                    features.map((feature) => {
                      const enabled =
                        ov[feature.id]?.enabled ?? feature.enabled;

                      return (
                        <div className="feature-item" key={feature.id}>
                          <div>
                            <strong>{feature.name}</strong>
                            <p className="muted">{feature.description}</p>
                          </div>

                          <label className="switch">
                            <input
                              type="checkbox"
                              checked={enabled}
                              onChange={() =>
                                toggle(bg.botId, group.id, feature)
                              }
                            />
                            <span>Вкл</span>
                          </label>
                        </div>
                      );
                    })
                  )}
                </details>

                <details
                  onToggle={(event) => {
                    if (event.target.open) {
                      loadRules(bg.botId, group.id);
                    }
                  }}
                >
                  <summary>📜 Правила группы</summary>

                  <textarea
                    rows={6}
                    placeholder={
                      'Текст правил...\nОбъекты: @group — название группы, @user — участник, @admins — админы, @bot — бот'
                    }
                    value={rulesTexts[key] || ''}
                    onChange={(event) =>
                      setRulesTexts((r) => ({
                        ...r,
                        [key]: event.target.value
                      }))
                    }
                  />

                  <div className="row">
                    <button onClick={() => saveRules(bg.botId, group.id)}>
                      Сохранить правила
                    </button>
                  </div>
                </details>

                                <details
                  onToggle={(event) => {
                    if (event.target.open) {
                      loadPointsUsers(bg.botId, group.id);
                    }
                  }}
                >
                  <summary>💳 Баллы участников</summary>

                  <div className="row">
                    <select
                      value={pointsForm[`sel_${key}`] || ''}
                      onChange={(event) =>
                        setPointsForm((f) => ({
                          ...f,
                          [`sel_${key}`]: event.target.value
                        }))
                      }
                    >
                      <option value="">— номер вручную —</option>
                      {(pointsUsers[key] || []).map((u) => (
                        <option key={u.jid} value={u.jid}>
                          …{u.jid.split('@')[0].slice(-4)} · {u.points} баллов
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="row">
                    <input
                      placeholder="Или номер (7999...)"
                      value={pointsForm[key] || ''}
                      onChange={(event) =>
                        setPointsForm((f) => ({
                          ...f,
                          [key]: event.target.value
                        }))
                      }
                    />
                    <input
                      placeholder="Сумма"
                      style={{ width: 100 }}
                      value={pointsForm[`amt_${key}`] || ''}
                      onChange={(event) =>
                        setPointsForm((f) => ({
                          ...f,
                          [`amt_${key}`]: event.target.value
                        }))
                      }
                    />
                  </div>

                  <div className="row">
                    <button
                      onClick={() => changePoints(bg.botId, group.id, 1)}
                    >
                      ➕ Добавить
                    </button>
                    <button
                      onClick={() => changePoints(bg.botId, group.id, -1)}
                    >
                      ➖ Списать
                    </button>
                  </div>
                </details>
                <details
                  onToggle={(event) => {
                    if (event.target.open) {
                      loadAL(bg.botId, group.id);
                    }
                  }}
                >
                  <summary>🔗 Антиссылка</summary>

                  {!alData[key] ? (
                    <p className="muted">Загрузка...</p>
                  ) : (
                    <>
                      <div className="row">
                        <label className="switch">
                          <input
                            type="checkbox"
                            checked={Boolean(alData[key]?.enabled)}
                            onChange={(e) =>
                              patchAL(key, { enabled: e.target.checked })
                            }
                          />
                          <span>Вкл</span>
                        </label>
                      </div>

                      {['tiktok', 'wa', 'tg', 'insta'].map((t) => (
                        <div className="row" key={t}>
                          <label className="switch">
                            <input
                              type="checkbox"
                              checked={(alData[key]?.types || []).includes(t)}
                              onChange={(e) => {
                                const types = e.target.checked
                                  ? [...(alData[key]?.types || []), t]
                                  : (alData[key]?.types || []).filter(
                                      (x) => x !== t
                                    );
                                patchAL(key, { types });
                              }}
                            />
                            <span>
                              {t === 'tiktok'
                                ? 'TikTok'
                                : t === 'wa'
                                ? 'Группы WhatsApp'
                                : t === 'tg'
                                ? 'Telegram'
                                : 'Instagram'}
                            </span>
                          </label>
                        </div>
                      ))}

                      <div className="row">
                        <input
                          type="number"
                          style={{ width: 90 }}
                          value={alData[key]?.maxWarns ?? 3}
                          onChange={(e) =>
                            patchAL(key, { maxWarns: e.target.value })
                          }
                        />
                        <select
                          value={alData[key]?.punish || 'kick'}
                          onChange={(e) =>
                            patchAL(key, { punish: e.target.value })
                          }
                        >
                          <option value="kick">После лимита — кик</option>
                          <option value="none">Только варны</option>
                        </select>
                      </div>

                      <div className="row">
                        <button onClick={() => saveAL(bg.botId, group.id)}>
                          Сохранить
                        </button>
                      </div>
                    </>
                  )}
                </details>
                <details
                  onToggle={(event) => {
                    if (event.target.open) {
                      loadRefs(bg.botId, group.id);
                    }
                  }}
                >
                  <summary>🤝 Рефералы</summary>

                  {!refsData[`${bg.botId}:${group.id}`] ? (
                    <p className="muted">Загрузка...</p>
                  ) : (
                    <>
                      <p className="muted">
                        {Object.entries(
                          refsData[`${bg.botId}:${group.id}`]
                            ?.referrals?.counts || {}
                        ).length === 0
                          ? 'Рефералов пока нет.'
                          : Object.entries(
                              refsData[`${bg.botId}:${group.id}`]
                                ?.referrals?.counts || {}
                            )
                              .sort((a, b) => b[1] - a[1])
                              .map(([jid, n]) => `…${jid.slice(-4)}: ${n}`)
                              .join(' · ')}
                      </p>

                      <p className="muted">
                        {(
                          Object.entries(
                            refsData[`${bg.botId}:${group.id}`]
                              ?.referrals?.referred || {}
                          ) || []
                        )
                          .slice(0, 10)
                          .map(
                            ([newJid, r]) =>
                              `…${newJid.slice(-4)} ← …${String(
                                r.by
                              ).slice(-4)}`
                          )
                          .join(' · ') || ''}
                      </p>

                      <p className="muted">
                        {Object.entries(
                          refsData[`${bg.botId}:${group.id}`]
                            ?.referrals?.codes || {}
                        )
                          .map(
                            ([c, r]) =>
                              `${c} → …${String(r.by).slice(-4)} (исп. ${r.uses || 0})`
                          )
                          .join(' · ') || ''}
                      </p>
                    </>
                  )}
                </details>
              </article>
            );
          })}
        </div>
      ))}
    </section>
  );
}