// GUEST — шлюз для друзей: имя → QR → клиент
import { useEffect, useState } from 'react';

import WebClient from './WebClient.jsx';

function guestToken() {
  return localStorage.getItem('miranda_guest_token') || '';
}

function setGuestToken(t) {
  localStorage.setItem('miranda_guest_token', t);
}

function clearGuestToken() {
  localStorage.removeItem('miranda_guest_token');
}

export default function GuestClient() {
  const [token, setToken] = useState(guestToken());
  const [name, setName] = useState('');
  const [step, setStep] = useState(token ? 'status' : 'name'); // name | qr | connected | status
  const [qr, setQr] = useState('');
  const [qrImg, setQrImg] = useState('');
  const [err, setErr] = useState('');
  const [gName, setGName] = useState('');

  useEffect(() => {
    if (!token) return;

    let stop = false;

    async function poll() {
      try {
        const r = await fetch('/api/app/status', {
          headers: { Authorization: `Bearer ${token}` }
        });

        if (!r.ok) throw new Error('bad token');

        const d = await r.json();
        if (stop) return;

        setGName(d.name || '');

        if (d.status === 'connected') {
          setStep('connected');
          setQr('');
          setQrImg('');
        } else if (d.qr && d.qr !== qr) {
          setQr(d.qr);
          setStep('qr');
          // Онлайн-генератор QR без зависимостей
          setQrImg(
            `https://api.qrserver.com/v1/create-qr-code/?size=280x280&margin=1&data=${encodeURIComponent(
              d.qr
            )}`
          );
        } else if (d.status === 'loggedOut') {
          setErr('Сессия истекла, создайте новую');
          clearGuestToken();
          setToken('');
          setStep('name');
        }
      } catch (e) {
        if (!stop) setErr(e.message);
      }
    }

    poll();
    const t = setInterval(poll, 2000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, [token, qr]);

  async function register(e) {
    e.preventDefault();
    setErr('');

    try {
      const r = await fetch('/api/app/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim() || 'Друг' })
      });

      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Ошибка');

      setGuestToken(d.token);
      setToken(d.token);
      setGName(d.name);
      setStep('status');
    } catch (e) {
      setErr(e.message);
    }
  }

  function logout() {
    if (token) {
      fetch('/api/app/disconnect', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      }).catch(() => {});
    }

    clearGuestToken();
    setToken('');
    setStep('name');
    setQr('');
    setQrImg('');
  }

  if (step === 'connected') {
    return (
      <div style={{ position: 'fixed', inset: 0, display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: '8px 14px', background: '#008069', color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>👤 {gName}</span>
          <button onClick={logout} style={{ background: 'rgba(255,255,255,.2)', border: 'none', color: '#fff', padding: '6px 12px', borderRadius: 8, cursor: 'pointer' }}>
            Выйти
          </button>
        </div>
        <div style={{ flex: 1, minHeight: 0 }}>
          <WebClient />
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'linear-gradient(180deg,#008069 0,#0b141a 40%)', padding: 20 }}>
      <div style={{ background: '#fff', borderRadius: 16, padding: 24, maxWidth: 360, width: '100%', boxShadow: '0 20px 60px rgba(0,0,0,.4)' }}>
        <h2 style={{ margin: '0 0 6px', color: '#111' }}>🤖 Миранда — Гостевой клиент</h2>
        <p style={{ color: '#667', margin: '0 0 16px', fontSize: 13 }}>
          {step === 'name'
            ? 'Введи своё имя, чтобы получить свой личный QR.'
            : step === 'qr'
            ? 'Отсканируй QR кодом WhatsApp: Настройки → Связанные устройства → Связать устройство.'
            : 'Подключаемся…'}
        </p>

        {step === 'name' ? (
          <form onSubmit={register}>
            <input
              placeholder="Как тебя зовут?"
              value={name}
              onChange={(e) => setName(e.target.value)}
              style={{ width: '100%', padding: '12px 14px', fontSize: 15, border: '1px solid #ddd', borderRadius: 10, boxSizing: 'border-box', marginBottom: 12 }}
              autoFocus
            />
            <button type="submit" style={{ width: '100%', padding: 12, background: '#00a884', color: '#fff', border: 'none', borderRadius: 10, fontSize: 15, cursor: 'pointer' }}>
              Получить QR
            </button>
          </form>
        ) : null}

        {step === 'qr' && qrImg ? (
          <div style={{ textAlign: 'center' }}>
            <img src={qrImg} alt="qr" style={{ width: '100%', maxWidth: 280, borderRadius: 8 }} />
            <p style={{ color: '#667', fontSize: 12, marginTop: 12 }}>
              {gName ? `Привет, ${gName}! ` : ''}Ждём сканирования…
            </p>
          </div>
        ) : null}

        {step === 'status' && !qrImg ? (
          <div style={{ textAlign: 'center', padding: 20, color: '#667' }}>
            <div style={{ fontSize: 32, marginBottom: 8 }}>⏳</div>
            Запрашиваем QR…
          </div>
        ) : null}

        {err ? (
          <div style={{ marginTop: 12, padding: 10, background: '#fee', color: '#c33', borderRadius: 8, fontSize: 13 }}>
            {err}
          </div>
        ) : null}
      </div>
    </div>
  );
}