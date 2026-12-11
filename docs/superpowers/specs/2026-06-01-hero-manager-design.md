# Hero-Manager — Design-Spec

> Erstellt 2026-06-01. Brainstorming-Ergebnis.

## Ziel

Dediziertes Admin-Modul zum Verwalten mehrerer Hero-Slides auf der Startseite. Ablösung der bisherigen `marketing_strings`-basierten Einzelkonfiguration durch eine vollwertige `sebo.heros`-Tabelle mit Split-View-Editor und automatischem Bild-Slider auf der Homepage.

---

## Entscheidungen (Brainstorming)

| Frage | Entscheidung |
|---|---|
| Slider-Verhalten | **Auto + Manuell** — startet automatisch, Besucher können per Pfeil/Swipe übersteuern; bei manueller Aktion stoppt Auto-Advance |
| Übergangsanimation | **Fade + Ken Burns** — Crossfade zwischen Slides, jedes Bild mit subtilen Zoom/Pan-Effekt |
| Felder pro Hero | **Standard** — Bild/Video, Eyebrow, Titel Zeile 1+2, Untertitel, CTA primär, CTA sekundär, Aktiv, Position |
| Admin-UI | **Split-View** — Liste mit Drag-Reorder links, Editor + Live-Mini-Vorschau rechts |

---

## Architektur

### 1. Datenbank — `sebo.heros`

Neue Tabelle (Migration `sql/065`):

```sql
CREATE TABLE sebo.heros (
  id                  SERIAL PRIMARY KEY,
  name                TEXT NOT NULL DEFAULT '',          -- interner Admin-Name
  aktiv               BOOLEAN NOT NULL DEFAULT true,
  position            INTEGER NOT NULL DEFAULT 0,        -- Sortierung ASC
  hintergrund_url     TEXT NOT NULL DEFAULT '',          -- Bild- oder Video-URL (/uploads/... oder extern)
  hintergrund_poster  TEXT,                              -- Poster-Bild für Video (optional)
  eyebrow             TEXT NOT NULL DEFAULT '',
  titel_oben          TEXT NOT NULL DEFAULT '',          -- Zeile 1 (Italiana)
  titel_unten         TEXT NOT NULL DEFAULT '',          -- Zeile 2 (Italiana)
  untertitel          TEXT NOT NULL DEFAULT '',          -- italic serif
  cta1_text           TEXT NOT NULL DEFAULT '',
  cta1_href           TEXT NOT NULL DEFAULT '/katalog',
  cta2_text           TEXT,
  cta2_href           TEXT,
  erstellt_am         TIMESTAMPTZ NOT NULL DEFAULT now(),
  aktualisiert_am     TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

RLS aktivieren (wie alle anderen `sebo.*`-Tabellen). Seed: ein Eintrag mit den aktuellen Hero-Werten aus `marketing_strings` (damit die Homepage nach Migration nicht leer ist).

### 2. DB-Layer — `src/lib/db/heros.ts`

```ts
// Lesen (public — für Homepage)
export async function aktiveHeros(): Promise<Hero[]>   // aktiv=true, ORDER BY position ASC
// Admin CRUD
export async function alleHeros(): Promise<Hero[]>     // alle inkl. inaktive
export async function heroAnlegen(data): Promise<Hero>
export async function heroAktualisieren(id, data): Promise<Hero>
export async function heroLoeschen(id): Promise<void>
export async function heroPositionenSetzen(ids: number[]): Promise<void>  // Bulk-Reorder
```

### 3. Homepage — `HeroSlider` ersetzt `HeroHome`

**Datei:** `src/components/home/hero-slider.tsx` (Client-Component)

Verhalten:
- Lädt Props `slides: Hero[]` (serverseitig gefetcht in `page.tsx`)
- **1 Hero:** rendert wie bisheriger `HeroHome` — kein Slider-UI, kein Overhead
- **2+ Heros:** vollständiger Slider mit:
  - Auto-Advance alle **6 Sekunden** (pausiert bei Hover + bei Visibility-API `hidden`)
  - **Fade-Übergang** 0.8 s (CSS `opacity` Transition zwischen absolut positionierten Slides)
  - **Ken Burns** pro Slide: subtiler Zoom-In (6 %, 18 s, alternate — wie bisheriger `hero-editorial.tsx`)
  - **Dots:** Position-Indicator, klickbar, unterhalb des Hero-Bereichs
  - **Pfeile:** Desktop — halbtransparente Rund-Buttons links/rechts
  - **Swipe:** Mobile — Pointer Events (`pointerdown`/`pointerup`, Schwellwert 50 px)
  - Bei manueller Navigation (Pfeil/Dot/Swipe): Auto-Advance stoppt

Layout/Tokens identisch zu bisherigem `HeroHome`:
- `items-end` (Text unten-links)
- `btn-coral` für CTA 1, outline für CTA 2
- `--font-display` / `--font-serif` / `--font-mono`
- Gradient-Overlay (bottom-heavy + desktop left-to-right)
- `min-h-[88vh]`

`page.tsx` Änderung:
- Import: `HeroSlider` statt `HeroHome`
- Fetch: `aktiveHeros()` statt `getMarketingStrings(home.hero.*)`
- Die `home.hero.*`-Keys werden **nicht** aus `marketing_strings` entfernt (Rückwärts-Kompatibilität, falls Admin sie noch setzt)

### 4. Admin-Modul — `/app/heros` + `/admin/heros`

**Dateien:**

```
src/app/(admin)/admin/heros/
  page.tsx                    — Split-View Haupt-Seite (Server Component, lädt alleHeros())
  hero-editor.tsx             — Client Component: Editor-Panel mit Live-Vorschau
  hero-list.tsx               — Client Component: Liste mit Drag-Reorder (dnd-kit)
  actions.ts                  — Server Actions (requireAdminSession)

src/app/app/(modules)/heros/
  page.tsx                    — Re-Export: export { default } from "@/app/(admin)/admin/heros/page"
```

**Split-View Layout:**
- Links (260 px): `hero-list.tsx` — sortierbare Liste (dnd-kit, wie `kategorie`-Liste), jede Zeile: Thumbnail-Minivorschau (48×32 px, `background-image`) + interner Name + Aktiv-Badge + Positions-Nummer + Drag-Handle
- Rechts: `hero-editor.tsx` — ausgewählter Hero; bei keiner Auswahl: leerer Zustand mit „Wähle einen Hero aus der Liste"

**Editor-Panel:**
1. **Mini-Vorschau** (live, reagiert auf Feld-Änderungen): 180 px hoher Hero-Miniatur mit Gradient + Text + CTA — aktualisiert sich beim Tippen ohne Speichern
2. **Bild/Video-Upload:** bestehende `SingleMediaUpload`-Komponente (`tone="app"`)
3. **Felder** (alle `tone="app"` Input-Primitive): Eyebrow, Titel Z1, Titel Z2, Untertitel, CTA1-Text, CTA1-Link, CTA2-Text (optional), CTA2-Link (optional)
4. **Interner Name** (nur Admin-Anzeige, nicht auf Homepage sichtbar)
5. **Aktiv-Toggle**
6. **Speichern-Button** / **Löschen-Button** (mit Bestätigung)

**Server Actions** (`actions.ts`):
```ts
heroAnlegenAction(formData)       // neue Zeile, position = max+1
heroAktualisierenAction(id, data) // Update, aktualisiert_am = now()
heroLoeschenAction(id)            // DELETE, Positionen nicht neu nummerieren
heroReorderAction(ids: number[])  // Bulk-Update position nach Drag
```
Alle mit `requireAdminSession()` abgesichert.

**App-Registry:** `src/lib/app-modules.ts` um `heros`-Modul ergänzen (Icon: `Image` aus lucide, Label: „Heros").

---

## Out of Scope (bewusst nicht)

- Zeitplanung / Gültig-von-bis (verworfen in Brainstorming)
- Klick-Tracking (verworfen)
- `marketing_strings`-Keys `home.hero.*` entfernen (bleiben als Legacy, inaktiv)
- A/B-Testing zwischen Heros

---

## Verifikation (Definition of Done)

- `npx tsc --noEmit` grün, `npm run lint` 0 Fehler, `npx next build` grün
- Dev `:3005` Homepage: Slider mit 2+ Heros zeigt Auto-Advance, Fade+Ken Burns, Dots, Pfeile, Swipe
- Dev `:3005` Homepage: 1 aktiver Hero → kein Slider-UI (kein Overhead)
- `/app/heros`: Split-View rendert, Drag-Reorder funktioniert, Speichern persistiert in DB
- Mini-Vorschau aktualisiert sich live beim Tippen
- Nach Commit + Push: Coolify-Deploy, Live-Test auf `galerie.apps.dadakaev.tech`
