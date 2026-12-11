'use client';

import { useScrollAnimation } from '@/hooks/use-scroll-animation';

export function ManifestoSection() {
  const ref = useScrollAnimation<HTMLElement>();

  return (
    <section
      ref={ref}
      style={{ backgroundColor: 'var(--color-paper)' }}
    >
      <div className="max-w-[1280px] mx-auto px-5 md:px-8 py-16 md:py-24">
        <div className="grid md:grid-cols-12 gap-8 md:gap-12 items-start">

          {/* Left: Eyebrow + Titel */}
          <div className="md:col-span-5" data-animate>
            <p className="eyebrow eyebrow-mute mb-4">Философия</p>
            <h2
              className="leading-[1.15]"
              style={{
                fontFamily: 'var(--font-serif)',
                fontSize:   'clamp(1.6rem, 3.5vw, 2.375rem)',
                color:      'var(--color-ink)',
              }}
            >
              Антиквариат —<br />это не просто вещи
            </h2>
          </div>

          {/* Right: Body text */}
          <div className="md:col-span-7 md:pt-2 space-y-5" data-animate>
            <p
              className="leading-[1.7]"
              style={{
                fontSize: 'clamp(0.9rem, 1.5vw, 1rem)',
                color:    'var(--color-ink-soft)',
              }}
            >
              Мы не торгуем случайными лотами. Каждый предмет проходит ручной
              отбор: проверку подлинности, оценку состояния, изучение происхождения.
            </p>
            <p
              className="leading-[1.7]"
              style={{
                fontSize: 'clamp(0.9rem, 1.5vw, 1rem)',
                color:    'var(--color-ink-soft)',
              }}
            >
              В галерее представлены винтажные украшения, посеребрённая посуда,
              часы и предметы декора XIX — середины XX века. Всё — из Европы,
              всё — с историей, которую мы знаем и рассказываем.
            </p>
          </div>

        </div>
      </div>
    </section>
  );
}
