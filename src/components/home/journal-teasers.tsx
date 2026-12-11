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
