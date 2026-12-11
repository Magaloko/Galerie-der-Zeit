# Einstellungen verschlanken — Implementierungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (inline; Subagenten haben hier keinen Shell-Zugriff). Steps mit Checkbox-Syntax.

**Goal:** Die geteilte Einstellungs-Index-Seite verschlanken (kompakte Zeilen statt 9 großer Kacheln, 2 sichtbare Gruppen + eingeklappte Einmal-Konfig); das große Firmen-Formular auf eine eigene Unterseite verschieben; App-Tokens statt Shop-Tokens.

**Architecture:** Neue `SettingsRow`-Komponente + `.settings-list`/`.settings-details`-CSS (App-Tokens). Index-Seite (`admin/einstellungen/page.tsx`, /app-gemirrort) wird Navigations-Übersicht; das `EinstellungenFormular` zieht auf neue Route `admin/einstellungen/firma` (+ /app-Mirror per Re-Export).

**Tech Stack:** Next.js 16, React 19, TS, Tailwind v4 (globals.css-Kits), lucide-react. `<details>` server-gerendert (kein JS).

---

## Task 1: CSS-Kit `.settings-list` / `.settings-row` / `.settings-details`

**Files:** Modify `src/app/globals.css` (im `.app-*`-Block, nach `.back-pill`-Regeln)

- [ ] **Step 1: Kit einfügen**

```css
/* ─── Settings-Liste (Welle „Einstellungen verschlanken") ──────────────── */
.settings-list, .settings-details {
  background:    var(--color-app-surface);
  border:        1px solid var(--color-line);
  border-radius: var(--radius-app);
  overflow:      hidden;
}
.settings-row {
  display:      flex;
  align-items:  center;
  gap:          0.75rem;
  min-height:   52px;
  padding:      0.625rem 0.875rem;
  border-top:   1px solid var(--color-line);
  touch-action: manipulation;
  transition:   background 150ms ease;
}
.settings-list > .settings-row:first-child,
.settings-details > .settings-row:first-child { border-top: 0; }
.settings-row:hover { background: var(--color-paper-warm); }
.settings-row__icon { width: 18px; height: 18px; color: var(--color-coral); flex-shrink: 0; }
.settings-row__body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.settings-row__title { font-family: var(--font-sans); font-size: 14px; font-weight: 600; color: var(--color-ink); }
.settings-row__desc {
  font-family: var(--font-sans); font-size: 11px; color: var(--color-ink-mute);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.settings-row__chev { width: 16px; height: 16px; color: var(--color-ink-mute); flex-shrink: 0; }
/* Einklappbare Gruppe: summary als Zeile, Marker aus, Chevron dreht bei open. */
.settings-summary { list-style: none; cursor: pointer; }
.settings-summary::-webkit-details-marker { display: none; }
.settings-summary__chev { transition: transform 150ms ease; }
.settings-details[open] .settings-summary__chev { transform: rotate(180deg); }
```

- [ ] **Step 2: Build** — `npx next build` → `BUILD_EXIT=0`. Commit: `git add src/app/globals.css && git commit -m "feat(einstellungen): .settings-list/.settings-row/.settings-details Kit"`

---

## Task 2: `SettingsRow`-Komponente

**Files:** Create `src/components/einstellungen/settings-row.tsx`

- [ ] **Step 1: Komponente schreiben**

```tsx
import Link from "next/link";
import { ChevronRight } from "lucide-react";

/* Kompakte Einstellungs-Zeile (.settings-row): Icon · Titel · Desc · Chevron/Badge. */
export function SettingsRow({
  href, icon: Icon, title, desc, badge,
}: {
  href:   string;
  icon:   React.ElementType;
  title:  string;
  desc?:  string;
  badge?: number;
}) {
  return (
    <Link href={href} className="settings-row">
      <Icon className="settings-row__icon" />
      <span className="settings-row__body">
        <span className="settings-row__title">{title}</span>
        {desc && <span className="settings-row__desc">{desc}</span>}
      </span>
      {badge != null && badge > 0 ? (
        <span className="app-badge">{badge > 9 ? "9+" : badge}</span>
      ) : (
        <ChevronRight className="settings-row__chev" />
      )}
    </Link>
  );
}
```

- [ ] **Step 2:** `npx tsc --noEmit` → 0. Commit: `git add src/components/einstellungen/settings-row.tsx && git commit -m "feat(einstellungen): SettingsRow-Komponente"`

---

## Task 3: Firma-Unterseite + /app-Mirror

**Files:**
- Create `src/app/(admin)/admin/einstellungen/firma/page.tsx`
- Create `src/app/app/(modules)/einstellungen/firma/page.tsx`

- [ ] **Step 1: Admin-Firma-Seite** (übernimmt Daten-Laden + Formular aus der bisherigen Index-Seite)

```tsx
import { getModuleBase } from "@/lib/module-base-server";
import { systemEinstellungenLaden } from "@/lib/db/system-einstellungen";
import { getStripeConfig } from "@/lib/affiliate/stripe";
import { EinstellungenFormular } from "../einstellungen-formular";
import { BackLink } from "@/components/ui/back-link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Реквизиты и оплата" };
export const dynamic = "force-dynamic";

async function stripeSdkVerfuegbar(): Promise<boolean> {
  try {
    const moduleName = "stripe";
    await import(/* @vite-ignore */ /* webpackIgnore: true */ moduleName);
    return true;
  } catch {
    return false;
  }
}

export default async function FirmaEinstellungenPage() {
  const base = await getModuleBase();
  const [settings, sdkInstalled] = await Promise.all([
    systemEinstellungenLaden(),
    stripeSdkVerfuegbar(),
  ]);
  const stripeCfg = getStripeConfig();

  return (
    <div className="space-y-5 max-w-3xl">
      <BackLink href={`${base}/einstellungen`}>Настройки</BackLink>
      <header>
        <p className="text-[11px] uppercase font-medium mb-1" style={{ letterSpacing: "0.28em", color: "var(--color-coral)" }}>
          ✦ Реквизиты и оплата
        </p>
        <h1 style={{ fontFamily: "var(--font-display)", fontSize: 26, color: "var(--color-ink)" }}>
          Реквизиты компании
        </h1>
        <p className="text-[12px] font-sans mt-0.5" style={{ color: "var(--color-ink-soft)" }}>
          Данные компании, выплаты, Stripe, cookie-баннер — действуют на всю систему
        </p>
      </header>

      <EinstellungenFormular
        settings={settings}
        stripeSdkInstalled={sdkInstalled}
        stripeEnvSet={stripeCfg.ready}
      />
    </div>
  );
}
```

- [ ] **Step 2: /app-Mirror** (Re-Export, exakt wie die Geschwister)

```tsx
export { default } from "@/app/(admin)/admin/einstellungen/firma/page";
```

- [ ] **Step 3:** `npx tsc --noEmit` → 0. Commit: `git add "src/app/(admin)/admin/einstellungen/firma/page.tsx" "src/app/app/(modules)/einstellungen/firma/page.tsx" && git commit -m "feat(einstellungen): Firma-Unterseite + /app-Mirror (Formular ausgelagert)"`

---

## Task 4: Index-Seite neu (Zeilen + Gruppen + `<details>`, App-Tokens)

**Files:** Modify `src/app/(admin)/admin/einstellungen/page.tsx` (komplett ersetzen)

- [ ] **Step 1: Datei ersetzen**

```tsx
import { getModuleBase } from "@/lib/module-base-server";
import { EmailHealthBanner } from "@/components/produkte/email-health-banner";
import { SettingsRow } from "@/components/einstellungen/settings-row";
import {
  Shield, Briefcase, UserCheck, ToggleLeft, Activity,
  Palette, MessageSquareText, Sparkles, Send, Receipt, Settings, ChevronDown,
} from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Глобальные настройки" };
export const dynamic = "force-dynamic";

const labelStyle = { letterSpacing: "0.18em", color: "var(--color-ink-mute)" } as const;

export default async function GlobaleEinstellungenPage() {
  const base = await getModuleBase();

  return (
    <div className="space-y-5 max-w-2xl">
      <header>
        <p className="text-[11px] uppercase font-medium mb-1" style={{ letterSpacing: "0.28em", color: "var(--color-coral)" }}>
          ✦ Глобальные настройки
        </p>
        <h1 style={{ fontFamily: "var(--font-display)", fontSize: 26, color: "var(--color-ink)" }}>
          Настройки
        </h1>
        <p className="text-[12px] font-sans mt-0.5" style={{ color: "var(--color-ink-soft)" }}>
          Доступ, конфигурация сайта и реквизиты — действуют на всю систему
        </p>
      </header>

      <EmailHealthBanner />

      <section className="space-y-2">
        <p className="text-[11px] uppercase font-medium" style={labelStyle}>Доступ и права</p>
        <div className="settings-list">
          <SettingsRow href={`${base}/einstellungen/benutzer`} icon={Shield}     title="Администраторы" desc="Роли, доступ, пароли" />
          <SettingsRow href={`${base}/b2b`}                    icon={Briefcase}  title="B2B-клиенты"    desc="Оптовые заявки" />
          <SettingsRow href={`${base}/affiliates`}             icon={UserCheck}  title="Партнёры"       desc="Одобрение и блокировка" />
        </div>
      </section>

      <section className="space-y-2">
        <p className="text-[11px] uppercase font-medium" style={labelStyle}>Система</p>
        <div className="settings-list">
          <SettingsRow href={`${base}/einstellungen/module`} icon={ToggleLeft} title="Модули"             desc="Вкл/выкл функции" />
          <SettingsRow href={`${base}/einstellungen/system`} icon={Activity}   title="Системное состояние" desc="БД, Redis, e-mail, uploads" />
        </div>
      </section>

      <section className="space-y-2">
        <p className="text-[11px] uppercase font-medium" style={labelStyle}>Настройка сайта · однократно</p>
        <details className="settings-details">
          <summary className="settings-row settings-summary">
            <Settings className="settings-row__icon" />
            <span className="settings-row__body">
              <span className="settings-row__title">Конфигурация</span>
              <span className="settings-row__desc">Дизайн, тексты, ИИ, Telegram, реквизиты</span>
            </span>
            <ChevronDown className="settings-row__chev settings-summary__chev" />
          </summary>
          <SettingsRow href={`${base}/einstellungen/design`}    icon={Palette}            title="Дизайн сайта"        desc="Цвета, логотип, бренд" />
          <SettingsRow href={`${base}/einstellungen/marketing`} icon={MessageSquareText}  title="Маркетинговые тексты" desc="Hero, тикер, баннер" />
          <SettingsRow href={`${base}/einstellungen/ki`}        icon={Sparkles}           title="ИИ · DeepSeek"        desc="API-ключ ассистента" />
          <SettingsRow href={`${base}/einstellungen/telegram`}  icon={Send}               title="Telegram-бот"         desc="Входящие + уведомления" />
          <SettingsRow href={`${base}/einstellungen/firma`}     icon={Receipt}            title="Реквизиты · оплата · cookies" desc="Данные компании, Stripe, баннер" />
        </details>
      </section>
    </div>
  );
}
```

- [ ] **Step 2:** `npx tsc --noEmit && npx next build` → beide 0 (insb. keine verwaisten Imports der entfernten Formular-/Lade-Logik). Commit: `git add "src/app/(admin)/admin/einstellungen/page.tsx" && git commit -m "feat(einstellungen): Index als kompakte Zeilen-Uebersicht + eingeklappte Einmal-Konfig"`

---

## Task 5: PROJECT_STATE + Deploy + Live-Verifikation

**Files:** Modify `PROJECT_STATE.md`

- [ ] **Step 1:** Changelog-Eintrag (UTC via `date -u`, Hash erst `(dieser Commit)`) + Stand. **Step 2:** Commit + `git push` (Deploy) + Hash-Nachtrag.
- [ ] **Step 3: Live (nach Deploy):** `/app/einstellungen` @430px — kurze Seite, 2 sichtbare Gruppen, `<details>` zu (default) → aufklappbar, Firma-Zeile → Unterseite mit Formular + BackLink; App-Tokens (coral/ink, kein gold/espresso). `/admin/einstellungen` Desktop. „Сохранить все настройки" auf Firma-Seite speichert weiterhin.

---

## Self-Review (Autor)
- **Spec-Abdeckung:** Zeilen-Kit (T1) ✓ · SettingsRow (T2) ✓ · Firma-Unterseite+Mirror (T3) ✓ · Index-Umbau mit 2 sichtbaren Gruppen + `<details>` + App-Tokens (T4) ✓ · Verifikation (T5) ✓. B2B-Badge bewusst weggelassen (YAGNI, Spec §8). EmailHealthBanner bleibt (T4).
- **Typkonsistenz:** `SettingsRow`-Props (href/icon/title/desc?/badge?) in T2 definiert = exakt in T4 genutzt; CSS-Klassennamen aus T1 = in SettingsRow/Index referenziert; `EinstellungenFormular`-Props (settings/stripeSdkInstalled/stripeEnvSet) wie im Original.
- **Keine Platzhalter:** vollständige Dateien/Befehle.
