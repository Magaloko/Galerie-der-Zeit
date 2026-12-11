# Hero-Manager Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dediziertes Admin-Modul `/app/heros` zum Verwalten mehrerer Hero-Slides mit Auto-Advance-Slider (Fade + Ken Burns) auf der Homepage.

**Architecture:** Neue DB-Tabelle `sebo.heros` mit eigenem DB-Layer und Server Actions. Homepage: `HeroSlider` Client-Component ersetzt `HeroHome` (1 Hero = kein Slider-UI, 2+ = Auto-Advance + Fade/Ken-Burns + Dots + Pfeile + Swipe). Admin: Split-View (Server Component lädt Daten, Client Component `HeroManager` hält Selected-State, linkes Panel mit dnd-kit-Drag-Reorder, rechtes Panel Editor + Live-Mini-Vorschau).

**Tech Stack:** Next.js 16 App Router, TypeScript, Tailwind v4, `@dnd-kit/core ^6.3.1` + `@dnd-kit/sortable ^10.0.0` (bereits installiert), `SingleMediaUpload` (`tone="app"`), Server Actions mit `requireAdminSession`, Vitest für DB-Layer-Unit-Tests.

---

## File Map

| Aktion | Datei |
|---|---|
| **Create** | `sql/065_heros.sql` — DDL + RLS + Seed |
| **Create** | `src/lib/db/heros.ts` — DB-Layer (CRUD + aktiveHeros) |
| **Create** | `src/lib/__tests__/heros.test.ts` — Vitest Unit-Tests |
| **Create** | `src/components/home/hero-slider.tsx` — öffentlicher Slider |
| **Modify** | `src/app/page.tsx` — HeroSlider + aktiveHeros statt HeroHome |
| **Delete** | `src/components/home/hero-home.tsx` — ersetzt durch HeroSlider |
| **Create** | `src/app/(admin)/admin/heros/actions.ts` — Server Actions |
| **Create** | `src/app/(admin)/admin/heros/hero-manager.tsx` — Client: Split-View |
| **Create** | `src/app/(admin)/admin/heros/page.tsx` — Server Component |
| **Create** | `src/app/app/(modules)/heros/page.tsx` — /app Re-Export |
| **Modify** | `src/lib/app-modules.ts` — heros-Modul-Eintrag |

---

## Task 1: DB-Migration + sebo.heros Tabelle

**Files:**
- Create: `sql/065_heros.sql`
- Apply via: `mcp__supabase__apply_migration` (oder `mcp__supabase__execute_sql`)

- [ ] **1.1 Migration-Datei erstellen**

```sql
-- sql/065_heros.sql
-- Hero-Slides für die Homepage. Mehrere aktive Heros → Slider mit Auto-Advance.

CREATE TABLE IF NOT EXISTS sebo.heros (
  id                 SERIAL PRIMARY KEY,
  name               TEXT NOT NULL DEFAULT '',      -- interner Admin-Name (nicht öffentlich)
  aktiv              BOOLEAN NOT NULL DEFAULT true,
  position           INTEGER NOT NULL DEFAULT 0,    -- ASC Sortierung
  hintergrund_url    TEXT NOT NULL DEFAULT '',      -- /uploads/... oder extern
  hintergrund_poster TEXT,                          -- Poster-Bild für Video (optional)
  eyebrow            TEXT NOT NULL DEFAULT '',
  titel_oben         TEXT NOT NULL DEFAULT '',      -- Zeile 1 (Italiana)
  titel_unten        TEXT NOT NULL DEFAULT '',      -- Zeile 2 (Italiana)
  untertitel         TEXT NOT NULL DEFAULT '',      -- italic serif
  cta1_text          TEXT NOT NULL DEFAULT '',
  cta1_href          TEXT NOT NULL DEFAULT '/katalog',
  cta2_text          TEXT,
  cta2_href          TEXT,
  erstellt_am        TIMESTAMPTZ NOT NULL DEFAULT now(),
  aktualisiert_am    TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE sebo.heros ENABLE ROW LEVEL SECURITY;

-- Öffentlich lesbar (für Homepage)
CREATE POLICY heros_public_read ON sebo.heros
  FOR SELECT USING (true);

-- Nur Service-Role kann schreiben (Server Actions laufen server-seitig)
CREATE POLICY heros_service_write ON sebo.heros
  FOR ALL USING (auth.role() = 'service_role');

-- Seed: aktuellen Hero aus marketing_strings übernehmen
-- (Werte entsprechen dem Stand nach dem Homepage-Port vom 2026-06-01)
INSERT INTO sebo.heros
  (name, aktiv, position, hintergrund_url, eyebrow, titel_oben, titel_unten, untertitel, cta1_text, cta1_href, cta2_text, cta2_href)
VALUES
  ('Galerie du Temps — Haupthero', true, 0,
   '/images/hero-stack-1.jpg',
   'Винтажная галерея · Алматы',
   'Galerie', 'du Temps',
   'Каждый предмет — свидетель эпохи',
   'Смотреть коллекцию', '/katalog',
   'О галерее', '/about');

INSERT INTO sebo.schema_migrations (name) VALUES ('065_heros') ON CONFLICT DO NOTHING;
```

- [ ] **1.2 Migration in Prod anwenden**

Führe via `mcp__supabase__execute_sql` die komplette SQL-Datei aus. Dann verifizieren:

```sql
SELECT id, name, aktiv, position FROM sebo.heros ORDER BY position;
```

Erwartet: 1 Zeile mit dem Seed-Hero.

- [ ] **1.3 Commit**

```powershell
git add sql/065_heros.sql
git commit -m "feat(db): Migration 065 — sebo.heros Tabelle + RLS + Seed"
```

---

## Task 2: DB-Layer `src/lib/db/heros.ts`

**Files:**
- Create: `src/lib/db/heros.ts`

- [ ] **2.1 Typ definieren + CRUD schreiben**

```ts
import { query } from "./index";

export interface Hero {
  id:                 number;
  name:               string;
  aktiv:              boolean;
  position:           number;
  hintergrund_url:    string;
  hintergrund_poster: string | null;
  eyebrow:            string;
  titel_oben:         string;
  titel_unten:        string;
  untertitel:         string;
  cta1_text:          string;
  cta1_href:          string;
  cta2_text:          string | null;
  cta2_href:          string | null;
  erstellt_am:        string;
  aktualisiert_am:    string;
}

export interface HeroInput {
  name:               string;
  aktiv?:             boolean;
  position?:          number;
  hintergrund_url:    string;
  hintergrund_poster?: string | null;
  eyebrow?:           string;
  titel_oben?:        string;
  titel_unten?:       string;
  untertitel?:        string;
  cta1_text?:         string;
  cta1_href?:         string;
  cta2_text?:         string | null;
  cta2_href?:         string | null;
}

const COLS = `id, name, aktiv, position, hintergrund_url, hintergrund_poster,
  eyebrow, titel_oben, titel_unten, untertitel,
  cta1_text, cta1_href, cta2_text, cta2_href,
  erstellt_am, aktualisiert_am`;

/** Alle aktiven Heros nach Position — für die Homepage. */
export async function aktiveHeros(): Promise<Hero[]> {
  const r = await query<Hero>(
    `SELECT ${COLS} FROM sebo.heros WHERE aktiv = true ORDER BY position ASC`,
  );
  return r.rows;
}

/** Alle Heros (aktiv + inaktiv) — für Admin-Liste. */
export async function alleHeros(): Promise<Hero[]> {
  const r = await query<Hero>(
    `SELECT ${COLS} FROM sebo.heros ORDER BY position ASC, id ASC`,
  );
  return r.rows;
}

/** Einzelnen Hero per ID — für Editor. */
export async function heroById(id: number): Promise<Hero | null> {
  const r = await query<Hero>(
    `SELECT ${COLS} FROM sebo.heros WHERE id = $1`,
    [id],
  );
  return r.rows[0] ?? null;
}

/** Neuen Hero anlegen. position = aktuelles Maximum + 1. */
export async function heroAnlegen(data: HeroInput): Promise<Hero> {
  const r = await query<Hero>(
    `INSERT INTO sebo.heros
       (name, aktiv, position, hintergrund_url, hintergrund_poster,
        eyebrow, titel_oben, titel_unten, untertitel,
        cta1_text, cta1_href, cta2_text, cta2_href)
     VALUES ($1,$2,
       COALESCE((SELECT MAX(position)+1 FROM sebo.heros), 0),
       $3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
     RETURNING ${COLS}`,
    [
      data.name, data.aktiv ?? true,
      data.hintergrund_url, data.hintergrund_poster ?? null,
      data.eyebrow ?? '', data.titel_oben ?? '', data.titel_unten ?? '',
      data.untertitel ?? '',
      data.cta1_text ?? '', data.cta1_href ?? '/katalog',
      data.cta2_text ?? null, data.cta2_href ?? null,
    ],
  );
  return r.rows[0];
}

/** Hero-Felder aktualisieren. */
export async function heroAktualisieren(id: number, data: Partial<HeroInput>): Promise<Hero> {
  const sets: string[] = [];
  const vals: unknown[] = [];
  let i = 1;
  const push = (col: string, val: unknown) => { sets.push(`${col} = $${i++}`); vals.push(val); };

  if (data.name               !== undefined) push('name',               data.name);
  if (data.aktiv              !== undefined) push('aktiv',              data.aktiv);
  if (data.hintergrund_url    !== undefined) push('hintergrund_url',    data.hintergrund_url);
  if (data.hintergrund_poster !== undefined) push('hintergrund_poster', data.hintergrund_poster);
  if (data.eyebrow            !== undefined) push('eyebrow',            data.eyebrow);
  if (data.titel_oben         !== undefined) push('titel_oben',         data.titel_oben);
  if (data.titel_unten        !== undefined) push('titel_unten',        data.titel_unten);
  if (data.untertitel         !== undefined) push('untertitel',         data.untertitel);
  if (data.cta1_text          !== undefined) push('cta1_text',          data.cta1_text);
  if (data.cta1_href          !== undefined) push('cta1_href',          data.cta1_href);
  if (data.cta2_text          !== undefined) push('cta2_text',          data.cta2_text);
  if (data.cta2_href          !== undefined) push('cta2_href',          data.cta2_href);

  sets.push(`aktualisiert_am = now()`);
  vals.push(id);

  const r = await query<Hero>(
    `UPDATE sebo.heros SET ${sets.join(', ')} WHERE id = $${i} RETURNING ${COLS}`,
    vals,
  );
  if (!r.rows[0]) throw new Error(`Hero ${id} nicht gefunden`);
  return r.rows[0];
}

/** Hero löschen. */
export async function heroLoeschen(id: number): Promise<void> {
  await query(`DELETE FROM sebo.heros WHERE id = $1`, [id]);
}

/**
 * Positionen neu setzen nach Drag-Reorder.
 * ids = Array von Hero-IDs in gewünschter Reihenfolge (Index = neue Position).
 */
export async function heroPositionenSetzen(ids: number[]): Promise<void> {
  await Promise.all(
    ids.map((id, position) =>
      query(`UPDATE sebo.heros SET position = $1, aktualisiert_am = now() WHERE id = $2`, [position, id]),
    ),
  );
}
```

- [ ] **2.2 TypeScript-Check**

```powershell
npx tsc --noEmit 2>&1 | Select-String "heros"
```

Erwartet: keine Ausgabe.

- [ ] **2.3 Commit**

```powershell
git add src/lib/db/heros.ts
git commit -m "feat(db): heros.ts — CRUD Layer für sebo.heros"
```

---

## Task 3: Vitest — Unit-Tests für `heros.ts`

**Files:**
- Create: `src/lib/__tests__/heros.test.ts`

- [ ] **3.1 Tests schreiben**

Diese Tests prüfen die Logik des DB-Layers ohne echte DB (mock der `query`-Funktion):

```ts
import { describe, it, expect, vi, beforeEach } from "vitest";

// query mocken bevor Import
vi.mock("../db/index", () => ({
  query: vi.fn(),
}));

import { query } from "../db/index";
import {
  aktiveHeros,
  alleHeros,
  heroAnlegen,
  heroAktualisieren,
  heroLoeschen,
  heroPositionenSetzen,
} from "../db/heros";

const MOCK_HERO = {
  id: 1, name: "Test Hero", aktiv: true, position: 0,
  hintergrund_url: "/images/hero-stack-1.jpg", hintergrund_poster: null,
  eyebrow: "Галерея", titel_oben: "Galerie", titel_unten: "du Temps",
  untertitel: "История", cta1_text: "Каталог", cta1_href: "/katalog",
  cta2_text: null, cta2_href: null,
  erstellt_am: "2026-01-01T00:00:00Z", aktualisiert_am: "2026-01-01T00:00:00Z",
};

const mockQuery = vi.mocked(query);

beforeEach(() => { mockQuery.mockReset(); });

describe("aktiveHeros", () => {
  it("gibt aktive Heros zurück", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [MOCK_HERO], rowCount: 1 } as never);
    const r = await aktiveHeros();
    expect(r).toHaveLength(1);
    expect(r[0].aktiv).toBe(true);
    expect(mockQuery.mock.calls[0][0]).toContain("aktiv = true");
    expect(mockQuery.mock.calls[0][0]).toContain("ORDER BY position ASC");
  });
});

describe("alleHeros", () => {
  it("gibt alle Heros inkl. inaktiver zurück", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [MOCK_HERO, { ...MOCK_HERO, id: 2, aktiv: false }], rowCount: 2 } as never);
    const r = await alleHeros();
    expect(r).toHaveLength(2);
    // kein aktiv=true Filter im Query
    expect(mockQuery.mock.calls[0][0]).not.toContain("aktiv = true");
  });
});

describe("heroAnlegen", () => {
  it("legt Hero an und gibt ihn zurück", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [MOCK_HERO], rowCount: 1 } as never);
    const r = await heroAnlegen({ name: "Test Hero", hintergrund_url: "/images/hero-stack-1.jpg" });
    expect(r.id).toBe(1);
    expect(r.name).toBe("Test Hero");
    expect(mockQuery.mock.calls[0][0]).toContain("INSERT INTO sebo.heros");
  });
});

describe("heroAktualisieren", () => {
  it("aktualisiert angegebene Felder", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ ...MOCK_HERO, name: "Neuer Name" }], rowCount: 1 } as never);
    const r = await heroAktualisieren(1, { name: "Neuer Name" });
    expect(r.name).toBe("Neuer Name");
    expect(mockQuery.mock.calls[0][0]).toContain("UPDATE sebo.heros");
    expect(mockQuery.mock.calls[0][0]).toContain("name = $1");
  });

  it("wirft wenn Hero nicht existiert (rowCount=0)", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 } as never);
    await expect(heroAktualisieren(999, { name: "x" })).rejects.toThrow("999");
  });
});

describe("heroLoeschen", () => {
  it("ruft DELETE auf", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 1 } as never);
    await heroLoeschen(1);
    expect(mockQuery.mock.calls[0][0]).toContain("DELETE FROM sebo.heros");
    expect(mockQuery.mock.calls[0][1]).toEqual([1]);
  });
});

describe("heroPositionenSetzen", () => {
  it("setzt Positionen per Index", async () => {
    mockQuery.mockResolvedValue({ rows: [], rowCount: 1 } as never);
    await heroPositionenSetzen([10, 20, 30]);
    expect(mockQuery).toHaveBeenCalledTimes(3);
    // Erste Call: id=10, position=0
    expect(mockQuery.mock.calls[0][1]).toEqual([0, 10]);
    // Dritte Call: id=30, position=2
    expect(mockQuery.mock.calls[2][1]).toEqual([2, 30]);
  });
});
```

- [ ] **3.2 Tests ausführen**

```powershell
npx vitest run src/lib/__tests__/heros.test.ts 2>&1 | tail -15
```

Erwartet: alle Tests grün (`✓ 6 tests passed`).

- [ ] **3.3 Commit**

```powershell
git add src/lib/__tests__/heros.test.ts
git commit -m "test(db): Vitest Unit-Tests für heros.ts"
```

---

## Task 4: `HeroSlider` — öffentliche Homepage-Komponente

**Files:**
- Create: `src/components/home/hero-slider.tsx`

- [ ] **4.1 Komponente erstellen**

```tsx
'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import type { Hero } from '@/lib/db/heros';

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
        // eslint-disable-next-line jsx-a11y/media-has-caption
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
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pointerStart = useRef<number | null>(null);

  useEffect(() => { setMounted(true); }, []);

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
      <div className="relative z-10 w-full max-w-[1280px] mx-auto px-5 md:px-8 pb-12 md:pb-16">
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
```

- [ ] **4.2 TypeScript-Check**

```powershell
npx tsc --noEmit 2>&1 | Select-String "hero-slider"
```

Erwartet: keine Ausgabe.

- [ ] **4.3 Commit**

```powershell
git add src/components/home/hero-slider.tsx
git commit -m "feat(home): HeroSlider — Fade+Ken-Burns, Auto-Advance, Dots, Pfeile, Swipe"
```

---

## Task 5: `page.tsx` — HeroSlider verdrahten + HeroHome löschen

**Files:**
- Modify: `src/app/page.tsx`
- Delete: `src/components/home/hero-home.tsx`

- [ ] **5.1 page.tsx anpassen**

Lies die aktuelle `src/app/page.tsx`. Ersetze:

```diff
-import { HeroHome }           from "@/components/home/hero-home";
+import { HeroSlider }         from "@/components/home/hero-slider";
```

Ersetze im Import-Block (marketing_strings hero-keys nicht mehr nötig):

```diff
-import { featuredProdukte }       from "@/lib/db/produkte-public";
+import { featuredProdukte }       from "@/lib/db/produkte-public";
+import { aktiveHeros }            from "@/lib/db/heros";
```

Ersetze im `Promise.all`:

```diff
-  const [produkte, journalPosts, strings] = await Promise.all([
+  const [produkte, journalPosts, strings, heros] = await Promise.all([
     featuredProdukte(8).catch(() => []),
     veroeffentlichtePosts(3).catch(() => []),
     getMarketingStrings(
       [
-        "home.hero.background_url",
-        "home.hero.background_poster",
-        "home.hero.eyebrow",
-        "home.hero.cta_primary",
-        "home.hero.cta_secondary",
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
+    aktiveHeros().catch(() => []),
   ]);
```

Ersetze in der JSX (statt `<HeroHome ...>`):

```diff
-        <HeroHome
-          backgroundUrl     = {strings["home.hero.background_url"]  || undefined}
-          backgroundPoster  = {strings["home.hero.background_poster"] || undefined}
-          eyebrow           = {strings["home.hero.eyebrow"]          || undefined}
-          ctaPrimaryLabel   = {strings["home.hero.cta_primary"]      || undefined}
-          ctaSecondaryLabel = {strings["home.hero.cta_secondary"]    || undefined}
-          ctaSecondaryHref  = "/about"
-          ctaPrimaryHref    = "/katalog"
-        />
+        <HeroSlider slides={heros} />
```

- [ ] **5.2 `hero-home.tsx` löschen**

```powershell
Remove-Item src/components/home/hero-home.tsx
```

- [ ] **5.3 TypeScript-Check**

```powershell
npx tsc --noEmit 2>&1 | head -20
```

Erwartet: 0 Fehler.

- [ ] **5.4 Commit**

```powershell
git add src/app/page.tsx
git add --update   # staged delete
git commit -m "feat(home): HeroSlider in page.tsx verdrahtet, hero-home.tsx entfernt"
```

---

## Task 6: Admin Server Actions

**Files:**
- Create: `src/app/(admin)/admin/heros/actions.ts`

- [ ] **6.1 actions.ts erstellen**

```ts
"use server";

import { revalidatePath } from "next/cache";
import { requireAdminSession } from "@/lib/auth/config";
import {
  heroAnlegen, heroAktualisieren, heroLoeschen, heroPositionenSetzen,
} from "@/lib/db/heros";
import type { HeroInput } from "@/lib/db/heros";

async function guard(): Promise<void> {
  const session = await requireAdminSession();
  if (!session) throw new Error("Нет прав");
}

function revalidate() {
  revalidatePath("/admin/heros");
  revalidatePath("/app/heros");
  revalidatePath("/");  // Homepage-ISR Cache leeren
}

/** Neuen Hero anlegen. Gibt die neue ID zurück. */
export async function heroAnlegenAction(
  _prev: { fehler?: string; id?: number } | null,
  _formData: FormData,
): Promise<{ fehler?: string; id?: number }> {
  await guard();
  try {
    const hero = await heroAnlegen({ name: "Новый герой", hintergrund_url: "" });
    revalidate();
    return { id: hero.id };
  } catch (e) {
    return { fehler: e instanceof Error ? e.message : "Ошибка" };
  }
}

/** Hero-Daten speichern. */
export async function heroSpeichernAction(
  id: number,
  data: Partial<HeroInput>,
): Promise<{ fehler?: string }> {
  await guard();
  try {
    await heroAktualisieren(id, data);
    revalidate();
    return {};
  } catch (e) {
    return { fehler: e instanceof Error ? e.message : "Ошибка" };
  }
}

/** Hero löschen. */
export async function heroLoeschenAction(id: number): Promise<{ fehler?: string }> {
  await guard();
  try {
    await heroLoeschen(id);
    revalidate();
    return {};
  } catch (e) {
    return { fehler: e instanceof Error ? e.message : "Ошибка" };
  }
}

/** Drag-Reorder: neue Reihenfolge als Array von IDs. */
export async function heroReorderAction(ids: number[]): Promise<{ fehler?: string }> {
  await guard();
  try {
    await heroPositionenSetzen(ids);
    revalidate();
    return {};
  } catch (e) {
    return { fehler: e instanceof Error ? e.message : "Ошибка" };
  }
}

/** Bild/Video-Upload für Hero-Hintergrund (wiederverwendet Produkt-Upload-Pipeline). */
export async function heroBildUploadAction(
  formData: FormData,
): Promise<{ ok: boolean; url?: string; error?: string }> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Нет прав" };
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Нет файла" };
  try {
    const { bildVerarbeiten } = await import("@/lib/storage/upload");
    const bild = await bildVerarbeiten(file);
    return { ok: true, url: bild.url };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Ошибка загрузки" };
  }
}
```

- [ ] **6.2 TypeScript-Check**

```powershell
npx tsc --noEmit 2>&1 | Select-String "heros/actions"
```

Erwartet: keine Ausgabe.

- [ ] **6.3 Commit**

```powershell
git add src/app/\(admin\)/admin/heros/actions.ts
git commit -m "feat(admin): heros/actions.ts — Server Actions (anlegen/speichern/löschen/reorder/upload)"
```

---

## Task 7: Admin — `HeroManager` Client-Component (Split-View)

**Files:**
- Create: `src/app/(admin)/admin/heros/hero-manager.tsx`

- [ ] **7.1 hero-manager.tsx erstellen**

```tsx
"use client";

import { useState, useTransition, useRef } from "react";
import Image from "next/image";
import {
  DndContext, closestCenter, PointerSensor, KeyboardSensor,
  useSensor, useSensors, type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy,
  useSortable, arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Plus, Trash2, Upload, Loader2 } from "lucide-react";
import { useToast } from "@/components/ui/toast-provider";
import { Input } from "@/components/ui/input";
import {
  heroAnlegenAction, heroSpeichernAction,
  heroLoeschenAction, heroReorderAction,
} from "./actions";
import type { Hero } from "@/lib/db/heros";

/* ── Sortierbare Listenzeile ─────────────────────────────────────────── */
function HeroRow({
  hero, selected, onSelect,
}: { hero: Hero; selected: boolean; onSelect: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: hero.id });

  return (
    <div
      ref={setNodeRef}
      onClick={onSelect}
      className="flex items-center gap-3 px-3 py-2.5 cursor-pointer transition-colors border-b"
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.5 : 1,
        borderBottomColor: 'var(--color-line)',
        background: selected ? 'rgba(232,112,58,0.08)' : 'transparent',
        borderLeft: selected ? '2px solid var(--color-coral)' : '2px solid transparent',
      }}
    >
      <button
        {...attributes} {...listeners}
        className="touch-none text-[var(--color-line)] hover:text-[var(--color-ink-mute)]"
        aria-label="Перетащить"
        onClick={e => e.stopPropagation()}
      >
        <GripVertical className="w-4 h-4" />
      </button>

      {/* Thumbnail */}
      <div className="w-12 h-8 flex-shrink-0 rounded overflow-hidden bg-[var(--color-paper-warm)] relative">
        {hero.hintergrund_url ? (
          <Image src={hero.hintergrund_url} alt="" fill className="object-cover" sizes="48px" />
        ) : (
          <div className="w-full h-full bg-[var(--color-line)]" />
        )}
      </div>

      <div className="flex-1 min-w-0">
        <p className="text-[13px] font-medium truncate" style={{ color: 'var(--color-ink)' }}>
          {hero.name || "Без названия"}
        </p>
        <p className="text-[11px]" style={{ color: 'var(--color-ink-mute)' }}>
          {hero.aktiv
            ? <span style={{ color: 'var(--color-coral)' }}>Активен</span>
            : "Неактивен"
          } · Поз. {hero.position}
        </p>
      </div>
    </div>
  );
}

/* ── Mini-Vorschau (live beim Tippen) ────────────────────────────────── */
function MiniPreview({ form }: { form: Partial<Hero> }) {
  return (
    <div className="relative overflow-hidden mb-4" style={{ height: 120, borderRadius: 'var(--radius-card)', background: 'var(--color-cobalt)' }}>
      {form.hintergrund_url && (
        <Image src={form.hintergrund_url} alt="" fill className="object-cover opacity-60" sizes="400px" />
      )}
      <div className="absolute inset-0" style={{ background: 'linear-gradient(to top, rgba(15,20,48,0.85), rgba(15,20,48,0.15))' }} />
      <div className="absolute bottom-0 left-0 p-3">
        {form.eyebrow && (
          <p style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', letterSpacing: '0.15em', textTransform: 'uppercase', color: 'rgba(245,241,234,0.6)', marginBottom: 3 }}>
            {form.eyebrow}
          </p>
        )}
        <p style={{ fontFamily: 'var(--font-display)', fontSize: '18px', lineHeight: 1.05, color: 'var(--color-bone)' }}>
          {form.titel_oben || 'Galerie'}<br />{form.titel_unten || 'du Temps'}
        </p>
        {form.cta1_text && (
          <span style={{ display: 'inline-block', marginTop: 5, background: 'var(--color-coral)', color: 'white', fontSize: '9px', padding: '3px 10px', borderRadius: 'var(--radius-vintage)' }}>
            {form.cta1_text}
          </span>
        )}
      </div>
    </div>
  );
}

/* ── Haupt-Komponente ────────────────────────────────────────────────── */
export function HeroManager({ initialHeros }: { initialHeros: Hero[] }) {
  const toast = useToast();
  const [heros, setHeros] = useState<Hero[]>(initialHeros);
  const [selectedId, setSelectedId] = useState<number | null>(initialHeros[0]?.id ?? null);
  const [form, setForm] = useState<Partial<Hero>>(initialHeros[0] ?? {});
  const [pending, start] = useTransition();
  const [uploading, setUploading] = useState(false);
  const formDirty = useRef(false);

  // Bild-Upload: ruft heroBildUploadAction auf, aktualisiert form.hintergrund_url
  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    setUploading(true);
    const fd = new FormData();
    fd.append("file", file);
    const r = await heroBildUploadAction(fd);
    setUploading(false);
    if (r.ok && r.url) { updateForm({ hintergrund_url: r.url }); toast.success("Изображение загружено"); }
    else toast.error(r.error ?? "Ошибка загрузки");
  }

  const selected = heros.find(h => h.id === selectedId) ?? null;

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function selectHero(hero: Hero) {
    setSelectedId(hero.id);
    setForm(hero);
    formDirty.current = false;
  }

  function updateForm(patch: Partial<Hero>) {
    setForm(f => ({ ...f, ...patch }));
    formDirty.current = true;
  }

  // Drag-Reorder
  function handleDragEnd(e: DragEndEvent) {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const oldI = heros.findIndex(h => h.id === active.id);
    const newI = heros.findIndex(h => h.id === over.id);
    if (oldI < 0 || newI < 0) return;
    const reordered = arrayMove(heros, oldI, newI);
    setHeros(reordered);
    start(async () => {
      const r = await heroReorderAction(reordered.map(h => h.id));
      if (r.fehler) toast.error(r.fehler);
    });
  }

  // Neu anlegen
  function handleNeu() {
    start(async () => {
      const r = await heroAnlegenAction(null, new FormData());
      if (r.fehler) { toast.error(r.fehler); return; }
      // Seite neu laden um aktuelle Liste zu bekommen
      window.location.reload();
    });
  }

  // Speichern
  function handleSave() {
    if (!selectedId) return;
    start(async () => {
      const r = await heroSpeichernAction(selectedId, form);
      if (r.fehler) { toast.error(r.fehler); return; }
      setHeros(hs => hs.map(h => h.id === selectedId ? { ...h, ...form } as Hero : h));
      formDirty.current = false;
      toast.success("Герой сохранён");
    });
  }

  // Löschen
  function handleDelete() {
    if (!selectedId) return;
    if (!confirm(`Удалить "${selected?.name}"?`)) return;
    start(async () => {
      const r = await heroLoeschenAction(selectedId);
      if (r.fehler) { toast.error(r.fehler); return; }
      const remaining = heros.filter(h => h.id !== selectedId);
      setHeros(remaining);
      const next = remaining[0] ?? null;
      setSelectedId(next?.id ?? null);
      setForm(next ?? {});
    });
  }

  return (
    <div className="flex h-[calc(100vh-160px)] min-h-[500px]" style={{ border: '1px solid var(--color-line)', borderRadius: 'var(--radius-card)', overflow: 'hidden' }}>

      {/* LEFT: Liste */}
      <div className="w-[260px] flex-shrink-0 flex flex-col" style={{ borderRight: '1px solid var(--color-line)', background: 'var(--color-bone)' }}>
        <div className="flex items-center justify-between px-3 py-2.5" style={{ borderBottom: '1px solid var(--color-line)' }}>
          <span className="text-[13px] font-medium" style={{ color: 'var(--color-ink)' }}>
            Heros <span style={{ color: 'var(--color-ink-mute)' }}>({heros.length})</span>
          </span>
          <button
            onClick={handleNeu}
            disabled={pending}
            className="flex items-center gap-1 text-[11px] font-medium px-2.5 py-1 transition-colors"
            style={{ background: 'var(--color-coral)', color: 'white', borderRadius: 'var(--radius-vintage)' }}
          >
            <Plus className="w-3 h-3" /> Новый
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={heros.map(h => h.id)} strategy={verticalListSortingStrategy}>
              {heros.map(h => (
                <HeroRow key={h.id} hero={h} selected={h.id === selectedId} onSelect={() => selectHero(h)} />
              ))}
            </SortableContext>
          </DndContext>

          {heros.length === 0 && (
            <p className="text-center py-10 text-[13px]" style={{ color: 'var(--color-ink-mute)' }}>
              Нет героев
            </p>
          )}
        </div>
      </div>

      {/* RIGHT: Editor */}
      <div className="flex-1 overflow-y-auto p-5" style={{ background: 'white' }}>
        {!selected ? (
          <p className="text-center py-20 text-[13px]" style={{ color: 'var(--color-ink-mute)' }}>
            Выберите героя из списка
          </p>
        ) : (
          <div className="max-w-[560px] mx-auto space-y-4">

            <MiniPreview form={form} />

            {/* Interner Name */}
            <div>
              <label className="eyebrow eyebrow-mute block mb-1">Внутреннее название</label>
              <Input tone="app" value={form.name ?? ''} onChange={e => updateForm({ name: e.target.value })} placeholder="z.B. Haupthero Sommer 2026" />
            </div>

            {/* Hintergrundbild */}
            <div>
              <label className="eyebrow eyebrow-mute block mb-1">Фоновое изображение / видео</label>
              <div className="flex gap-2">
                <Input
                  tone="app"
                  value={form.hintergrund_url ?? ''}
                  onChange={e => updateForm({ hintergrund_url: e.target.value })}
                  placeholder="/images/hero-stack-1.jpg oder https://..."
                  className="flex-1"
                />
                <label
                  className="flex items-center gap-1.5 px-3 py-2 cursor-pointer text-[12px] flex-shrink-0 transition-colors"
                  style={{ border: '1px solid var(--color-line)', borderRadius: 'var(--radius-vintage)', color: 'var(--color-ink-soft)' }}
                >
                  <Upload className="w-3.5 h-3.5" /> Загрузить
                  <input type="file" accept="image/*,video/mp4,video/webm" className="sr-only" onChange={handleImageUpload} />
                </label>
              </div>
            </div>

            {/* Eyebrow */}
            <div>
              <label className="eyebrow eyebrow-mute block mb-1">Надпись (eyebrow)</label>
              <Input tone="app" value={form.eyebrow ?? ''} onChange={e => updateForm({ eyebrow: e.target.value })} placeholder="Винтажная галерея · Алматы" />
            </div>

            {/* Titel */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="eyebrow eyebrow-mute block mb-1">Заголовок строка 1</label>
                <Input tone="app" value={form.titel_oben ?? ''} onChange={e => updateForm({ titel_oben: e.target.value })} placeholder="Galerie" />
              </div>
              <div>
                <label className="eyebrow eyebrow-mute block mb-1">Заголовок строка 2</label>
                <Input tone="app" value={form.titel_unten ?? ''} onChange={e => updateForm({ titel_unten: e.target.value })} placeholder="du Temps" />
              </div>
            </div>

            {/* Untertitel */}
            <div>
              <label className="eyebrow eyebrow-mute block mb-1">Подзаголовок (курсив)</label>
              <Input tone="app" value={form.untertitel ?? ''} onChange={e => updateForm({ untertitel: e.target.value })} placeholder="Каждый предмет — свидетель эпохи" />
            </div>

            {/* CTA 1 */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="eyebrow eyebrow-mute block mb-1">Кнопка 1 — текст</label>
                <Input tone="app" value={form.cta1_text ?? ''} onChange={e => updateForm({ cta1_text: e.target.value })} placeholder="Смотреть коллекцию" />
              </div>
              <div>
                <label className="eyebrow eyebrow-mute block mb-1">Кнопка 1 — ссылка</label>
                <Input tone="app" value={form.cta1_href ?? '/katalog'} onChange={e => updateForm({ cta1_href: e.target.value })} placeholder="/katalog" />
              </div>
            </div>

            {/* CTA 2 */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="eyebrow eyebrow-mute block mb-1">Кнопка 2 — текст (необязательно)</label>
                <Input tone="app" value={form.cta2_text ?? ''} onChange={e => updateForm({ cta2_text: e.target.value || null })} placeholder="О галерее" />
              </div>
              <div>
                <label className="eyebrow eyebrow-mute block mb-1">Кнопка 2 — ссылка</label>
                <Input tone="app" value={form.cta2_href ?? ''} onChange={e => updateForm({ cta2_href: e.target.value || null })} placeholder="/about" />
              </div>
            </div>

            {/* Aktiv-Toggle */}
            <label className="flex items-center gap-3 cursor-pointer py-2">
              <input
                type="checkbox"
                checked={form.aktiv ?? true}
                onChange={e => updateForm({ aktiv: e.target.checked })}
                className="w-4 h-4 accent-[var(--color-coral)]"
              />
              <span className="text-[13px]" style={{ color: 'var(--color-ink)' }}>
                Активен (виден на главной)
              </span>
            </label>

            {/* Aktionen */}
            <div className="flex gap-3 pt-2">
              <button
                onClick={handleSave}
                disabled={pending}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 text-[13px] font-medium transition-colors"
                style={{ background: 'var(--color-coral)', color: 'white', borderRadius: 'var(--radius-vintage)' }}
              >
                {pending ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                Сохранить
              </button>
              <button
                onClick={handleDelete}
                disabled={pending}
                className="flex items-center gap-1.5 px-4 py-2.5 text-[13px] transition-colors"
                style={{ border: '1px solid var(--color-line)', color: 'var(--color-ink-mute)', borderRadius: 'var(--radius-vintage)' }}
              >
                <Trash2 className="w-3.5 h-3.5" /> Удалить
              </button>
            </div>

          </div>
        )}
      </div>
    </div>
  );
}
```

- [ ] **7.2 TypeScript-Check**

```powershell
npx tsc --noEmit 2>&1 | Select-String "hero-manager"
```

Erwartet: keine Ausgabe.

- [ ] **7.3 Commit**

```powershell
git add src/app/\(admin\)/admin/heros/hero-manager.tsx
git commit -m "feat(admin): HeroManager — Split-View mit dnd-kit Reorder, Editor, Live-Vorschau"
```

---

## Task 8: Admin — `page.tsx` (Server Component)

**Files:**
- Create: `src/app/(admin)/admin/heros/page.tsx`

- [ ] **8.1 page.tsx erstellen**

```tsx
import type { Metadata } from "next";
import { Image as ImageIcon } from "lucide-react";
import { alleHeros } from "@/lib/db/heros";
import { HeroManager } from "./hero-manager";

export const metadata: Metadata = { title: "Hero-Slides" };
export const dynamic = "force-dynamic";

export default async function HerosAdminPage() {
  const heros = await alleHeros();

  return (
    <div className="space-y-5 max-w-5xl">
      <div className="flex items-center gap-2">
        <ImageIcon className="w-5 h-5" style={{ color: 'var(--color-coral)' }} />
        <div>
          <h1 className="font-serif text-2xl" style={{ color: 'var(--color-ink)' }}>
            Hero-Slides
          </h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--color-ink-mute)', fontFamily: 'var(--font-mono)' }}>
            {heros.filter(h => h.aktiv).length} активных · {heros.length} всего ·
            перетащите для порядка слайдов
          </p>
        </div>
      </div>

      <HeroManager initialHeros={heros} />
    </div>
  );
}
```

- [ ] **8.2 TypeScript-Check**

```powershell
npx tsc --noEmit 2>&1 | Select-String "admin/heros"
```

Erwartet: keine Ausgabe.

- [ ] **8.3 Commit**

```powershell
git add src/app/\(admin\)/admin/heros/
git commit -m "feat(admin): /admin/heros — Split-View Hero-Manager Seite"
```

---

## Task 9: `/app/heros` Re-Export + App-Modules-Eintrag

**Files:**
- Create: `src/app/app/(modules)/heros/page.tsx`
- Modify: `src/lib/app-modules.ts`

- [ ] **9.1 Re-Export erstellen**

```tsx
// src/app/app/(modules)/heros/page.tsx
export { default } from "@/app/(admin)/admin/heros/page";
```

- [ ] **9.2 app-modules.ts erweitern**

Lies `src/lib/app-modules.ts`. Im Import-Block `Image` aus lucide hinzufügen (falls nicht vorhanden):

```ts
import { ..., Image } from "lucide-react";
```

In der `APP_MODULES`-Array im Abschnitt `"Каталог"` (nach `kategorien`):

```ts
{ key: "heros", href: "/app/heros", label: "Heros", icon: Image, group: "Каталог" },
```

- [ ] **9.3 TypeScript-Check**

```powershell
npx tsc --noEmit 2>&1 | head -10
```

Erwartet: 0 Fehler.

- [ ] **9.4 Commit**

```powershell
git add src/app/app/\(modules\)/heros/ src/lib/app-modules.ts
git commit -m "feat(app): /app/heros Re-Export + app-modules Eintrag (Группа Каталог)"
```

---

## Task 10: End-to-End-Verifikation + Push

- [ ] **10.1 Vitest ausführen**

```powershell
npx vitest run 2>&1 | tail -10
```

Erwartet: alle Tests grün (inkl. `heros.test.ts`).

- [ ] **10.2 Build-Check**

```powershell
npx next build 2>&1 | Select-String "Compiled|error" | head -10
```

Erwartet: `✓ Compiled successfully`.

- [ ] **10.3 Dev-Server starten + visuell prüfen**

```powershell
Start-Process -NoNewWindow npm -ArgumentList "run","dev","--","--port","3005"
```

Prüfen:
1. `http://localhost:3005` — HeroSlider rendert (1 Slide: kein Slider-UI, nur Hero-Bild)
2. `http://localhost:3005/admin/heros` — Split-View mit Seed-Hero in der Liste
3. Zweiten Hero anlegen (+ Neu) → Liste zeigt 2 Einträge
4. Homepage-Reload → Slider mit 2 Slides, Dots sichtbar, Auto-Advance nach 6s
5. Drag-Reorder in der Liste → Positionen aktualisieren sich
6. Hero-Felder editieren → Mini-Vorschau aktualisiert sich live
7. Hero inaktiv setzen → verschwindet von Homepage (nach Speichern + Reload)

- [ ] **10.4 `PROJECT_STATE.md` aktualisieren**

Changelog-Eintrag oben einfügen (UTC-Datum via `date -u +"%Y-%m-%d %H:%M UTC"`):

```
- YYYY-MM-DD HH:MM UTC · `(dieser Commit)` · feat(heros): Hero-Manager —
  sebo.heros DB-Tabelle, HeroSlider (Fade+Ken-Burns, Auto-Advance, Dots, Pfeile, Swipe),
  Admin Split-View /app/heros (dnd-kit Reorder, Editor, Live-Vorschau, Upload).
  HeroHome ersetzt durch HeroSlider. Migration 065 in Prod angewandt.
```

- [ ] **10.5 Commit + Push**

```powershell
git add PROJECT_STATE.md
git add --update
git commit -m "$(cat <<'EOF'
feat(heros): Hero-Manager vollständig (DB + Slider + Admin)

- Migration 065: sebo.heros + RLS + Seed
- aktiveHeros() / alleHeros() / heroAnlegen/Aktualisieren/Loeschen/PositionenSetzen
- HeroSlider: Fade+Ken-Burns, Auto-Advance 6s, Dots, Pfeile, Pointer-Swipe
- page.tsx: HeroSlider statt HeroHome, aktiveHeros() statt marketing_strings
- /admin/heros + /app/heros: Split-View, dnd-kit Reorder, Editor, Mini-Vorschau
- app-modules.ts: heros-Modul in Gruppe Каталог

Co-Authored-By: Claude Sonnet 4.6 <noreply@anthropic.com>
EOF
)"
git push
```

---

## Self-Review

**Spec-Coverage:**
- DB `sebo.heros` mit allen Feldern → Task 1 ✓
- `aktiveHeros()` / `alleHeros()` / CRUD / `heroPositionenSetzen()` → Task 2 ✓
- Vitest Unit-Tests → Task 3 ✓
- `HeroSlider`: Fade, Ken Burns, Auto-Advance, Dots, Pfeile, Swipe, 1-Hero=kein-Slider → Task 4 ✓
- `page.tsx` Update: HeroSlider + aktiveHeros() → Task 5 ✓
- Server Actions (anlegen/speichern/löschen/reorder/upload) → Task 6 ✓
- Split-View Admin: Liste + dnd-kit Drag-Reorder + Editor + Live-Vorschau → Task 7 ✓
- Admin `page.tsx` Server Component → Task 8 ✓
- `/app/heros` Re-Export + `app-modules.ts` → Task 9 ✓
- End-to-End Verifikation + Push → Task 10 ✓

**Placeholder-Scan:** Kein TBD, kein TODO, alle Code-Blöcke vollständig.

**Type-Konsistenz:**
- `Hero`-Interface in Task 2 definiert, in Tasks 4/7/8 als `Hero` importiert ✓
- `HeroInput` in Task 2 definiert, in Task 6 als `Partial<HeroInput>` übergeben ✓
- `heroAnlegenAction / heroSpeichernAction / heroLoeschenAction / heroReorderAction` in Task 6 definiert, in Task 7 importiert ✓
- `alleHeros()` in Task 2, in Task 8 importiert ✓
- `aktiveHeros()` in Task 2, in Task 5 importiert ✓
- `handleImageUpload` in Task 7 ruft `heroBildUploadAction` (Task 6) auf — `fd.append("file", file)` entspricht der Action-Signatur `formData.get("file")` ✓
- `SingleMediaUpload` wird NICHT verwendet (kein `onUpload`-Callback — eigenes Upload-Steuerelement stattdessen) ✓
