# Homepage-Redesign-Port Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ersetze den `<main>`-Inhalt von `src/app/page.tsx` durch die 7 Sektionen des Modern-Luxe-Konzepts (`homepage-redesign.html`), verdrahtet mit echten DB-Daten.

**Architecture:** Frische `home/*`-Komponenten exakt nach Mockup; `page.tsx` fetcht alle Daten serverseitig und reicht Props durch. Animation via vorhandenem `useScrollAnimation`-Hook (GSAP Fade-in). Shell (SiteHeader/Footer/MobileTabBar/ChatWidget/CookieBanner) und Landing-Builder-Override-Branch bleiben unverändert.

**Tech Stack:** Next.js 16 (App Router, RSC), TypeScript, Tailwind v4, CSS-Vars (`globals.css`), `useScrollAnimation` (GSAP), `next/image`, vorhandene DB-Layer (`featuredProdukte`, `veroeffentlichtePosts`, `getMarketingStrings`), `POST /api/newsletter/subscribe`.

---

## File Map

| Aktion | Datei |
|---|---|
| **Modify** | `src/app/page.tsx` — Imports + Data-Fetch + JSX komplett ersetzen |
| **Delete** | `src/components/home/hero-logo-spotlight.tsx` (home-only, ersetzt) |
| **Delete** | `src/components/home/lumina-showcase.tsx` (home-only, entfällt) |
| **Delete** | `src/components/home/featured-collection.tsx` (home-only, ersetzt) |
| **Delete** | `src/components/home/curated-editions.tsx` (home-only, ersetzt) |
| **Delete** | `src/components/home/cta-banner.tsx` (home-only, ersetzt) |
| **Reuse** | `src/components/home/hero-editorial.tsx` → **NICHT verwendet** (zentriert, passt nicht zum Konzept-Layout) |
| **Create** | `src/components/home/hero-home.tsx` — Full-Bleed Hero, Text unten-links |
| **Modify** | `src/components/home/manifesto-section.tsx` — Konzept-Copy + 5/7-Grid |
| **Create** | `src/components/home/curated-selection.tsx` — 8 Produkt-Karten, 2/3/4-Col |
| **Create** | `src/components/home/atelier-band.tsx` — Cobalt-Band, admin-editierbar |
| **Create** | `src/components/home/journal-teasers.tsx` — 3 Journal-Cards, real |
| **Modify** | `src/components/home/testimonial-section.tsx` — marketing_strings + Dots |
| **Create** | `src/components/home/newsletter-signup.tsx` — Client-Form, echter Endpoint |

---

## Task 1: Hero-Home-Komponente

**Files:**
- Create: `src/components/home/hero-home.tsx`

- [ ] **1.1 Erstelle `hero-home.tsx`**

```tsx
'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';

interface HeroHomeProps {
  backgroundUrl?:      string;
  backgroundPoster?:   string;
  eyebrow?:            string;
  ctaPrimaryLabel?:    string;
  ctaPrimaryHref?:     string;
  ctaSecondaryLabel?:  string;
  ctaSecondaryHref?:   string;
}

function isVideo(url: string): boolean {
  return /\.(mp4|webm|mov)(\?|#|$)/i.test(url);
}

export function HeroHome({
  backgroundUrl     = '/images/hero-stack-1.jpg',
  backgroundPoster,
  eyebrow           = 'Винтажная галерея · Алматы',
  ctaPrimaryLabel   = 'Смотреть коллекцию',
  ctaPrimaryHref    = '/katalog',
  ctaSecondaryLabel = 'О галерее',
  ctaSecondaryHref  = '/about',
}: HeroHomeProps) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setMounted(true), 60);
    return () => clearTimeout(t);
  }, []);

  const showVideo = !!backgroundUrl && isVideo(backgroundUrl);

  return (
    <section
      className="relative min-h-[88vh] md:min-h-[640px] lg:min-h-[720px] flex items-end overflow-hidden"
      style={{ backgroundColor: 'var(--color-ink)' }}
    >
      {/* Background */}
      <div className="absolute inset-0">
        {showVideo ? (
          // eslint-disable-next-line jsx-a11y/media-has-caption
          <video
            autoPlay muted loop playsInline
            poster={backgroundPoster}
            className="w-full h-full object-cover"
            style={{ filter: 'saturate(0.85) contrast(1.05)' }}
          >
            <source src={backgroundUrl} type={`video/${backgroundUrl.split('.').pop()?.replace(/[?#].*$/, '')}`} />
          </video>
        ) : (
          <Image
            src={backgroundUrl}
            alt=""
            fill
            priority
            sizes="100vw"
            className="object-cover"
            style={{ filter: 'saturate(0.85) contrast(1.05)' }}
          />
        )}
      </div>

      {/* Gradient overlay — bottom-heavy für Text-Lesbarkeit */}
      <div
        aria-hidden
        className="absolute inset-0 pointer-events-none"
        style={{
          background: 'linear-gradient(to top, rgba(15,20,48,0.85) 0%, rgba(15,20,48,0.30) 50%, rgba(15,20,48,0.10) 100%)',
        }}
      />
      {/* Desktop: auch von links */}
      <div
        aria-hidden
        className="absolute inset-0 pointer-events-none hidden md:block"
        style={{
          background: 'linear-gradient(to right, rgba(15,20,48,0.80) 0%, rgba(15,20,48,0.40) 50%, transparent 100%)',
        }}
      />

      {/* Text block */}
      <div className="relative w-full max-w-[1280px] mx-auto px-5 md:px-8 pb-12 md:pb-20">
        <div
          className="max-w-[640px]"
          style={{
            opacity:    mounted ? 1 : 0,
            transform:  mounted ? 'translateY(0)' : 'translateY(16px)',
            transition: 'opacity 0.9s cubic-bezier(0.22,1,0.36,1), transform 0.9s cubic-bezier(0.22,1,0.36,1)',
          }}
        >
          <p
            className="mb-4"
            style={{
              fontFamily:    'var(--font-mono)',
              fontSize:      '10px',
              textTransform: 'uppercase',
              letterSpacing: '0.15em',
              color:         'rgba(245,241,234,0.70)',
            }}
          >
            {eyebrow}
          </p>

          <h1
            className="mb-4"
            style={{
              fontFamily: 'var(--font-display)',
              fontSize:   'clamp(2.75rem, 9vw, 4.5rem)',
              lineHeight: 1.02,
              color:      'var(--color-bone)',
            }}
          >
            Galerie<br />du Temps
          </h1>

          <p
            className="mb-8 leading-snug max-w-[460px]"
            style={{
              fontFamily: 'var(--font-serif)',
              fontStyle:  'italic',
              fontSize:   'clamp(1.1rem, 2.5vw, 1.5rem)',
              color:      'rgba(245,241,234,0.90)',
            }}
          >
            Каждый предмет — свидетель эпохи
          </p>

          <div className="flex flex-col sm:flex-row gap-3">
            <Link
              href={ctaPrimaryHref}
              className="btn-coral inline-flex items-center justify-center px-8 py-3.5 text-[13px] font-medium tracking-wide"
              style={{ borderRadius: 'var(--radius-vintage)' }}
            >
              {ctaPrimaryLabel}
            </Link>
            {ctaSecondaryLabel && ctaSecondaryHref && (
              <Link
                href={ctaSecondaryHref}
                className="inline-flex items-center justify-center px-8 py-3.5 text-[13px] font-medium tracking-wide transition-colors"
                style={{
                  border:       '1px solid rgba(245,241,234,0.40)',
                  color:        'var(--color-bone)',
                  borderRadius: 'var(--radius-vintage)',
                }}
                onMouseEnter={e => {
                  e.currentTarget.style.borderColor = 'var(--color-coral)';
                  e.currentTarget.style.color = 'var(--color-coral)';
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.borderColor = 'rgba(245,241,234,0.40)';
                  e.currentTarget.style.color = 'var(--color-bone)';
                }}
              >
                {ctaSecondaryLabel}
              </Link>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
```

- [ ] **1.2 TypeScript-Check**

```powershell
npx tsc --noEmit 2>&1 | Select-String "hero-home"
```

Erwartet: keine Ausgabe (0 Fehler in dieser Datei).

---

## Task 2: ManifestoSection umschreiben

**Files:**
- Modify: `src/components/home/manifesto-section.tsx`

- [ ] **2.1 Datei komplett ersetzen**

```tsx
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
```

- [ ] **2.2 TypeScript-Check**

```powershell
npx tsc --noEmit 2>&1 | Select-String "manifesto"
```

Erwartet: keine Ausgabe.

---

## Task 3: CuratedSelection-Komponente (neu)

**Files:**
- Create: `src/components/home/curated-selection.tsx`

- [ ] **3.1 Erstelle `curated-selection.tsx`**

```tsx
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
                    className="object-cover transition-transform duration-500"
                    style={{ filter: 'saturate(0.9) contrast(1.02)' }}
                    onMouseEnter={e => (e.currentTarget.style.transform = 'scale(1.03)')}
                    onMouseLeave={e => (e.currentTarget.style.transform = 'scale(1)')}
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
            className="inline-flex items-center gap-2 eyebrow transition-colors"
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
```

- [ ] **3.2 TypeScript-Check**

```powershell
npx tsc --noEmit 2>&1 | Select-String "curated-selection"
```

Erwartet: keine Ausgabe.

---

## Task 4: AtelierBand-Komponente (neu)

**Files:**
- Create: `src/components/home/atelier-band.tsx`

- [ ] **4.1 Erstelle `atelier-band.tsx`**

```tsx
'use client';

import Image from 'next/image';
import { useScrollAnimation } from '@/hooks/use-scroll-animation';

interface AtelierBandProps {
  eyebrow?: string;
  title?:   string;
  body?:    string;
  quote?:   string;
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
          {/* Overlay: bottom-to-top auf mobile, right-to-left auf desktop */}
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
              lineHeight:  'snug',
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
```

- [ ] **4.2 TypeScript-Check**

```powershell
npx tsc --noEmit 2>&1 | Select-String "atelier-band"
```

Erwartet: keine Ausgabe.

---

## Task 5: JournalTeasers-Komponente (neu)

**Files:**
- Create: `src/components/home/journal-teasers.tsx`

- [ ] **5.1 Erstelle `journal-teasers.tsx`**

```tsx
'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useScrollAnimation } from '@/hooks/use-scroll-animation';
import type { JournalPost } from '@/types/newsletter';

interface JournalTeasersProps {
  posts: JournalPost[];
}

export function JournalTeasers({ posts }: JournalTeasersProps) {
  const ref = useScrollAnimation<HTMLElement>();

  if (posts.length === 0) return null;

  return (
    <section ref={ref} style={{ backgroundColor: 'var(--color-paper-warm)' }}>
      <div className="max-w-[1280px] mx-auto px-5 md:px-8 py-16 md:py-24">

        {/* Header */}
        <div className="flex items-end justify-between mb-8 md:mb-12" data-animate>
          <div>
            <p className="eyebrow eyebrow-mute mb-2">Журнал</p>
            <h2
              style={{
                fontFamily: 'var(--font-serif)',
                fontSize:   'clamp(1.5rem, 3vw, 2.25rem)',
                lineHeight: 1.15,
                color:      'var(--color-ink)',
              }}
            >
              Истории вещей
            </h2>
          </div>
          <Link
            href="/journal"
            className="hidden sm:inline-flex eyebrow mb-1"
            style={{ color: 'var(--color-coral)' }}
          >
            Все статьи
          </Link>
        </div>

        {/* Cards grid: sm=2, lg=3 */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-8 md:gap-10" data-animate>
          {posts.map((post, i) => (
            <article
              key={post.id}
              className={`group cursor-pointer${i === 2 ? ' sm:col-span-2 lg:col-span-1' : ''}`}
            >
              <Link href={`/journal/${post.slug}`} className="block">
                <div
                  className="relative overflow-hidden mb-4"
                  style={{ aspectRatio: '16/10', borderRadius: 'var(--radius-card)' }}
                >
                  {post.cover_bild_url ? (
                    <Image
                      src={post.cover_bild_url}
                      alt={post.titel}
                      fill
                      sizes="(max-width:640px) 100vw, (max-width:1024px) 50vw, 33vw"
                      className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div style={{ width: '100%', height: '100%', background: 'var(--color-paper-cool)' }} />
                  )}
                </div>

                {post.veroeffentlicht_am && (
                  <p className="eyebrow eyebrow-mute mb-1.5">
                    {new Date(post.veroeffentlicht_am).toLocaleDateString('ru-RU', {
                      day: 'numeric', month: 'long', year: 'numeric',
                    })}
                  </p>
                )}

                <h3
                  className="leading-snug transition-colors duration-200 group-hover:text-[var(--color-coral)]"
                  style={{
                    fontFamily: 'var(--font-serif)',
                    fontSize:   'clamp(1rem, 2vw, 1.3125rem)',
                    color:      'var(--color-ink)',
                  }}
                >
                  {post.titel}
                </h3>
              </Link>
            </article>
          ))}
        </div>

      </div>
    </section>
  );
}
```

- [ ] **5.2 TypeScript-Check**

```powershell
npx tsc --noEmit 2>&1 | Select-String "journal-teasers"
```

Erwartet: keine Ausgabe.

---

## Task 6: TestimonialSection umschreiben

**Files:**
- Modify: `src/components/home/testimonial-section.tsx`

- [ ] **6.1 Datei komplett ersetzen**

```tsx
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
        <div className="flex justify-center gap-2 mt-8" data-animate>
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
```

- [ ] **6.2 TypeScript-Check**

```powershell
npx tsc --noEmit 2>&1 | Select-String "testimonial"
```

Erwartet: keine Ausgabe.

---

## Task 7: NewsletterSignup-Komponente (neu)

**Files:**
- Create: `src/components/home/newsletter-signup.tsx`

- [ ] **7.1 Erstelle `newsletter-signup.tsx`**

```tsx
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
            <p className="mt-3 text-[13px]" style={{ color: 'var(--color-coral-deep)' }}>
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
```

- [ ] **7.2 TypeScript-Check**

```powershell
npx tsc --noEmit 2>&1 | Select-String "newsletter-signup"
```

Erwartet: keine Ausgabe.

---

## Task 8: `page.tsx` verdrahten + alte Komponenten entfernen

**Files:**
- Modify: `src/app/page.tsx`
- Delete: `src/components/home/hero-logo-spotlight.tsx`
- Delete: `src/components/home/lumina-showcase.tsx`
- Delete: `src/components/home/featured-collection.tsx`
- Delete: `src/components/home/curated-editions.tsx`
- Delete: `src/components/home/cta-banner.tsx`

- [ ] **8.1 `page.tsx` komplett ersetzen**

```tsx
import type { Metadata } from "next";

import { HeroHome }          from "@/components/home/hero-home";
import { ManifestoSection }  from "@/components/home/manifesto-section";
import { CuratedSelection }  from "@/components/home/curated-selection";
import { AtelierBand }       from "@/components/home/atelier-band";
import { JournalTeasers }    from "@/components/home/journal-teasers";
import { TestimonialSection } from "@/components/home/testimonial-section";
import { NewsletterSignup }  from "@/components/home/newsletter-signup";

import { SiteHeader }         from "@/components/layout/site-header";
import { SiteFooter }         from "@/components/layout/site-footer";
import { MobileTabBarServer } from "@/components/layout/mobile-tab-bar-server";
import { CookieBanner }       from "@/components/cookie-banner";
import { ChatWidget }         from "@/components/ai/chat-widget";
import { LandingBlocks }      from "@/components/landing/landing-blocks";

import { featuredProdukte }      from "@/lib/db/produkte-public";
import { veroeffentlichtePosts } from "@/lib/db/journal";
import { getMarketingStrings }   from "@/lib/db/marketing-strings";
import { getDictionary, getLocale } from "@/i18n";
import { formatPreis }           from "@/lib/utils/preis";
import { landingStartseite }     from "@/lib/db/landing-pages";

export const metadata: Metadata = {
  title:       "Galerie du Temps — Винтажные сокровища с историей",
  description: "Кураторская подборка винтажных вещей. Алматы, Казахстан.",
};

export const revalidate = 3600;

export default async function HomePage() {
  const locale = await getLocale();

  // Landing-Builder-Override hat Vorrang
  const startseite = await landingStartseite().catch(() => null);
  if (startseite && (startseite.blocks?.length ?? 0) > 0) {
    const { t: _t } = await getDictionary();
    return (
      <div className="flex flex-col min-h-screen" style={{ background: "var(--color-paper)" }}>
        <SiteHeader />
        <main className="flex-1 pb-24 md:pb-0">
          <LandingBlocks blocks={startseite.blocks} locale={locale} />
        </main>
        <SiteFooter />
        <MobileTabBarServer />
        <ChatWidget />
        <CookieBanner />
      </div>
    );
  }

  const [produkte, journalPosts, strings] = await Promise.all([
    featuredProdukte(8).catch(() => []),
    veroeffentlichtePosts(3).catch(() => []),
    getMarketingStrings(
      [
        "home.hero.background_url",
        "home.hero.background_poster",
        "home.hero.eyebrow",
        "home.hero.cta_primary",
        "home.hero.cta_secondary",
        "home.atelier.eyebrow",
        "home.atelier.title",
        "home.atelier.body",
        "home.atelier.quote",
        "home.atelier.image",
        "home.testimonial.quote",
        "home.testimonial.author",
        "home.testimonial.meta",
      ],
      locale,
    ).catch(() => ({} as Record<string, string>)),
  ]);

  const products = produkte.map((p) => ({
    id:       String(p.id),
    name:     p.name,
    price:    formatPreis(p.preis, (p.waehrung as "KZT" | "EUR" | "USD" | "RUB" | undefined) ?? "KZT"),
    image:    p.hauptbild_url ?? null,
    slug:     p.slug,
    category: p.kategorie_name ?? undefined,
    era:      p.era ?? undefined,
  }));

  return (
    <div className="flex flex-col min-h-screen" style={{ background: "var(--color-paper)" }}>
      <SiteHeader />
      <main className="flex-1 pb-24 md:pb-0">

        <HeroHome
          backgroundUrl     = {strings["home.hero.background_url"] || undefined}
          backgroundPoster  = {strings["home.hero.background_poster"] || undefined}
          eyebrow           = {strings["home.hero.eyebrow"] || undefined}
          ctaPrimaryLabel   = {strings["home.hero.cta_primary"] || undefined}
          ctaSecondaryLabel = {strings["home.hero.cta_secondary"] || undefined}
          ctaSecondaryHref  = "/about"
          ctaPrimaryHref    = "/katalog"
        />

        <ManifestoSection />

        {products.length > 0 && <CuratedSelection products={products} />}

        <AtelierBand
          eyebrow  = {strings["home.atelier.eyebrow"] || undefined}
          title    = {strings["home.atelier.title"]   || undefined}
          body     = {strings["home.atelier.body"]    || undefined}
          quote    = {strings["home.atelier.quote"]   || undefined}
          imageUrl = {strings["home.atelier.image"]   || undefined}
        />

        <JournalTeasers posts={journalPosts} />

        <TestimonialSection
          quote  = {strings["home.testimonial.quote"]  || undefined}
          author = {strings["home.testimonial.author"] || undefined}
          meta   = {strings["home.testimonial.meta"]   || undefined}
        />

        <NewsletterSignup />

      </main>
      <SiteFooter />
      <MobileTabBarServer />
      <ChatWidget />
      <CookieBanner />
    </div>
  );
}
```

- [ ] **8.2 Alte Komponenten-Dateien löschen**

```powershell
Remove-Item src/components/home/hero-logo-spotlight.tsx
Remove-Item src/components/home/lumina-showcase.tsx
Remove-Item src/components/home/featured-collection.tsx
Remove-Item src/components/home/curated-editions.tsx
Remove-Item src/components/home/cta-banner.tsx
```

- [ ] **8.3 TypeScript-Check (ganzes Projekt)**

```powershell
npx tsc --noEmit 2>&1 | head -40
```

Erwartet: 0 Fehler. Bei Fehlern: Fehlermeldung lesen und gezielt beheben (meistens fehlende Props oder falsche Typen).

- [ ] **8.4 Lint**

```powershell
npx eslint src/app/page.tsx src/components/home/ --max-warnings 0 2>&1 | tail -5
```

Erwartet: `0 errors, 0 warnings`.

---

## Task 9: Visuell verifizieren + Commit

- [ ] **9.1 Dev-Server starten (Hintergrund)**

```powershell
Start-Process -NoNewWindow npm -ArgumentList "run","dev","--","--port","3005"
```

Warte ~15s bis der Server ready ist.

- [ ] **9.2 Seite prüfen (per Browser oder Preview-MCP)**

Öffne `http://localhost:3005` und verifiziere:

1. Hero — Full-Bleed Bild, Titel „Galerie / du Temps" unten-links, 2 CTAs.
2. Manifest — heller Paper-BG, 5/7-Grid, Konzept-Copy.
3. CuratedSelection — bone-BG, 2/3/4-Col-Grid, Produkt-Karten mit Eyebrow+Titel+Preis+Era.
4. AtelierBand — cobalt-deep, Bild links (Desktop) / oben (Mobile), Coral-Border-Zitat.
5. JournalTeasers — paper-warm, 3 Cards mit Datum, korrekte Links `/journal/[slug]`.
6. Testimonials — Paper-BG, zentriertes Zitat, 3 Dots (erster coral).
7. Newsletter — bone-BG, Form sendet an `/api/newsletter/subscribe`, Success-State erscheint.
8. Hover-States: Produkt-Titel coral, Journal-Titel coral, Outline-Button border+text coral.
9. Mobile 430px: kein Overflow, Tab-Bar überdeckt kein Inhalt (pb-24).

- [ ] **9.3 Build-Check**

```powershell
npx next build 2>&1 | Select-String "error|Error|failed|Failed" | head -20
```

Erwartet: Keine Error-Zeilen. (Warnungen aus Legacy-Code sind ok.)

- [ ] **9.4 Commit + Push**

Datum UTC holen und `PROJECT_STATE.md`-Changelog-Eintrag oben einfügen:

```
- 2026-06-01 HH:MM UTC · `(dieser Commit)` · feat(home): Homepage-Redesign-Port —
  Modern-Luxe (7 Sektionen). Hero (BG-Bild, Italiana-H1 unten-links), Manifest
  (5/7-Grid, RU-Copy), CuratedSelection (8 Produkte 2/3/4-Col), AtelierBand
  (cobalt-deep, admin-editierbar via marketing_strings), JournalTeasers (3 real),
  TestimonialSection (marketing_strings + 3 Dots), NewsletterSignup (Brevo-Endpoint).
  Entfernt: HeroLogoSpotlight, LuminaShowcase, FeaturedCollection, CuratedEditions,
  CTABanner (alle home-only). hero-editorial.tsx bleibt (nicht genutzt auf Home,
  evtl. für andere Seiten).
```

```powershell
git add src/app/page.tsx src/components/home/ PROJECT_STATE.md
git add --update  # staged deletions der gelöschten Dateien
git commit -m "feat(home): Homepage-Redesign-Port — Modern-Luxe (7 Sektionen)

- HeroHome: Full-Bleed BG-Bild, Italiana H1 unten-links, 2 CTAs, admin-konfig.
- ManifestoSection: 5/7-Grid, Konzept-Copy (statisch RU)
- CuratedSelection: 8 Produkte 2/3/4-Col, Eyebrow+Era, real DB
- AtelierBand: cobalt-deep, 2-Col Bild+Text, Coral-Blockquote, marketing_strings
- JournalTeasers: 3 Posts real (veroeffentlichtePosts), paper-warm
- TestimonialSection: marketing_strings + 3-Dot Indicator
- NewsletterSignup: Brevo-Endpoint, Success/Error-State, kein alert()
- Entfernt (home-only): HeroLogoSpotlight, LuminaShowcase, FeaturedCollection,
  CuratedEditions, CTABanner

Co-Authored-By: Claude Sonnet 4.6 <noreply@anthropic.com>"
git push
```

---

## Self-Review

**Spec-Coverage:**
- Hero (BG-Bild/Video, Italiana-H1, admin-via marketing_strings) → Task 1 + 8 ✓
- Manifest (5/7-Grid, statisch RU) → Task 2 ✓
- CuratedSelection (8 Produkte, 2/3/4-Col, Eyebrow+Era, Placeholder) → Task 3 ✓
- AtelierBand (cobalt-deep, admin-editierbar) → Task 4 ✓
- JournalTeasers (real, paper-warm, leer=ausblenden) → Task 5 ✓
- Testimonials (marketing_strings, Fallback, 3 Dots) → Task 6 ✓
- NewsletterSignup (echter Endpoint, Success/Error) → Task 7 ✓
- page.tsx-Verdrahtung + alte Komponenten löschen → Task 8 ✓
- Visuell verifizieren + Commit + Push → Task 9 ✓
- Landing-Builder-Override-Branch: in Task 8 beibehalten ✓
- Keine Unsplash-URLs: alle Bild-Fallbacks auf `/images/hero-stack-*.jpg` ✓
- pb-24 (Tab-Bar-Abstand): in page.tsx `pb-24 md:pb-0` ✓

**Placeholder-Scan:** Keine TBD/TODO/„implement later". Alle Code-Blöcke vollständig.

**Type-Konsistenz:**
- `Product`-Interface in Task 3 definiert, genau so in Task 8 gemappt (`id: String(p.id)`, `era: p.era ?? undefined`) ✓
- `JournalPost` aus `@/types/newsletter` — korrekt genutzt in Task 5 ✓
- `TestimonialSection`-Props in Task 6 definiert (`quote/author/meta`), genau so in Task 8 übergeben ✓
- `AtelierBand`-Props in Task 4 definiert, genau so in Task 8 ✓
