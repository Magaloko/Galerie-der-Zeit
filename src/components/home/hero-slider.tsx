'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import type { Hero } from '@/lib/db/heros';
import { sanitizeAdminHtml } from '@/lib/utils/sanitize-html';

interface HeroSliderProps {
  slides: Hero[];
}

function isVideo(url: string) {
  return /\.(mp4|webm|mov)(\?|#|$)/i.test(url);
}

/** Einzelner Slide-Hintergrund (Bild oder Video mit Ken-Burns). */
function SlideBackground({ hero, active }: { hero: Hero; active: boolean }) {
  const showVideo = !!hero.hintergrund_url && isVideo(hero.hintergrund_url);
  return (
    <div
      className="absolute inset-0 transition-opacity duration-[800ms] ease-in-out"
      style={{ opacity: active ? 1 : 0 }}
    >
      {showVideo ? (
        <video
          autoPlay muted loop playsInline
          poster={hero.hintergrund_poster ?? undefined}
          className="w-full h-full object-cover"
          style={{ filter: 'saturate(0.85) contrast(1.05)' }}
        >
          <source src={hero.hintergrund_url} />
        </video>
      ) : (
        <Image
          src={hero.hintergrund_url || '/images/hero-stack-1.jpg'}
          alt=""
          fill
          priority={active}
          sizes="100vw"
          className="object-cover"
          style={{
            filter: 'saturate(0.85) contrast(1.05)',
            animation: active ? 'hero-kb 18s ease-in-out infinite alternate' : 'none',
          }}
        />
      )}
    </div>
  );
}

export function HeroSlider({ slides }: HeroSliderProps) {
  const [current, setCurrent] = useState(0);
  const [mounted, setMounted] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pointerStart = useRef<number | null>(null);

  useEffect(() => { setMounted(true); }, []);

  /* Mobile: CTA-Zeile über die fixe Bottom-Tab-Bar heben (sonst verdeckt) */
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const onChange = () => setIsMobile(mq.matches);
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const count = slides.length;
  const multi = count > 1;

  const goTo = useCallback((idx: number) => {
    setCurrent(((idx % count) + count) % count);
  }, [count]);

  const next = useCallback(() => goTo(current + 1), [goTo, current]);
  const prev = useCallback(() => goTo(current - 1), [goTo, current]);

  // Auto-Advance (nur bei mehreren Slides + Tab sichtbar)
  const startTimer = useCallback(() => {
    if (!multi) return;
    timerRef.current = setInterval(next, 6000);
  }, [multi, next]);

  const stopTimer = useCallback(() => {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
  }, []);

  useEffect(() => {
    startTimer();
    const onVis = () => { document.hidden ? stopTimer() : startTimer(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { stopTimer(); document.removeEventListener('visibilitychange', onVis); };
  }, [startTimer, stopTimer]);

  // Swipe (Pointer Events)
  const onPointerDown = (e: React.PointerEvent) => { pointerStart.current = e.clientX; };
  const onPointerUp   = (e: React.PointerEvent) => {
    if (pointerStart.current === null) return;
    const dx = e.clientX - pointerStart.current;
    pointerStart.current = null;
    if (Math.abs(dx) < 50) return;
    stopTimer();
    dx < 0 ? next() : prev();
  };

  const hero = slides[current] ?? slides[0];
  if (!hero) return null;

  return (
    <section
      className="relative min-h-[88vh] md:min-h-[640px] lg:min-h-[720px] flex items-end overflow-hidden"
      style={{ backgroundColor: 'var(--color-ink)' }}
      onMouseEnter={multi ? stopTimer : undefined}
      onMouseLeave={multi ? startTimer : undefined}
      onPointerDown={multi ? onPointerDown : undefined}
      onPointerUp={multi ? onPointerUp : undefined}
    >
      {/* Alle Slide-Hintergründe gestapelt, Fade via opacity */}
      {slides.map((s, i) => (
        <SlideBackground key={s.id} hero={s} active={i === current} />
      ))}

      {/* Gradient overlays */}
      <div aria-hidden className="absolute inset-0 pointer-events-none" style={{
        background: 'linear-gradient(to top, rgba(15,20,48,0.85) 0%, rgba(15,20,48,0.30) 50%, rgba(15,20,48,0.10) 100%)',
      }} />
      <div aria-hidden className="absolute inset-0 pointer-events-none hidden md:block" style={{
        background: 'linear-gradient(to right, rgba(15,20,48,0.80) 0%, rgba(15,20,48,0.40) 50%, transparent 100%)',
      }} />

      {/* Pfeile (nur bei 2+ Slides, nur Desktop) */}
      {multi && (
        <>
          <button
            aria-label="Предыдущий слайд"
            onClick={() => { stopTimer(); prev(); }}
            className="absolute left-4 top-1/2 -translate-y-1/2 z-20 hidden md:flex items-center justify-center w-10 h-10 rounded-full transition-colors"
            style={{ background: 'rgba(255,255,255,0.15)', color: 'white' }}
          >
            ‹
          </button>
          <button
            aria-label="Следующий слайд"
            onClick={() => { stopTimer(); next(); }}
            className="absolute right-4 top-1/2 -translate-y-1/2 z-20 hidden md:flex items-center justify-center w-10 h-10 rounded-full transition-colors"
            style={{ background: 'rgba(255,255,255,0.15)', color: 'white' }}
          >
            ›
          </button>
        </>
      )}

      {/* Text-Content */}
      <div
        className="relative z-10 w-full max-w-[1280px] mx-auto px-5 md:px-8 pb-12 md:pb-16"
        style={isMobile ? { paddingBottom: "calc(3rem + var(--public-tabbar-h))" } : undefined}
      >
        {hero.inhalt_html ? (
          <div
            className="hero-custom-html"
            style={{
              opacity: mounted ? 1 : 0,
              transition: 'opacity 0.9s cubic-bezier(0.22,1,0.36,1)',
            }}
            dangerouslySetInnerHTML={{ __html: sanitizeAdminHtml(hero.inhalt_html) }}
          />
        ) : (
        <div
          className="max-w-[640px]"
          style={{
            opacity: mounted ? 1 : 0,
            transform: mounted ? 'translateY(0)' : 'translateY(16px)',
            transition: 'opacity 0.9s cubic-bezier(0.22,1,0.36,1), transform 0.9s cubic-bezier(0.22,1,0.36,1)',
          }}
        >
          {hero.eyebrow && (
            <p className="mb-4" style={{
              fontFamily: 'var(--font-mono)', fontSize: '10px',
              textTransform: 'uppercase', letterSpacing: '0.15em',
              color: 'rgba(245,241,234,0.70)',
            }}>
              {hero.eyebrow}
            </p>
          )}

          <h1 className="mb-4" style={{
            fontFamily: 'var(--font-display)',
            fontSize: 'clamp(2.75rem, 9vw, 4.5rem)',
            lineHeight: 1.02, color: 'var(--color-bone)',
          }}>
            {hero.titel_oben}
            {hero.titel_unten && <><br />{hero.titel_unten}</>}
          </h1>

          {hero.untertitel && (
            <p className="mb-8 leading-snug max-w-[460px]" style={{
              fontFamily: 'var(--font-serif)', fontStyle: 'italic',
              fontSize: 'clamp(1.1rem, 2.5vw, 1.5rem)',
              color: 'rgba(245,241,234,0.90)',
            }}>
              {hero.untertitel}
            </p>
          )}

          <div className="flex flex-col sm:flex-row gap-3">
            {hero.cta1_text && (
              <Link href={hero.cta1_href} className="btn-coral inline-flex items-center justify-center px-8 py-3.5 text-[13px] font-medium tracking-wide"
                style={{ borderRadius: 'var(--radius-vintage)' }}>
                {hero.cta1_text}
              </Link>
            )}
            {hero.cta2_text && hero.cta2_href && (
              <Link href={hero.cta2_href}
                className="inline-flex items-center justify-center px-8 py-3.5 text-[13px] font-medium tracking-wide transition-colors"
                style={{ border: '1px solid rgba(245,241,234,0.40)', color: 'var(--color-bone)', borderRadius: 'var(--radius-vintage)' }}
                onMouseEnter={e => { e.currentTarget.style.borderColor = 'var(--color-coral)'; e.currentTarget.style.color = 'var(--color-coral)'; }}
                onMouseLeave={e => { e.currentTarget.style.borderColor = 'rgba(245,241,234,0.40)'; e.currentTarget.style.color = 'var(--color-bone)'; }}
              >
                {hero.cta2_text}
              </Link>
            )}
          </div>
        </div>
        )}
      </div>

      {/* Dots (nur bei 2+ Slides) */}
      {multi && (
        <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-10 flex gap-2" aria-hidden>
          {slides.map((_, i) => (
            <button
              key={i}
              onClick={() => { stopTimer(); goTo(i); }}
              className="w-1.5 h-1.5 rounded-full transition-all duration-300"
              style={{ background: i === current ? 'var(--color-coral)' : 'rgba(255,255,255,0.45)' }}
            />
          ))}
        </div>
      )}

      {/* Ken Burns Keyframes */}
      <style jsx>{`
        @keyframes hero-kb {
          0%   { transform: scale(1)    translate(0, 0); }
          100% { transform: scale(1.06) translate(-1%, -1%); }
        }
      `}</style>
    </section>
  );
}
