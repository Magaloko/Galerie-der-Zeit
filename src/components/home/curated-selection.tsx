'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useScrollAnimation } from '@/hooks/use-scroll-animation';

interface Product {
  id:        string;
  name:      string;
  price:     string;
  image:     string | null;
  slug:      string;
  category?: string;
  era?:      string;
}

interface CuratedSelectionProps {
  products: Product[];
}

function ProductImagePlaceholder() {
  return (
    <div
      className="absolute inset-0 flex items-center justify-center"
      style={{
        background: 'linear-gradient(135deg, var(--color-paper-warm) 0%, var(--color-paper-cool) 100%)',
      }}
    >
      <span
        className="text-[10px] uppercase px-3 py-1.5"
        style={{
          letterSpacing: '0.22em',
          color:         'var(--color-ink-mute)',
          background:    'rgba(255,255,255,0.85)',
          border:        '1px solid var(--color-line)',
        }}
      >
        Без фото
      </span>
    </div>
  );
}

export function CuratedSelection({ products }: CuratedSelectionProps) {
  const ref = useScrollAnimation<HTMLElement>();

  if (products.length === 0) return null;

  return (
    <section ref={ref} style={{ backgroundColor: 'var(--color-bone)' }}>
      <div className="max-w-[1280px] mx-auto px-5 md:px-8 py-16 md:py-24">

        {/* Header */}
        <div className="flex items-end justify-between mb-8 md:mb-12" data-animate>
          <div>
            <p className="eyebrow eyebrow-mute mb-2">Избранное</p>
            <h2
              style={{
                fontFamily: 'var(--font-serif)',
                fontSize:   'clamp(1.5rem, 3vw, 2.25rem)',
                lineHeight: 1.15,
                color:      'var(--color-ink)',
              }}
            >
              Текущая подборка
            </h2>
          </div>
          <Link
            href="/katalog"
            className="hidden sm:inline-flex eyebrow mb-1"
            style={{ color: 'var(--color-coral)' }}
          >
            Весь каталог
          </Link>
        </div>

        {/* Product grid */}
        <div
          className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-3 gap-y-8 md:gap-x-6 md:gap-y-12"
          data-animate
        >
          {products.map((p) => (
            <Link
              key={p.id}
              href={`/katalog/${p.slug}`}
              className="group cursor-pointer block"
            >
              <div
                className="relative overflow-hidden mb-3"
                style={{
                  aspectRatio:  '4/5',
                  borderRadius: 'var(--radius-card)',
                  background:   'var(--color-paper-warm)',
                }}
              >
                {p.image ? (
                  <Image
                    src={p.image}
                    alt={p.name}
                    fill
                    sizes="(max-width:640px) 50vw, (max-width:1024px) 33vw, 25vw"
                    className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                    style={{ filter: 'saturate(0.9) contrast(1.02)' }}
                  />
                ) : (
                  <ProductImagePlaceholder />
                )}
              </div>

              {p.category && (
                <p className="eyebrow eyebrow-mute mb-1">{p.category}</p>
              )}

              <h3
                className="mb-1 leading-tight transition-colors duration-200 group-hover:text-[var(--color-coral)]"
                style={{
                  fontFamily: 'var(--font-serif)',
                  fontSize:   'clamp(0.9rem, 1.8vw, 1.125rem)',
                  color:      'var(--color-ink)',
                }}
              >
                {p.name}
              </h3>

              <p style={{ fontSize: '13px', color: 'var(--color-ink-soft)' }}>{p.price}</p>

              {p.era && (
                <p
                  className="mt-0.5"
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize:   '10px',
                    color:      'var(--color-ink-mute)',
                  }}
                >
                  {p.era}
                </p>
              )}
            </Link>
          ))}
        </div>

        {/* Bottom CTA */}
        <div className="mt-12 text-center" data-animate>
          <Link
            href="/katalog"
            className="inline-flex items-center gap-2 eyebrow"
            style={{
              border:       '1px solid var(--color-ink)',
              color:        'var(--color-ink)',
              borderRadius: 'var(--radius-vintage)',
              padding:      '0.875rem 2rem',
            }}
            onMouseEnter={e => {
              (e.currentTarget as HTMLElement).style.borderColor = 'var(--color-coral)';
              (e.currentTarget as HTMLElement).style.color = 'var(--color-coral)';
            }}
            onMouseLeave={e => {
              (e.currentTarget as HTMLElement).style.borderColor = 'var(--color-ink)';
              (e.currentTarget as HTMLElement).style.color = 'var(--color-ink)';
            }}
          >
            Показать весь каталог
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden>
              <path d="M6 2L10 6M10 6L6 10M10 6H2" stroke="currentColor" strokeWidth="1.2" />
            </svg>
          </Link>
        </div>

      </div>
    </section>
  );
}
