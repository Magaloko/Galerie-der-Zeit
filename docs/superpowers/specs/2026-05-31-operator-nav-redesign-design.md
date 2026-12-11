# Operator-Navigation & Top-Bar Redesign — Design-Spec

> Erstellt 2026-05-31 (Brainstorming-Session). Status: **freigegeben, Plan ausstehend**.
> Betrifft: `/app` (mobile Operator-App), Klassik-`/admin` (Desktop), Telegram-WebApp.

## 1. Problem & Ziel

Die Operator-Oberflächen wirken navigatorisch unfertig:

- **Top-Bar `/app`** (`app-shell.tsx`) ist karg: Avatar · statischer Text „Galerie · Админ" · viel
  Leerraum · zwei unbeschriftete Icons. Wirkt leer und ungenutzt.
- **Navigations-Controls** (untere Tab-Bar, Zurück-Links „‹ ТОВАРЫ", Schritt-Buttons
  „Назад/Далее/Начать", App↔Klассик-Switch) sind zu blass/uneindeutig — der aktive Zustand und
  die Klick-Affordanz sind schwer erkennbar.

**Ziel:** Eine kohärente, klar lesbare Navigations-Sprache über alle drei Operator-Flächen —
volle/sinnvolle Top-Bar, eindeutige aktive Zustände, greifbare Buttons & Pfeile. Stil bleibt
**editorial-boutique** (kein nüchternes SaaS), Intensität **„ausgewogen"** (deutlich, aber stilvoll).

### Entscheidungen aus dem Brainstorming
- Top-Bar-Richtung: **C · Hybrid-Hub** (Kontext-Titel + bordierte Icons + Schnell-Chips).
- Benachrichtigungs-Glocke in `/app`: **weglassen** (kein neues Feature).
- Scope: **alle drei Flächen**.
- Intensität der Nav-Controls: **Ausgewogen (empfohlen)**.

## 2. Nicht-Ziele (bewusst unverändert)

- Klassik-Header-Datum + `AdminBell` (`admin/layout.tsx`) — bleiben.
- Dunkle öffentliche Shop-/Public-Seiten und deren Buttons.
- Hybrid-Radius-Prinzip (App/TG weich, Web/Klassik scharf) — bleibt erhalten.
- Keine neue Benachrichtigungs-Funktion, kein Daten-/DB-Modell, keine Routing-Änderung.
- Kein Pauschal-Refactor: nur die unten gelisteten Controls/Container werden angefasst.

## 3. Design-Tokens (bestehend, wiederverwendet)

`coral #E8703A` · `coral-deep #C95820` · `paper #F5F1EA` · `bone #FAF7F1` · `ink #0F1430` ·
`ink-soft #3A3E5C` · `ink-mute #7A7D92` · `line #D9D3C5`. Radius: App/TG `--radius-app(10)/pill(999)`.
Serif `--font-display` (Italiana/Cormorant), Sans `--font-sans` (Inter).

## 4. Fundament — wiederverwendbare Kits (`src/app/globals.css`)

Einmal definieren, von allen drei Flächen genutzt. Alle als unlayered Komponenten-Klassen wie die
bestehenden `.app-*`/`.btn-*`-Kits.

| Klasse | Zweck | Spezifikation |
|---|---|---|
| `.btn-step` (+`--primary`/`--secondary`) | Schritt-/Aktions-Buttons | Primär: Coral-Fläche, `#fff`, rechtsseitiger Chevron/Arrow-Slot; Sekundär: `bone`-Fläche, `1px line`, `ink`-Text, linksseitiger Chevron. `radius:var(--radius-app)`, `font-weight:600`, min-Touch 44px Höhe. Hover/active = `coral-bright`/`coral-deep`. |
| `.back-pill` | Zurück-Link | Pill (`radius:pill`), `bone`-Fläche, `1px line`, Chevron-links + Label, `ink`-Text/`600`. Ersetzt nacktes „‹ TEXT". |
| `.seg-switch` + `.seg-switch__opt` | App↔Klассик (und generisch) | Segment-Container (`bone`, `1px line`, `radius:pill`, `padding:3px`); aktive Option Coral-Fläche `#fff`, inaktive `ink-mute`. |
| `.app-tab` Erweiterung (`--active`) | Tab-Bar aktiver Zustand | Aktiv: Icon in `.app-tab__pill` (Coral-Tint `rgba(232,112,58,.12)`, Pill) + 3px Coral-Oberkanten-Indikator; Label 10px/600 Coral. Inaktiv: `ink-mute`, Label 10px/500. |
| `.app-bar__title` | Kontext-Titel der `/app`-Bar | Serif, ~20px, `ink`, einzeilig truncate. |
| `.app-quickchips` + `.app-quickchip` | Schnell-Chip-Zeile | Chip: `bone`, `1px line`, `radius:pill`, Label 10–11px/600 `ink-soft`; optionaler Coral-Badge-Punkt/Count. |

Dark-Theme-Overrides für TG (`[data-tg-theme="dark"]`) werden für jede Klasse mitgeliefert
(Flächen/Border/Text), damit Welle 3 keine harten Hellwerte erbt (vgl. offene TG1-Lücke).

## 5. Welle 1 — `/app` (mobile Operator-App)

**Dateien:** `src/app/app/app-shell.tsx`, `src/app/globals.css`, ggf. kleiner Helper
`src/lib/app-section-title.ts`, `src/components/layout/view-switch.tsx`.

1. **Kontext-Titel statt statischem Text.** Neuer Helper leitet aus `usePathname()` + der
   bestehenden Modul-Registry (`MODULE_BY_KEY` / `src/lib/app-modules.ts`) den Sektions-Titel ab
   (`/app`→„Сегодня", `/app/bestellungen`→„Заказы", …; Fallback „Galerie"). Rendert als
   `.app-bar__title` (sticky sichtbar beim Scrollen). Avatar→`/app/einstellungen` bleibt.
2. **Rechte Icon-Gruppe.** `CommandMenu` (Suche) als bordierter Icon-Button; `ViewSwitch` wird zum
   `.seg-switch` („Прил. | Классик"). `OrderPeek` bleibt (kein zusätzliches Glocken-Icon).
3. **Schnell-Chips** nur auf Route `/app` (Сегодня): `.app-quickchips` mit
   `+ Товар`→`/app/produkte/neu`, `Заказы`(+Badge)→`/app/bestellungen`, `Лиды`(+Badge)→`/app/leads`.
   Badges aus dem schon vorhandenen `badges`-Prop. Auf anderen Routen ausgeblendet.
4. **Tab-Bar** (`app-shell.tsx` `<nav>`): aktiver Tab nutzt `.app-tab--active` (Pille + Indikator,
   Label 10px). Badge-Logik bleibt.

## 6. Welle 2 — Klassik `/admin` (Desktop)

**Dateien:** `src/app/(admin)/admin/layout.tsx`, `src/components/layout/view-switch.tsx`
(geteilt mit Welle 1), `src/components/layout/admin-sidebar.tsx` (nur falls Buttons/aktive
Sidebar-Einträge betroffen), plus die Seiten mit Zurück-Links/Schritt-Buttons.

- `ViewSwitch` erscheint hier als `.seg-switch` (aktiv „Классик").
- Zurück-Links → `.back-pill`; Formular-/Wizard-Buttons → `.btn-step`.
- Header-Datum + `AdminBell` bleiben unverändert.
- Aktiver Sidebar-Eintrag: klarerer Coral-Aktiv-Zustand (nur falls aktuell zu blass — vorher prüfen).

## 7. Welle 3 — Telegram-WebApp

**Dateien:** `src/app/(telegram)/**` (Layouts + Nav), `globals.css` (TG-Dark-Overrides der Kits).

- Kit-Klassen (`.btn-step`, `.back-pill`, `.seg-switch`, Tab-Aktiv) anwenden.
- **Dark-Theme-Sorgfalt:** alle Kits müssen unter `[data-tg-theme="dark"]` korrekt umfärben
  (Anlass, die offene TG1-Lücke gleich mitzunehmen, aber nur für die hier berührten Controls).

## 8. Architektur / Isolation

- Visuelle Sprache lebt zentral in `globals.css` (eine Quelle der Wahrheit); Komponenten konsumieren
  nur Klassen → eine Änderung trifft alle Flächen konsistent.
- `ViewSwitch` ist die einzige geteilte React-Komponente, die umgebaut wird (von Toggle-Button zu
  Segment-Control); behält die bestehende Server-Action-Mechanik (`setAdminViewAction`, Cookie +
  Redirect, funktioniert ohne Client-JS) — die aktive Option ist ein No-Op-Submit auf die
  Zielansicht.
- Der Sektions-Titel-Helper ist eine reine Funktion (Pfad→Label), unabhängig testbar.

## 9. Verifikation (pro Welle)

- `npx tsc --noEmit` + `npx next build` grün (Build-Exit aus Log, nicht Wrapper-Exit).
- **Visuell live** nach Deploy via Chrome-MCP gegen `galerie.apps.dadakaev.tech` (Dev scheitert am
  PWA-SW-Hydration-Ausfall auf `/app/*`): aktiver Tab, Kontext-Titel-Wechsel, Chip-Links,
  Button-Zustände prüfen. `/app` zusätzlich bei **430px**.
- Klassik bei Desktop-Breite; Telegram im Hell- **und** Dark-Theme.
- Vorher/Nachher-Abgleich gegen die Brainstorm-Mockups (Top-Bar C, Nav-Intensität „ausgewogen").

## 10. Reihenfolge & Rollout

Fundament-Kits → Welle 1 (/app) → Welle 2 (/admin) → Welle 3 (Telegram). Jede Welle ist ein
eigener Commit+Push (= Coolify-Deploy) mit `PROJECT_STATE.md`-Pflege. Welle 1 liefert den größten
sichtbaren Gewinn zuerst.

## 11. Offene Detail-Punkte für die Plan-Phase

- Exakte Pfad→Titel-Map für alle `/app`-Sektionen (aus `app-modules.ts` ableiten, Sonderrouten
  wie `/app/produkte/[id]` → „Товар").
- Ob `mobile-tab-bar.tsx` (separate Komponente) zusätzlich zur inline-`<nav>` in `app-shell.tsx`
  irgendwo aktiv ist — beim Planen verifizieren, damit der Tab-Aktiv-Stil an der richtigen Stelle
  landet.
- Liste der konkreten Klassik-/TG-Seiten mit Zurück-Links/Schritt-Buttons (Inventar beim Planen).
