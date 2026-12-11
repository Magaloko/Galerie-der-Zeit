'use client';

import Image from 'next/image';
import { useScrollAnimation } from '@/hooks/use-scroll-animation';

interface AtelierBandProps {
  eyebrow?:  string;
  title?:    string;
  body?:     string;
  quote?:    string;
  imageUrl?: string;
}

export function AtelierBand({
  eyebrow  = 'Ателье',
  title    = 'Ручной отбор',
  body     = 'Мы лично осматриваем каждый лот, проверяем клейма, оцениваем сохранность и устанавливаем происхождение. Никаких посредников — только прямые связи с европейскими аукционными домами и частными коллекциями.',
  quote    = '«Мы находим то, что невозможно воспроизвести»',
  imageUrl = '/images/hero-stack-3.jpg',
}: AtelierBandProps) {
  const ref = useScrollAnimation<HTMLElement>();

  return (
    <section
      ref={ref}
      className="relative overflow-hidden"
      style={{ backgroundColor: 'var(--color-cobalt-deep)' }}
    >
      <div className="max-w-[1280px] mx-auto md:grid md:grid-cols-2 md:items-stretch">

        {/* Image */}
        <div className="relative h-56 md:h-auto md:min-h-[460px]" data-animate>
          <Image
            src={imageUrl}
            alt="Мастерская"
            fill
            sizes="(max-width:768px) 100vw, 50vw"
            className="object-cover"
            style={{ opacity: 0.7 }}
          />
          {/* Overlay: bottom-to-top on mobile, right-to-left on desktop */}
          <div
            aria-hidden
            className="absolute inset-0 md:hidden"
            style={{ background: 'linear-gradient(to top, var(--color-cobalt-deep) 0%, rgba(20,26,77,0.40) 60%, transparent 100%)' }}
          />
          <div
            aria-hidden
            className="absolute inset-0 hidden md:block"
            style={{ background: 'linear-gradient(to right, transparent 0%, var(--color-cobalt-deep) 100%)' }}
          />
        </div>

        {/* Text */}
        <div
          className="relative px-5 md:px-12 py-14 md:py-20 flex flex-col justify-center"
          data-animate
        >
          <p className="eyebrow eyebrow-light mb-4">{eyebrow}</p>

          <h2
            className="mb-5"
            style={{
              fontFamily: 'var(--font-serif)',
              fontSize:   'clamp(1.75rem, 3.5vw, 2.5rem)',
              lineHeight: 1.12,
              color:      'var(--color-bone)',
            }}
          >
            {title}
          </h2>

          <p
            className="mb-8 leading-[1.7] max-w-[460px]"
            style={{
              fontSize: 'clamp(0.875rem, 1.5vw, 1rem)',
              color:    'rgba(245,241,234,0.80)',
            }}
          >
            {body}
          </p>

          <blockquote
            className="pl-5 max-w-[420px]"
            style={{
              fontFamily:  'var(--font-serif)',
              fontStyle:   'italic',
              fontSize:    'clamp(1.1rem, 2.2vw, 1.375rem)',
              lineHeight:  1.4,
              color:       'rgba(245,241,234,0.90)',
              borderLeft:  '2px solid var(--color-coral)',
            }}
          >
            {quote}
          </blockquote>
        </div>

      </div>
    </section>
  );
}
