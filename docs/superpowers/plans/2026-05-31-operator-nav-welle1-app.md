# Operator-Navigation Welle 1 (/app) — Implementierungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Die `/app`-Operator-Shell bekommt eine sinnvolle Top-Bar (Richtung C: Kontext-Titel + Schnell-Chips + bordierte Icons), einen eindeutigen App↔Klассик-Segment-Schalter und eine klar erkennbare aktive untere Tab-Bar.

**Architecture:** Visuelle Sprache lebt zentral als unlayered Kit-Klassen in `globals.css`; die React-Shell (`app-shell.tsx`) und die geteilte `ViewSwitch`-Komponente konsumieren nur diese Klassen. Ein reiner Pfad→Titel-Helper liefert den Kontext-Titel. Verifikation: `vitest`/`tsc`/`next build` grün + Live-Visual nach Deploy (Dev scheitert am PWA-SW auf `/app/*`).

**Tech Stack:** Next.js 16, React 19, TypeScript, Tailwind v4 (`@theme` + Kit-Klassen in `globals.css`), Vitest 4, lucide-react.

**Scope-Hinweis:** Diese Welle = **nur `/app`-Shell + die geteilte `ViewSwitch`** (letztere wirkt dadurch auch im Klassik-Header — gewollt, das ist der Segment-Schalter aus dem Design). `.btn-step`/`.back-pill` (Schritt-Buttons & Zurück-Pillen) werden bewusst **erst in Welle 2** definiert+angewandt, wo sie zuerst gebraucht werden (YAGNI). Bewusst unverändert: Klassik-Datum+`AdminBell`, dunkle Shop-Seiten, Hybrid-Radius, die Coral-Chooser-Karten („Создать вручную"/„Быстро").

---

## Dateiübersicht

- **Erstellen:** `src/lib/app-section-title.ts` — reine Funktion Pfad→Sektions-Titel.
- **Erstellen:** `src/lib/__tests__/app-section-title.test.ts` — Vitest.
- **Ändern:** `src/app/globals.css` — neue Kit-Klassen im `.app-*`-Block.
- **Ändern:** `src/components/layout/view-switch.tsx` — Toggle-Button → `.seg-switch`.
- **Ändern:** `src/app/app/app-shell.tsx` — Top-Bar (Titel/Chips/Cluster) + Tab-Bar-Aktiv-Klassen.
- **Ändern:** `PROJECT_STATE.md` — Changelog + Stand (im Push-Commit).

---

## Task 1: Pfad→Titel-Helper (TDD)

**Files:**
- Create: `src/lib/app-section-title.ts`
- Test:   `src/lib/__tests__/app-section-title.test.ts`

- [ ] **Step 1: Failing-Test schreiben**

```ts
// src/lib/__tests__/app-section-title.test.ts
import { describe, it, expect } from "vitest";
import { appSectionTitle } from "@/lib/app-section-title";

describe("appSectionTitle", () => {
  it("Home → Сегодня", () => expect(appSectionTitle("/app")).toBe("Сегодня"));
  it("Menü → Меню", () => expect(appSectionTitle("/app/menu")).toBe("Меню"));
  it("Modul-Wurzel → Label", () => expect(appSectionTitle("/app/bestellungen")).toBe("Заказы"));
  it("Modul-Detailseite → Modul-Label", () =>
    expect(appSectionTitle("/app/produkte/abc-123")).toBe("Товары"));
  it("längster Präfix gewinnt", () =>
    expect(appSectionTitle("/app/crm/pipeline")).toBe("Воронка"));
  it("unbekannt → Galerie", () => expect(appSectionTitle("/app/unbekannt")).toBe("Galerie"));
});
```

- [ ] **Step 2: Test laufen lassen, Fehlschlag bestätigen**

Run: `npx vitest run src/lib/__tests__/app-section-title.test.ts`
Expected: FAIL (Modul `@/lib/app-section-title` nicht gefunden).

- [ ] **Step 3: Minimale Implementierung**

```ts
// src/lib/app-section-title.ts
import { APP_MODULES } from "@/lib/app-modules";

/**
 * Sektions-Titel für die /app-Top-Bar aus dem Pfad ableiten.
 * Home → „Сегодня", Menü → „Меню", sonst längster passender Modul-Präfix
 * (z.B. /app/crm/pipeline → „Воронка"), Fallback „Galerie".
 */
export function appSectionTitle(pathname: string): string {
  if (pathname === "/app") return "Сегодня";
  if (pathname === "/app/menu" || pathname.startsWith("/app/menu/")) return "Меню";
  let best: { href: string; label: string } | null = null;
  for (const m of APP_MODULES) {
    if (pathname === m.href || pathname.startsWith(m.href + "/")) {
      if (!best || m.href.length > best.href.length) best = m;
    }
  }
  return best?.label ?? "Galerie";
}
```

- [ ] **Step 4: Test laufen lassen, grün bestätigen**

Run: `npx vitest run src/lib/__tests__/app-section-title.test.ts`
Expected: PASS (6 Tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/app-section-title.ts src/lib/__tests__/app-section-title.test.ts
git commit -m "feat(app-nav): Pfad->Sektions-Titel-Helper fuer /app-Top-Bar"
```

---

## Task 2: Fundament-Kit-Klassen (globals.css)

**Files:**
- Modify: `src/app/globals.css` (im `.app-*`-Block, direkt nach `.app-avatar` / vor `.app-action`, ~Zeile 530)

- [ ] **Step 1: Kit-Klassen einfügen**

Direkt nach der `.app-avatar { … }`-Regel einfügen:

```css
/* ─── Navigations-Kit Welle 1 (Top-Bar-Titel, Segment-Switch, Quick-Chips,
       aktive Tab-Bar). Token-getrieben → TG-Dark erbt korrekt. ──────────── */

/* Kontext-Titel der /app-Top-Bar. */
.app-bar__title {
  font-family: var(--font-display);
  font-size:   20px;
  line-height: 1.05;
  color:       var(--color-ink);
}

/* Segment-Schalter (App↔Klассик; generisch wiederverwendbar). */
.seg-switch {
  display:       inline-flex;
  align-items:   center;
  gap:           2px;
  padding:       3px;
  background:    var(--color-bone);
  border:        1px solid var(--color-line);
  border-radius: var(--radius-pill);
  flex-shrink:   0;
}
.seg-switch__opt {
  display:        inline-flex;
  align-items:    center;
  padding:        0.375rem 0.6875rem;
  font-family:    var(--font-sans);
  font-size:      11px;
  font-weight:    600;
  letter-spacing: 0.06em;
  color:          var(--color-ink-mute);
  background:     transparent;
  border:         0;
  border-radius:  var(--radius-pill);
  cursor:         pointer;
  touch-action:   manipulation;
  transition:     background 150ms ease, color 150ms ease;
}
.seg-switch__opt:hover:not(:disabled) { color: var(--color-ink); }
.seg-switch__opt--active {
  background: var(--color-coral);
  color:      #fff;
  cursor:     default;
}

/* Schnell-Chip-Zeile (Startbrett unter der Bar, nur auf Сегодня). */
.app-quickchips {
  display:    flex;
  gap:        0.5rem;
  overflow-x: auto;
  scrollbar-width: none;
}
.app-quickchips::-webkit-scrollbar { display: none; }
.app-quickchip {
  display:       inline-flex;
  align-items:   center;
  gap:           0.375rem;
  flex-shrink:   0;
  padding:       0.375rem 0.6875rem;
  font-family:   var(--font-sans);
  font-size:     11px;
  font-weight:   600;
  color:         var(--color-ink-soft);
  background:    var(--color-bone);
  border:        1px solid var(--color-line);
  border-radius: var(--radius-pill);
  touch-action:  manipulation;
  transition:    border-color 150ms ease, color 150ms ease;
}
.app-quickchip:hover { border-color: var(--color-coral); color: var(--color-ink); }

/* Untere Tab-Bar-Einträge (aktiv: Icon-Pille + Coral-Oberkanten-Indikator). */
.app-tab {
  position:        relative;
  flex:            1;
  display:         flex;
  flex-direction:  column;
  align-items:     center;
  justify-content: center;
  gap:             2px;
  min-height:      48px;
  touch-action:    manipulation;
  user-select:     none;
  color:           var(--color-ink-mute);
}
.app-tab__pill {
  display:         inline-flex;
  align-items:     center;
  justify-content: center;
  width:           40px;
  height:          28px;
  border-radius:   var(--radius-pill);
  transition:      background 150ms ease;
}
.app-tab__label {
  font-size:      10px;
  font-weight:    500;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  white-space:    nowrap;
}
.app-tab--active                { color: var(--color-coral); }
.app-tab--active .app-tab__pill { background: rgba(232, 112, 58, 0.12); }
.app-tab--active .app-tab__label{ font-weight: 600; }
.app-tab--active::before {
  content:       "";
  position:      absolute;
  top:           0;
  left:          28%;
  right:         28%;
  height:        3px;
  background:    var(--color-coral);
  border-radius: 0 0 3px 3px;
}
```

- [ ] **Step 2: Build verifizieren (CSS kompiliert fehlerfrei)**

Run: `npx next build`
Expected: Build endet mit `✓ Compiled successfully` (Exit aus dem Log lesen, nicht dem Bash-Wrapper trauen). Keine CSS-Parse-Fehler.

- [ ] **Step 3: Commit**

```bash
git add src/app/globals.css
git commit -m "feat(app-nav): Kit-Klassen (Titel, Segment-Switch, Quick-Chips, aktive Tab-Bar)"
```

---

## Task 3: ViewSwitch → Segment-Schalter

**Files:**
- Modify: `src/components/layout/view-switch.tsx` (komplette Komponente ersetzen)

> Mechanik bleibt: `setAdminViewAction` als Server-Action, funktioniert ohne Client-JS.
> Die aktive Option ist ein `disabled` Submit (kein No-Op-Redirect), die andere submittet
> ihren Ziel-View. `compact?` bleibt als optionaler, ignorierter Prop erhalten, damit der
> bestehende Aufruf in `app-shell.tsx` bis Task 4 typfehlerfrei bleibt.

- [ ] **Step 1: Komponente ersetzen**

```tsx
// src/components/layout/view-switch.tsx
import { setAdminViewAction } from "@/app/app/view-actions";
import type { AdminView } from "@/lib/admin-view";

/* ──────────────────────────────────────────────────────────────────────────
 * ViewSwitch — App ↔ Klассик als Segment-Schalter.
 *
 * Beide Zustände sind sichtbar; die aktive Option ist ein deaktivierter Submit,
 * die inaktive submittet ihren Ziel-View über die Server-Action (Cookie +
 * Redirect, kein Client-JS nötig).
 * ────────────────────────────────────────────────────────────────────────── */
const LABELS: Record<AdminView, string> = { app: "Прил.", classic: "Классик" };
const ORDER: AdminView[] = ["app", "classic"];

export function ViewSwitch({
  current,
}: {
  current: AdminView;
  /** @deprecated nicht mehr genutzt; bleibt für Altaufrufe optional. */
  compact?: boolean;
}) {
  return (
    <form action={setAdminViewAction} className="seg-switch" aria-label="Переключить вид">
      {ORDER.map((v) => {
        const active = v === current;
        return (
          <button
            key={v}
            type="submit"
            name="view"
            value={v}
            disabled={active}
            aria-current={active ? "page" : undefined}
            title={active ? undefined : `Перейти: ${LABELS[v]}`}
            className={`seg-switch__opt${active ? " seg-switch__opt--active" : ""}`}
          >
            {LABELS[v]}
          </button>
        );
      })}
    </form>
  );
}
```

- [ ] **Step 2: Typen + Build prüfen**

Run: `npx tsc --noEmit`
Expected: keine Fehler (beide Aufrufer — `app-shell.tsx` mit `compact`, `admin/layout.tsx` ohne — bleiben gültig).

- [ ] **Step 3: Commit**

```bash
git add src/components/layout/view-switch.tsx
git commit -m "feat(app-nav): ViewSwitch als eindeutiger Segment-Schalter (Прил.|Классик)"
```

---

## Task 4: AppShell Top-Bar (Richtung C)

**Files:**
- Modify: `src/app/app/app-shell.tsx` (Imports + `<header>`-Block)

- [ ] **Step 1: Imports ergänzen**

In `src/app/app/app-shell.tsx` die Icon-/Helper-Imports erweitern:

```tsx
import { Home, LayoutGrid, Plus } from "lucide-react";
import { appSectionTitle } from "@/lib/app-section-title";
```

(`Plus` ergänzen; `appSectionTitle` neu importieren. `Home`/`LayoutGrid` bleiben.)

- [ ] **Step 2: Titel-Wert ableiten**

Direkt nach `const initial = …;` (Zeile ~36) einfügen:

```tsx
  const title = appSectionTitle(pathname);
  const ordersBadge = badges?.orders_pending ?? 0;
  const leadsBadge  = badges?.leads_unread ?? 0;
```

- [ ] **Step 3: `<header>`-Block ersetzen**

Den bestehenden `<header className="app-bar …"> … </header>` (Zeile ~65–76) ersetzen durch:

```tsx
      {/* Top-Bar — Kontext-Titel + Cluster; auf Сегодня zusätzlich Schnell-Chips */}
      <header className="app-bar sticky top-0 z-20 px-4 py-3">
        <div className="flex items-center gap-3">
          <Link href="/app/einstellungen" className="app-avatar" aria-label="Настройки" title="Настройки">
            {initial}
          </Link>
          <p className="app-bar__title flex-1 min-w-0 truncate whitespace-nowrap">
            {title}
          </p>
          <CommandMenu />
          <ViewSwitch current="app" />
          <OrderPeek />
        </div>

        {homeActive && (
          <div className="app-quickchips mt-3">
            <Link href="/app/produkte/neu" className="app-quickchip">
              <Plus className="w-3.5 h-3.5" strokeWidth={2.2} /> Товар
            </Link>
            <Link href="/app/bestellungen" className="app-quickchip">
              Заказы
              {ordersBadge > 0 && <span className="app-badge">{ordersBadge > 9 ? "9+" : ordersBadge}</span>}
            </Link>
            <Link href="/app/leads" className="app-quickchip">
              Лиды
              {leadsBadge > 0 && <span className="app-badge">{leadsBadge > 9 ? "9+" : leadsBadge}</span>}
            </Link>
          </div>
        )}
      </header>
```

(`ViewSwitch` wird jetzt ohne `compact` aufgerufen — der veraltete Prop entfällt am Aufruf.)

- [ ] **Step 4: Typen + Build prüfen**

Run: `npx tsc --noEmit && npx next build`
Expected: keine TS-Fehler; Build `✓ Compiled successfully` (Exit aus dem Log).

- [ ] **Step 5: Commit**

```bash
git add src/app/app/app-shell.tsx
git commit -m "feat(app-nav): Top-Bar Richtung C - Kontext-Titel, Segment-Switch, Schnell-Chips"
```

---

## Task 5: AppShell untere Tab-Bar (aktiver Zustand)

**Files:**
- Modify: `src/app/app/app-shell.tsx` (der `tabs.map(...)`-`<Link>` im `<nav>`, Zeile ~94–115)

- [ ] **Step 1: Tab-Link auf Kit-Klassen umstellen**

Den bestehenden `{tabs.map(({ href, label, icon: Icon, active, badge }) => ( … ))}`-Block ersetzen durch:

```tsx
        {tabs.map(({ href, label, icon: Icon, active, badge }) => (
            <Link
              key={href}
              href={href}
              className={`app-tab${active ? " app-tab--active" : ""}`}
              aria-current={active ? "page" : undefined}
            >
              <span className="app-tab__pill relative">
                <Icon className="w-[22px] h-[22px]" strokeWidth={1.7} />
                {badge != null && badge > 0 && (
                  <span className="app-badge" style={{ position: "absolute", top: -6, right: -6 }}>
                    {badge > 9 ? "9+" : badge}
                  </span>
                )}
              </span>
              <span className="app-tab__label">{label}</span>
            </Link>
        ))}
```

(Inline-`style`/`color`-Logik der Icons & Labels entfällt — Farbe kommt jetzt aus `.app-tab`/`--active`. Der `<nav className="app-tabbar …">`-Wrapper bleibt unverändert.)

- [ ] **Step 2: Typen + Build prüfen**

Run: `npx tsc --noEmit && npx next build`
Expected: keine TS-Fehler; Build `✓ Compiled successfully`.

- [ ] **Step 3: Commit**

```bash
git add src/app/app/app-shell.tsx
git commit -m "feat(app-nav): aktive untere Tab-Bar mit Icon-Pille + Oberkanten-Indikator"
```

---

## Task 6: PROJECT_STATE, Deploy & Live-Verifikation

**Files:**
- Modify: `PROJECT_STATE.md` (Changelog oben + „Offen/Stand")

- [ ] **Step 1: PROJECT_STATE pflegen**

Changelog-Eintrag oben einfügen (UTC via `date -u +"%Y-%m-%d %H:%M UTC"`, Hash erst `(dieser Commit)`):

```
- <UTC> · `(dieser Commit)` · feat(app-nav) Welle 1: /app-Top-Bar Richtung C
  (Kontext-Titel via appSectionTitle, Schnell-Chips +Товар/Заказы/Лиды auf Сегодня,
  bordierte Icons), ViewSwitch als Segment-Schalter (Прил.|Классик, wirkt auch im
  Klassik-Header), aktive untere Tab-Bar (Icon-Pille + Oberkanten-Indikator). Neue
  Kit-Klassen in globals.css. Helper src/lib/app-section-title.ts (+Vitest). Wellen 2
  (Klassik /admin: .btn-step/.back-pill-Rollout) & 3 (Telegram) folgen.
```

Unter „🚧 Offen" den Nav-Redesign-Punkt ergänzen/aktualisieren (Welle 1 ✓, Wellen 2/3 offen, Spec-Referenz `docs/superpowers/specs/2026-05-31-operator-nav-redesign-design.md`).

- [ ] **Step 2: Commit + Push (= Coolify-Deploy)**

```bash
git add PROJECT_STATE.md
git commit -m "chore(state): Operator-Nav Welle 1 (/app) deployed"
git push origin main
```

Expected: Push erfolgreich (pre-push-Hook ok, da PROJECT_STATE im jüngsten Commit). Danach Hash-Nachtrag (`(dieser Commit)` → echter Kurz-Hash) + erneuter Push, analog Projekt-Konvention.

- [ ] **Step 3: Live-Verifikation `/app` bei 430px**

Nach Deploy via Chrome-MCP gegen `https://galerie.apps.dadakaev.tech/app` (User-Session, Fenster über Zwischenschritt auf 430px zwingen — erst 700px, dann 430px, sonst greift Maximiert):
- Top-Bar zeigt **„Сегодня"** als Serif-Kontext-Titel; nach `navigate` zu `/app/bestellungen` → Titel wechselt auf **„Заказы"**.
- Schnell-Chips-Zeile nur auf `/app` sichtbar (auf `/app/bestellungen` ausgeblendet); Badges an Заказы/Лиды erscheinen bei Count > 0.
- `ViewSwitch` zeigt beide Segmente, „Прил." aktiv (Coral).
- Untere Tab-Bar: aktiver Tab hat Coral-Icon-Pille + 3px-Oberkanten-Indikator, Label lesbar.
- Kein horizontaler Overflow (`document.documentElement.scrollWidth === window.innerWidth`).

Verifikation per `javascript_tool` (DOM/`getComputedStyle`) — Screenshots flaken (Memory `dev-preview-setup`). Bei Bedarf SW/Caches clearen + reload.

- [ ] **Step 4: Klassik-Header-Sanity (Desktop)**

`https://galerie.apps.dadakaev.tech/admin` bei Desktop-Breite: `ViewSwitch` erscheint dort jetzt als Segment-Schalter mit **„Классик" aktiv**; Datum + `AdminBell` unverändert vorhanden. (Kein weiterer Klassik-Umbau in dieser Welle.)

- [ ] **Step 5: Ergebnis dokumentieren**

Befund (ok / Nacharbeiten) dem Nutzer melden. Bei visuellen Abweichungen gegen die Brainstorm-Mockups (Top-Bar C, Intensität „ausgewogen") gezielt nachbessern + erneut deployen.

---

## Self-Review-Notiz (Autor)

- **Spec-Abdeckung:** Top-Bar C (Task 4) ✓ · keine Glocke in /app ✓ · Tab-Aktiv (Task 5) ✓ ·
  Segment-Switch (Task 3) ✓ · Kontext-Titel (Task 1/4) ✓ · Quick-Chips (Task 4) ✓ ·
  Verifikation 430px + Klassik-Sanity (Task 6) ✓. `.btn-step`/`.back-pill` bewusst → Welle 2
  (im Plan-Scope-Hinweis dokumentiert, kein Gap). Telegram = Welle 3.
- **Typkonsistenz:** `appSectionTitle` (Task 1) wird in Task 4 mit identischer Signatur genutzt;
  Kit-Klassennamen aus Task 2 = exakt die in Tasks 4/5 referenzierten; `ViewSwitch`-Aufruf ohne
  `compact` (Task 4) deckt sich mit optionalem `compact?` aus Task 3.
- **Keine Platzhalter:** alle Schritte mit konkretem Code/Befehl/Erwartung.
