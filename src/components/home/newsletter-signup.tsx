'use client';

import { useState } from 'react';
import { useScrollAnimation } from '@/hooks/use-scroll-animation';

export function NewsletterSignup() {
  const ref = useScrollAnimation<HTMLElement>();
  const [email,   setEmail]   = useState('');
  const [status,  setStatus]  = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [errMsg,  setErrMsg]  = useState('');

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (status === 'loading') return;
    setStatus('loading');
    setErrMsg('');

    try {
      const res = await fetch('/api/newsletter/subscribe', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ email, quelle: 'home-footer' }),
      });
      if (res.ok) {
        setStatus('success');
        setEmail('');
      } else {
        const data = await res.json().catch(() => ({}));
        setStatus('error');
        setErrMsg(data.error ?? 'Ошибка. Попробуйте ещё раз.');
      }
    } catch {
      setStatus('error');
      setErrMsg('Ошибка сети. Попробуйте ещё раз.');
    }
  }

  return (
    <section
      ref={ref}
      style={{
        backgroundColor: 'var(--color-bone)',
        borderTop:       '1px solid var(--color-line)',
      }}
    >
      <div className="max-w-[1280px] mx-auto px-5 md:px-8 py-16 md:py-24">
        <div className="max-w-[560px] mx-auto text-center" data-animate>

          <h2
            className="mb-3"
            style={{
              fontFamily: 'var(--font-serif)',
              fontSize:   'clamp(1.5rem, 3vw, 2.25rem)',
              lineHeight: 1.15,
              color:      'var(--color-ink)',
            }}
          >
            Будьте первыми
          </h2>
          <p
            className="mb-7 leading-relaxed"
            style={{
              fontSize: 'clamp(0.875rem, 1.5vw, 1rem)',
              color:    'var(--color-ink-soft)',
            }}
          >
            Новые поступления — раз в неделю. Без спама, только избранное.
          </p>

          {status === 'success' ? (
            <p
              className="py-4"
              style={{
                fontFamily: 'var(--font-serif)',
                fontStyle:  'italic',
                fontSize:   '1.125rem',
                color:      'var(--color-coral)',
              }}
            >
              Спасибо! Проверьте почту для подтверждения.
            </p>
          ) : (
            <form
              onSubmit={handleSubmit}
              className="flex flex-col sm:flex-row gap-3"
              noValidate
            >
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="Ваш email"
                required
                disabled={status === 'loading'}
                aria-label="Ваш email"
                className="flex-1 px-4 text-[14px] transition-colors"
                style={{
                  background:   'var(--color-paper)',
                  border:       '1px solid var(--color-line)',
                  borderRadius: 'var(--radius-vintage)',
                  padding:      '0.875rem 1rem',
                  color:        'var(--color-ink)',
                  outline:      'none',
                }}
                onFocus={e  => (e.target.style.borderColor = 'var(--color-coral)')}
                onBlur={e   => (e.target.style.borderColor = 'var(--color-line)')}
              />
              <button
                type="submit"
                disabled={status === 'loading'}
                aria-busy={status === 'loading'}
                className="btn-coral whitespace-nowrap text-[13px] font-medium tracking-wide"
                style={{
                  padding:      '0.875rem 1.75rem',
                  borderRadius: 'var(--radius-vintage)',
                  opacity:      status === 'loading' ? 0.7 : 1,
                }}
              >
                {status === 'loading' ? '...' : 'Подписаться'}
              </button>
            </form>
          )}

          {status === 'error' && (
            <p role="alert" className="mt-3 text-[13px]" style={{ color: 'var(--color-coral-deep)' }}>
              {errMsg}
            </p>
          )}

          <p
            className="mt-4"
            style={{
              fontFamily:    'var(--font-mono)',
              fontSize:      '9px',
              textTransform: 'uppercase',
              letterSpacing: '0.15em',
              color:         'var(--color-ink-mute)',
            }}
          >
            Можно отписаться в любой момент
          </p>

        </div>
      </div>
    </section>
  );
}
