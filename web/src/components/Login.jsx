import { useState } from 'react';

import { api, setToken } from '../api.js';

export default function Login({ onLogin, initialError }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState(initialError || '');
  const [loading, setLoading] = useState(false);

  async function submit(event) {
    event.preventDefault();

    setLoading(true);
    setError('');

    try {
      const data = await api('/api/auth/login', {
        method: 'POST',
        body: { password }
      });

      setToken(data.token);
      onLogin();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="page">
      <form className="card auth" onSubmit={submit}>
        <h1>Вход в панель</h1>

        <input
          type="password"
          placeholder="Пароль создателя"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />

        <button disabled={loading}>
          {loading ? 'Вход...' : 'Войти'}
        </button>

        {error ? <p className="error">{error}</p> : null}

        <p className="muted">
          Пароль по умолчанию: admin123. Лучше сменить через
          OWNER_PASSWORD.
        </p>
      </form>
    </div>
  );
}