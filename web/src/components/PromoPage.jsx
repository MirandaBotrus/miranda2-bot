import { useEffect, useState } from 'react';

import { api } from '../api.js';

export default function PromoPage() {
  const [data, setData] = useState(null);
  const [step, setStep] = useState('hero');
  const [phone, setPhone] = useState('');
  const [groupLink, setGroupLink] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState('');

  useEffect(() => {
    api('/api/public/promo')
      .then(setData)
      .catch(() => setData({ promo: {}, waNumber: '' }));
  }, []);

  if (!data) {
    return (
      <main className="promo">
        <p className="muted">Загрузка...</p>
      </main>
    );
  }

  const promo = data.promo || {};

  async function submit(wantTest) {
    setError('');

    try {
      const r = await api('/api/public/promo/apply', {
        method: 'POST',
        body: { phone, groupLink, wantTest }
      });

      setResult(r.testResult || '');
      setStep('done');
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <main className="promo">
      <section className="card promo-hero">
        <div className="promo-logo">🤖</div>
        <h1>{promo.headline}</h1>
        <p className="muted">{promo.subtitle}</p>

        {step === 'hero' ? (
          <button className="promo-cta" onClick={() => setStep('form')}>
            {promo.cta || 'Запросить пробный период'}
          </button>
        ) : null}

        {step === 'form' ? (
          <div className="promo-form">
            <p>
              <strong>Шаг 1.</strong> Оставьте контакты для связи
            </p>

            <input
              placeholder="Ваш номер телефона"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />

            <input
              placeholder="Ссылка на вашу группу (необязательно)"
              value={groupLink}
              onChange={(e) => setGroupLink(e.target.value)}
            />

            {error ? <p className="error">{error}</p> : null}

            <div className="row">
              <button
                className="promo-cta"
                onClick={() => {
                  const digits = phone.replace(/\D/g, '');

                  if (digits.length < 7) {
                    return setError('Укажите корректный номер телефона');
                  }

                  setError('');
                  setStep('test');
                }}
              >
                Далее →
              </button>
            </div>
          </div>
        ) : null}

        {step === 'test' ? (
          <div className="promo-form">
            <p>
              <strong>Шаг 2.</strong> Хотите в тестовую группу — посмотреть
              бота в деле?
            </p>

            <div className="row">
              <button className="promo-cta" onClick={() => submit(true)}>
                Да, хочу в тест
              </button>
              <button className="ghost" onClick={() => submit(false)}>
                Не хочу в тест
              </button>
            </div>

            {error ? <p className="error">{error}</p> : null}
          </div>
        ) : null}

        {step === 'done' ? (
          <div className="promo-form">
            <p>✅ Заявка отправлена! Создатель свяжется с вами.</p>
            {result ? <p className="muted">{result}</p> : null}
          </div>
        ) : null}
      </section>

      <section className="promo-features">
        {(promo.features || []).map((feature, index) => (
          <div className="card" key={index}>
            {feature}
          </div>
        ))}
      </section>

      <footer className="promo-footer muted">
        Миранда Бот · умное управление WhatsApp-группами
      </footer>
    </main>
  );
}