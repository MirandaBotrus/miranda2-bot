import { useEffect, useState } from 'react';

import AdminPanel from './components/AdminPanel.jsx';
import PromoPage from './components/PromoPage.jsx';
import WebClient from './components/WebClient.jsx';
import GuestClient from './components/GuestClient.jsx';
import CreatorPanel from './components/CreatorPanel.jsx';
import BotSelfPanel from './components/BotSelfPanel.jsx';
import FeaturesPanel from './components/FeaturesPanel.jsx';
import LotteryPanel from './components/LotteryPanel.jsx';
import GroupsPanel from './components/GroupsPanel.jsx';
import RequestsPanel from './components/RequestsPanel.jsx';
import FilesPanel from './components/FilesPanel.jsx';
import AccessPanel from './components/AccessPanel.jsx';
import MenuDesignPanel from './components/MenuDesignPanel.jsx';

const TABS = [
  { id: 'creator', label: 'Панель создателя' },
  { id: 'bot', label: 'Бот' },
  { id: 'features', label: 'Функции' },
  { id: 'lottery', label: 'Лотерея' },
  { id: 'groups', label: 'Группы' },
  { id: 'requests', label: 'Заявки' },
  { id: 'files', label: 'Файлы' },
  { id: 'access', label: 'Доступ' },
  { id: 'menudesign', label: 'Дизайн меню' },
];

export default function App() {
  const [hash, setHash] = useState(window.location.hash);
  const [logged, setLogged] = useState(
    Boolean(localStorage.getItem('miranda_token'))
  );
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [tab, setTab] = useState('creator');
  const [refresh, setRefresh] = useState(0);
  const [dark, setDark] = useState(
    localStorage.getItem('theme') !== 'light'
  );

  useEffect(() => {
    const onHash = () => setHash(window.location.hash);

    window.addEventListener('hashchange', onHash);

    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // Тема: класс/атрибут во всех местах, чтобы CSS точно подхватил
  useEffect(() => {
    const root = document.documentElement;

    root.setAttribute('data-theme', dark ? 'dark' : 'light');
    root.classList.toggle('dark', dark);
    root.classList.toggle('light', !dark);
    document.body.classList.toggle('dark', dark);
    document.body.classList.toggle('light', !dark);
    localStorage.setItem('theme', dark ? 'dark' : 'light');
  }, [dark]);

  // ---------- ПУБЛИЧНЫЕ СТРАНИЦЫ ----------
  const isPromo =
    window.location.pathname.startsWith('/promo') ||
    hash.startsWith('#/promo');
	
const isGuest =
  window.location.pathname.startsWith('/guest') ||
  hash.startsWith('#/guest');
  
  const isClient =
    window.location.pathname.startsWith('/client') ||
    hash.startsWith('#/client');

  const adminToken = hash.startsWith('#/admin/')
    ? hash.slice('#/admin/'.length)
    : null;

  if (isPromo) {
    return <PromoPage />;
  }
if (isGuest) {
  return <GuestClient />;
}
  if (adminToken) {
    return <AdminPanel token={adminToken} />;
  }

  async function login(e) {
    e.preventDefault();

    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password })
      });

      const d = await res.json();

      if (!res.ok) throw new Error(d.error || 'Ошибка входа');

      localStorage.setItem('miranda_token', d.token);
      setLogged(true);
      setError('');
      setRefresh((r) => r + 1);
    } catch (err) {
      setError(err.message);
    }
  }

  function logout() {
    localStorage.removeItem('miranda_token');
    setLogged(false);
  }

  function renderLogin() {
    return (
      <div className="panel" style={{ maxWidth: 420, margin: '40px auto' }}>
        <form className="card" onSubmit={login}>
          <strong>🤖 Миранда Бот</strong>
          <p className="muted">Вход для создателя</p>

          <input
            type="password"
            placeholder="Пароль"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />

          {error ? <p className="error">{error}</p> : null}

          <div className="row">
            <button type="submit">Войти</button>
          </div>
        </form>
      </div>
    );
  }

  // ---------- ВЕБ-КЛИЕНТ НА ОТДЕЛЬНОЙ СТРАНИЦЕ ----------
  if (isClient) {
    if (!logged) return renderLogin();

    return (
      <div className="wa-standalone">
        <WebClient />
      </div>
    );
  }

  // ---------- ПАНЕЛЬ ----------
  if (!logged) return renderLogin();

  return (
    <div>
      <header className="panel">
        <div className="card">
          <strong>🤖 Миранда Бот</strong>

          <div className="row" style={{ flexWrap: 'wrap' }}>
            {TABS.map((t) => (
              <button
                key={t.id}
                className={tab === t.id ? 'active' : ''}
                onClick={() => setTab(t.id)}
              >
                {t.label}
              </button>
            ))}

            {/* Отдельные страницы — в новой вкладке */}
            <a
              href="/client"
              target="_blank"
              rel="noopener noreferrer"
              style={{ textDecoration: 'none' }}
            >
              <button>💬 Веб-клиент</button>
            </a>

            <a
              href="/promo"
              target="_blank"
              rel="noopener noreferrer"
              style={{ textDecoration: 'none' }}
            >
              <button>📢 Реклама</button>
            </a>
          </div>

          <div className="row">
            <button onClick={() => setDark((d) => !d)}>
              {dark ? '☀️' : '🌙'}
            </button>
            <button onClick={logout}>Выйти</button>
          </div>
        </div>
      </header>

      <main>
        {tab === 'creator' && <CreatorPanel refresh={refresh} />}
        {tab === 'bot' && <BotSelfPanel refresh={refresh} />}
        {tab === 'features' && <FeaturesPanel refresh={refresh} />}
        {tab === 'lottery' && <LotteryPanel refresh={refresh} />}
        {tab === 'groups' && <GroupsPanel refresh={refresh} />}
        {tab === 'requests' && <RequestsPanel refresh={refresh} />}
        {tab === 'files' && <FilesPanel refresh={refresh} />}
        {tab === 'access' && <AccessPanel refresh={refresh} />}
        {tab === 'menudesign' && <MenuDesignPanel refresh={refresh} />}

      </main>
    </div>
  );
}