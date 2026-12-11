'use client';

import { useScrollAnimation } from '@/hooks/use-scroll-animation';

interface TestimonialSectionProps {
  quote?:  string;
  author?: string;
  meta?:   string;
}

export function TestimonialSection({
  quote  = '«Часы 1923 года пришли в идеальном состоянии. Сертификат подлинности, история владельцев — всё как в музее, только дома»',
  author = 'Анна К.',
  meta   = 'Алматы · Постоянный клиент',
}: TestimonialSectionProps) {
  const ref = useScrollAnimation<HTMLElement>();

  return (
    <section ref={ref} style={{ backgroundColor: 'var(--color-paper)' }}>
      <div className="max-w-[1280px] mx-auto px-5 md:px-8 py-16 md:py-24">

        <p className="eyebrow eyebrow-mute mb-8 text-center" data-animate>Отзывы</p>

        <div className="max-w-[760px] mx-auto text-center" data-animate>
          <blockquote
            className="mb-6 leading-[1.4]"
            style={{
              fontFamily: 'var(--font-serif)',
              fontStyle:  'italic',
              fontSize:   'clamp(1.2rem, 3vw, 1.875rem)',
              color:      'var(--color-ink)',
            }}
          >
            {quote}
          </blockquote>

          <p style={{ fontSize: '13px', fontWeight: 500, color: 'var(--color-ink)' }}>
            {author}
          </p>
          <p
            className="mt-1"
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize:   '10px',
              color:      'var(--color-ink-mute)',
            }}
          >
            {meta}
          </p>
        </div>

        {/* 3-Dot Pagination indicator */}
        <div className="flex justify-center gap-2 mt-8" data-animate aria-hidden="true">
          <span
            className="block w-1.5 h-1.5 rounded-full"
            style={{ background: 'var(--color-coral)' }}
          />
          <span
            className="block w-1.5 h-1.5 rounded-full"
            style={{ background: 'var(--color-line)' }}
          />
          <span
            className="block w-1.5 h-1.5 rounded-full"
            style={{ background: 'var(--color-line)' }}
          />
        </div>

      </div>
    </section>
  );
}
