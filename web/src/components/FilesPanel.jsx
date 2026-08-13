import { useCallback, useEffect, useRef, useState } from 'react';

import { api } from '../api.js';

export default function FilesPanel({ refresh }) {
  const [files, setFiles] = useState([]);
  const [backups, setBackups] = useState({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [ownerCode, setOwnerCode] = useState('');
  const inputRef = useRef(null);

  const load = useCallback(async () => {
    try {
      const data = await api('/api/files');
      setFiles(data.files || []);
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [refresh, load]);

  async function uploadFile(file) {
    if (!file) return;

    if (!/\.js$/i.test(file.name)) {
      setError('Можно загружать только .js файлы');
      return;
    }

    const content = await file.text();

    try {
      const result = await api(
        `/api/files/${encodeURIComponent(file.name)}`,
        {
          method: 'POST',
          body: { content }
        }
      );

      setNotice(
        `✅ ${file.name} загружен` +
          (result.backup ? `, бекап прежней версии: ${result.backup}` : '')
      );

      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function loadBackups(name) {
    try {
      const data = await api(`/api/files/${name}/backups`);
      setBackups((current) => ({ ...current, [name]: data.backups || [] }));
    } catch (err) {
      setError(err.message);
    }
  }

  async function restore(name, backupName) {
    try {
      const result = await api(`/api/files/${name}/restore`, {
        method: 'POST',
        body: { backup: backupName }
      });

      setNotice(`♻️ ${name} восстановлен из ${result.restored}`);

      await load();
      await loadBackups(name);
    } catch (err) {
      setError(err.message);
    }
  }

  async function requestOwnerCode() {
    try {
      const data = await api('/api/access/owner-code', { method: 'POST' });
      setOwnerCode(data.code);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <section className="panel">
      <div className="card row space-between">
	        <div className="card">
        <strong>❓ Команды в WhatsApp (только ЛС создателя)</strong>
        <p className="muted" style={{ whiteSpace: 'pre-wrap', lineHeight: 1.7 }}>
          {'!files — список файлов функций\n' +
            '!file <имя.js> — получить файл документом\n' +
            '!file help — справка по командам\n' +
            '!backups <имя.js> — список бэкапов\n' +
            '!restore <имя.js> [бэкап] — откат из бэкапа\n' +
            '!deploy + документ .js — установить файл\n' +
            '!ownerlink <код> — привязать аккаунт как создателя (код — кнопка ниже)'}
        </p>
      </div>
        <div>
          <strong>Файловый менеджер функций</strong>
          <p className="muted">
            Загрузи .js с телефона — он попадёт в server/src/features,
            прежняя версия уйдёт в бекап. Функция подхватится автоматически.
          </p>
        </div>

        <button onClick={() => inputRef.current?.click()}>
          Загрузить файл
        </button>

        <input
          ref={inputRef}
          type="file"
          accept=".js"
          style={{ display: 'none' }}
          onChange={(event) => {
            uploadFile(event.target.files[0]);
            event.target.value = '';
          }}
        />
      </div>

      <div className="card row space-between">
        <div>
          <strong>Привязка создателя в WhatsApp</strong>
          <p className="muted">
            Если бот молчит на команды (WhatsApp подменил номер на LID) —
            получи код и отправь боту в личку команду ownerlink КОД со своим
            префиксом.
          </p>

          {ownerCode ? (
            <p className="muted">
              Твой код: <b>{ownerCode}</b> (действует 5 минут)
            </p>
          ) : null}
        </div>

        <button onClick={requestOwnerCode}>Получить код</button>
      </div>

      {notice ? <p className="muted">{notice}</p> : null}
      {error ? <p className="error">{error}</p> : null}

      <div className="grid">
        {files.map((file) => (
          <article className="card" key={file.name}>
            <div className="row space-between">
              <strong>{file.name}</strong>
              <span className="muted">
                {new Date(file.modifiedAt).toLocaleString()}
              </span>
            </div>

            <details
              onToggle={(event) => {
                if (event.target.open) loadBackups(file.name);
              }}
            >
              <summary>Бекапы</summary>

              {(backups[file.name] || []).length === 0 ? (
                <p className="muted">Бекапов нет.</p>
              ) : (
                (backups[file.name] || []).map((backup) => (
                  <div className="row space-between" key={backup.name}>
                    <span className="muted">{backup.name}</span>
                    <button onClick={() => restore(file.name, backup.name)}>
                      Восстановить
                    </button>
                  </div>
                ))
              )}
            </details>
          </article>
        ))}
      </div>
    </section>
  );
}