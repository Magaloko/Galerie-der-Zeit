# Operator-Module global aktivierbar/deaktivierbar — Implementierungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Der Inhaber/Admin kann jedes der 22 Operator-Module global ein-/ausschalten; ein deaktiviertes Modul verschwindet aus `/app`-Menü + Tab-Bar und seine Route gibt 404.

**Architecture:** Eigenes System getrennt von den Site-Feature-Flags. Neue Tabelle `sebo.operator_module_flags` (Default an), neue Lib `operator-modules.ts` (spiegelt das `feature-flags.ts`-Muster: 5 s Cache, Audit, fail-open). Wirkung an drei Stellen: `/app`-Menü (`menu-client`), Tab-Bar (App-Shell-Layouts + `sanitizeModuleTabs`-Filter) und Route-Guard `requireModul()` auf den 19 nicht geschützten Modul-Quellseiten. Geschützter Kern (immer an): `einstellungen`, `produkte`, `bestellungen`.

**Tech Stack:** Next.js 16, React 19, TypeScript, Postgres (Schema `sebo`), Vitest. Spec: `docs/superpowers/specs/2026-06-03-operator-modul-aktivierung-design.md`.

**Bewusst out of scope (vom Nutzer bestätigt):** Die klassische `/admin`-Sidebar (`src/components/layout/admin-sidebar.tsx`) und das ⌘K-Command-Menu (`command-menu.tsx`) haben eigene hartkodierte Link-Listen und werden NICHT gefiltert; der Route-Guard (404) ist dort das Sicherheitsnetz.

---

## File Structure

**Neu:**
- `sql/068_operator_module_flags.sql` — DB-Tabelle (Default an).
- `src/lib/db/operator-modules.ts` — Status/Setter/Guard + `PROTECTED_MODULE_KEYS`.
- `src/lib/__tests__/operator-modules.test.ts` — Lib-Tests (DB gemockt).
- `src/lib/__tests__/app-modules.test.ts` — Test für den `sanitizeModuleTabs`-Filter.
- `src/app/(admin)/admin/einstellungen/bereiche/page.tsx` — Server-Seite „Разделы".
- `src/app/(admin)/admin/einstellungen/bereiche/client.tsx` — Toggle-Formular (gruppiert).
- `src/app/(admin)/admin/einstellungen/bereiche/actions.ts` — Bulk-Save-Action.
- `src/app/app/(modules)/einstellungen/bereiche/page.tsx` — Re-Export für `/app`.

**Geändert:**
- `src/lib/app-modules.ts` — `sanitizeModuleTabs` um optionalen Allowed-Filter.
- `src/app/(admin)/admin/einstellungen/page.tsx` — Index-Eintrag „Разделы".
- `src/app/app/(modules)/layout.tsx`, `src/app/app/(today)/layout.tsx` — aktive Keys laden + Tab-Bar filtern.
- `src/app/app/(today)/menu/page.tsx` — aktive Keys laden + durchreichen.
- `src/app/app/(today)/menu/menu-client.tsx` — Menü-Gruppen filtern, Keys an Editor reichen.
- `src/components/app/tabbar-editor.tsx` — nur aktive Module wählbar.
- 19 Modul-Quellseiten unter `src/app/(admin)/admin/<modul>/…/page.tsx` — `requireModul()`.
- `PROJECT_STATE.md` — Changelog + Stand (Schlussschritt vor Push).

---

## Task 1: DB-Migration 068

**Files:**
- Create: `sql/068_operator_module_flags.sql`
- Test: `src/lib/__tests__/sql-migrations.test.ts` (existiert; prüft lückenlose Sequenz automatisch)

- [ ] **Step 1: Migrationsdatei schreiben**

```sql
-- ────────────────────────────────────────────────────────────────────────────
-- 068_operator_module_flags.sql
-- Globale An/Aus-Schalter für die Operator-Module (/app & /admin-Menüpunkte).
--
-- Getrennt von sebo.feature_flags (= Site-Features für den Shop): hier geht es
-- ausschließlich um die Sichtbarkeit/Erreichbarkeit der Operator-Bereiche.
--
-- Semantik: opt-out. FEHLENDE Zeile = Modul aktiv (Default an). Es wird nur eine
-- Zeile geschrieben, sobald ein Modul umgeschaltet wird. So bricht nichts, wenn
-- Code vor Migration (oder umgekehrt) deployed wird.
-- ────────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS sebo.operator_module_flags (
  schluessel       text PRIMARY KEY,
  aktiviert        boolean NOT NULL DEFAULT true,
  aktualisiert_von text,
  aktualisiert_am  timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE sebo.operator_module_flags IS
  'Globale An/Aus-Schalter für Operator-Module (app-modules.ts keys). Fehlende Zeile = aktiv.';
```

- [ ] **Step 2: Migrations-Sequenztest laufen lassen**

Run: `npx vitest run src/lib/__tests__/sql-migrations.test.ts`
Expected: PASS (068 schließt lückenlos an 067 an, Format `^\d{3}_[a-z0-9_]+\.sql$` erfüllt).

- [ ] **Step 3: Commit**

```bash
git add sql/068_operator_module_flags.sql
git commit -m "feat(db): Migration 068 — sebo.operator_module_flags (Operator-Modul-Schalter)"
```

> **Hinweis (manuell, nicht Teil des Codes):** Migration wird gegen die Prod-DB von Hand angewendet (Memory `migrations-manual-prod-and-dev-db`). Vor dem Live-Test im Schlussschritt einplanen.

---

## Task 2: Lib `operator-modules.ts` (TDD)

**Files:**
- Create: `src/lib/db/operator-modules.ts`
- Test: `src/lib/__tests__/operator-modules.test.ts`

- [ ] **Step 1: Failing test schreiben**

```ts
import { describe, it, expect, beforeEach, vi } from "vitest";

/**
 * Tests für die Operator-Modul-Schalter:
 *  - Default an (leere DB), DB-Zeile false deaktiviert,
 *  - geschützte Module (einstellungen/produkte/bestellungen) IMMER aktiv,
 *  - setModul lehnt geschützte Keys ab (no-op),
 *  - DB-Fehler ⇒ fail-open (alle an).
 * DB-Schicht (./index → query) gemockt.
 */
vi.mock("next/navigation", () => ({
  notFound: () => { throw new Error("notFound"); },
}));

const queryMock = vi.fn();
vi.mock("../db/index", () => ({
  query: (...args: unknown[]) => queryMock(...args),
}));

import {
  getModulStatus,
  istModulAktiv,
  aktiveModulKeys,
  setModul,
  requireModul,
  __clearOperatorModulesCache,
} from "../db/operator-modules";

/** DB-Antwort für operator_module_flags bauen. */
function rows(list: { schluessel: string; aktiviert: boolean }[]) {
  return { rows: list };
}

beforeEach(() => {
  queryMock.mockReset();
  __clearOperatorModulesCache();
});

describe("getModulStatus / istModulAktiv", () => {
  it("leere DB ⇒ alle Module aktiv", async () => {
    queryMock.mockResolvedValue(rows([]));
    const status = await getModulStatus();
    expect(status["journal"]).toBe(true);
    expect(await istModulAktiv("journal")).toBe(true);
  });

  it("DB-Zeile aktiviert=false ⇒ Modul inaktiv", async () => {
    queryMock.mockResolvedValue(rows([{ schluessel: "journal", aktiviert: false }]));
    expect((await getModulStatus())["journal"]).toBe(false);
    expect(await istModulAktiv("journal")).toBe(false);
  });

  it("geschütztes Modul wird trotz DB-Zeile false als aktiv erzwungen", async () => {
    queryMock.mockResolvedValue(rows([{ schluessel: "produkte", aktiviert: false }]));
    expect((await getModulStatus())["produkte"]).toBe(true);
    expect(await istModulAktiv("produkte")).toBe(true);
  });

  it("DB-Fehler ⇒ fail-open (alle an)", async () => {
    queryMock.mockRejectedValue(new Error("db down"));
    const status = await getModulStatus();
    expect(status["journal"]).toBe(true);
    expect(status["produkte"]).toBe(true);
  });
});

describe("aktiveModulKeys", () => {
  it("schließt deaktivierte aus, behält geschützte", async () => {
    queryMock.mockResolvedValue(rows([
      { schluessel: "journal", aktiviert: false },
      { schluessel: "produkte", aktiviert: false },
    ]));
    const keys = await aktiveModulKeys();
    expect(keys).not.toContain("journal");
    expect(keys).toContain("produkte");
    expect(keys).toContain("einstellungen");
  });
});

describe("setModul (Schutz)", () => {
  it("geschützter Key ⇒ no-op, kein DB-Schreibzugriff", async () => {
    await setModul("produkte", false, "admin@x.kz");
    expect(queryMock).not.toHaveBeenCalled();
  });
});

describe("requireModul", () => {
  it("aktives Modul ⇒ kein notFound", async () => {
    queryMock.mockResolvedValue(rows([]));
    await expect(requireModul("journal")).resolves.toBeUndefined();
  });

  it("deaktiviertes Modul ⇒ notFound geworfen", async () => {
    queryMock.mockResolvedValue(rows([{ schluessel: "journal", aktiviert: false }]));
    await expect(requireModul("journal")).rejects.toThrow("notFound");
  });

  it("geschütztes Modul ⇒ nie notFound", async () => {
    queryMock.mockResolvedValue(rows([{ schluessel: "einstellungen", aktiviert: false }]));
    await expect(requireModul("einstellungen")).resolves.toBeUndefined();
  });
});
```

- [ ] **Step 2: Test laufen lassen — muss fehlschlagen**

Run: `npx vitest run src/lib/__tests__/operator-modules.test.ts`
Expected: FAIL („Failed to resolve import ../db/operator-modules" bzw. „is not a function").

- [ ] **Step 3: Lib implementieren**

```ts
import { query } from "./index";
import { notFound } from "next/navigation";
import { APP_MODULES } from "@/lib/app-modules";

/* ──────────────────────────────────────────────────────────────────────────
 * Operator-Modul-Schalter — global, zur Laufzeit (spiegelt feature-flags.ts).
 *
 * Semantik: opt-out. Fehlende DB-Zeile = Modul aktiv. 5 s In-Memory-Cache.
 * Geschützter Kern (PROTECTED_MODULE_KEYS) ist IMMER aktiv — dreifach gesichert
 * (Status-Erzwingung, Setter-Ablehnung, Guard-Bypass).
 * ────────────────────────────────────────────────────────────────────────── */

/** Module, die nie deaktiviert werden dürfen (Aussperr-/Kern-Schutz). */
export const PROTECTED_MODULE_KEYS = new Set<string>([
  "einstellungen", "produkte", "bestellungen",
]);

const ALL_MODULE_KEYS = APP_MODULES.map(m => m.key);

const CACHE_TTL_MS = 5_000;
let cache: { data: Record<string, boolean>; loaded: number } | null = null;
function clearCache(): void { cache = null; }

/** Default: alle Module aktiv. */
function defaults(): Record<string, boolean> {
  return Object.fromEntries(ALL_MODULE_KEYS.map(k => [k, true]));
}

async function loadAll(): Promise<Record<string, boolean>> {
  const r = await query<{ schluessel: string; aktiviert: boolean }>(
    `SELECT schluessel, aktiviert FROM sebo.operator_module_flags`,
  );
  const map = defaults();
  for (const row of r.rows) {
    if (row.schluessel in map) map[row.schluessel] = row.aktiviert;
  }
  // Geschützte Module IMMER aktiv — egal was in der DB steht.
  for (const k of PROTECTED_MODULE_KEYS) if (k in map) map[k] = true;
  return map;
}

/** Alle Modul-Status (gecached 5 s). Fail-OPEN: DB-Fehler ⇒ alle an. */
export async function getModulStatus(): Promise<Record<string, boolean>> {
  const jetzt = Date.now();
  if (cache && jetzt - cache.loaded < CACHE_TTL_MS) return cache.data;
  try {
    const data = await loadAll();
    cache = { data, loaded: jetzt };
    return data;
  } catch (err) {
    console.warn("[operator-modules] DB-Lookup fehlgeschlagen, fail-open:", err);
    return defaults();
  }
}

/** Einzelnes Modul aktiv? Geschützte immer true. */
export async function istModulAktiv(key: string): Promise<boolean> {
  if (PROTECTED_MODULE_KEYS.has(key)) return true;
  const all = await getModulStatus();
  return all[key] ?? true;
}

/** Liste der aktiven Modul-Keys (Registry-Reihenfolge). */
export async function aktiveModulKeys(): Promise<string[]> {
  const all = await getModulStatus();
  return ALL_MODULE_KEYS.filter(k => all[k] !== false);
}

/** Ein Modul setzen (Admin-Action). Lehnt geschützte Keys ab. Audit + Cache-Clear. */
export async function setModul(
  key: string, aktiviert: boolean, adminEmail?: string,
): Promise<void> {
  if (PROTECTED_MODULE_KEYS.has(key)) {
    console.warn(`[operator-modules] '${key}' ist geschützt — Änderung ignoriert.`);
    return;
  }
  if (!ALL_MODULE_KEYS.includes(key)) return; // unbekannter Key

  let altWert: boolean | null = null;
  try {
    const vorher = await query<{ aktiviert: boolean }>(
      `SELECT aktiviert FROM sebo.operator_module_flags WHERE schluessel = $1`, [key],
    );
    altWert = vorher.rows[0]?.aktiviert ?? null;
  } catch {/* Audit-Lesefehler ignorieren */}

  await query(
    `INSERT INTO sebo.operator_module_flags (schluessel, aktiviert, aktualisiert_von)
     VALUES ($1, $2, $3)
     ON CONFLICT (schluessel) DO UPDATE
       SET aktiviert = EXCLUDED.aktiviert,
           aktualisiert_von = EXCLUDED.aktualisiert_von,
           aktualisiert_am = now()`,
    [key, aktiviert, adminEmail ?? null],
  );
  clearCache();

  if (altWert !== aktiviert) {
    const { auditLog } = await import("./audit-log");
    await auditLog({
      action: "operator_module_changed",
      actorEmail: adminEmail ?? null,
      entity: key,
      altWert: { aktiviert: altWert },
      neuWert: { aktiviert },
    });
  }
}

/** Bulk-Save aus dem Admin-Form (überspringt geschützte/unbekannte Keys). */
export async function setModuleBulk(
  updates: Record<string, boolean>, adminEmail?: string,
): Promise<void> {
  for (const [k, v] of Object.entries(updates)) {
    if (typeof v === "boolean" && !PROTECTED_MODULE_KEYS.has(k) && ALL_MODULE_KEYS.includes(k)) {
      await setModul(k, v, adminEmail);
    }
  }
}

/** In Modul-Quellseiten am Anfang aufrufen: deaktiviertes Modul ⇒ notFound(). */
export async function requireModul(key: string): Promise<void> {
  if (PROTECTED_MODULE_KEYS.has(key)) return;
  if (!(await istModulAktiv(key))) notFound();
}

/** Cache manuell leeren (für Tests). */
export function __clearOperatorModulesCache(): void { clearCache(); }
```

- [ ] **Step 4: Test laufen lassen — muss bestehen**

Run: `npx vitest run src/lib/__tests__/operator-modules.test.ts`
Expected: PASS (alle Cases grün).

- [ ] **Step 5: Commit**

```bash
git add src/lib/db/operator-modules.ts src/lib/__tests__/operator-modules.test.ts
git commit -m "feat(modules): operator-modules Lib (Status/Setter/Guard, Kern-Schutz)"
```

---

## Task 3: `sanitizeModuleTabs` Allowed-Filter (TDD)

**Files:**
- Modify: `src/lib/app-modules.ts:71-78` (`sanitizeModuleTabs`)
- Test: `src/lib/__tests__/app-modules.test.ts` (neu)

- [ ] **Step 1: Failing test schreiben**

```ts
import { describe, it, expect } from "vitest";
import { sanitizeModuleTabs, DEFAULT_MODULE_TABS } from "../app-modules";

describe("sanitizeModuleTabs", () => {
  it("ohne Allowed: gültige Keys bleiben, ungültige raus", () => {
    expect(sanitizeModuleTabs(["bestellungen", "quatsch", "kunden"]))
      .toEqual(["bestellungen", "kunden"]);
  });

  it("ohne Allowed + leer ⇒ Default-Tabs", () => {
    expect(sanitizeModuleTabs([])).toEqual([...DEFAULT_MODULE_TABS]);
  });

  it("dedupe + max 3", () => {
    expect(sanitizeModuleTabs(["leads", "leads", "kunden", "bestellungen", "rechnungen"]))
      .toEqual(["leads", "kunden", "bestellungen"]);
  });

  it("mit Allowed: nicht erlaubte Keys werden gefiltert", () => {
    expect(sanitizeModuleTabs(["bestellungen", "leads", "kunden"], ["bestellungen", "kunden"]))
      .toEqual(["bestellungen", "kunden"]);
  });

  it("mit Allowed + leer ⇒ Default-Tabs nach Allowed gefiltert", () => {
    expect(sanitizeModuleTabs([], ["bestellungen"])).toEqual(["bestellungen"]);
  });
});
```

- [ ] **Step 2: Test laufen lassen — muss fehlschlagen**

Run: `npx vitest run src/lib/__tests__/app-modules.test.ts`
Expected: FAIL (Allowed-Case liefert noch ungefiltert; bzw. Signatur kennt 2. Param nicht).

- [ ] **Step 3: `sanitizeModuleTabs` ersetzen**

Ersetze die Funktion (`src/lib/app-modules.ts`, aktuell Zeilen 70-78) durch:

```ts
/**
 * Sanitisiert eine Tab-Auswahl: nur bekannte (und optional erlaubte) Keys,
 * dedupe, exakt ≤3. `allowed` (z.B. aktive Module) filtert zusätzlich; bei
 * leerem Ergebnis fällt es auf die Default-Tabs zurück — diese werden, wenn
 * `allowed` gesetzt ist, ebenfalls nach `allowed` gefiltert.
 */
export function sanitizeModuleTabs(keys: unknown, allowed?: Iterable<string>): string[] {
  const allowSet = allowed ? new Set(allowed) : null;
  const ok = (k: string) => VALID_TAB_KEYS.has(k) && (!allowSet || allowSet.has(k));

  const arr = Array.isArray(keys) ? keys : [];
  const clean = arr
    .filter((k): k is string => typeof k === "string" && ok(k))
    .filter((k, i, a) => a.indexOf(k) === i)
    .slice(0, 3);
  if (clean.length > 0) return clean;

  // Fallback: ohne allowed exakt das alte Verhalten (unveränderte Defaults).
  return allowSet ? DEFAULT_MODULE_TABS.filter(ok) : [...DEFAULT_MODULE_TABS];
}
```

- [ ] **Step 4: Test laufen lassen — muss bestehen**

Run: `npx vitest run src/lib/__tests__/app-modules.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/app-modules.ts src/lib/__tests__/app-modules.test.ts
git commit -m "feat(modules): sanitizeModuleTabs filtert optional nach aktiven Modulen"
```

---

## Task 4: Server-Action `setModuleBereicheAction`

**Files:**
- Create: `src/app/(admin)/admin/einstellungen/bereiche/actions.ts`

- [ ] **Step 1: Action schreiben**

```ts
"use server";

import { revalidatePath } from "next/cache";
import { requireAdminSession } from "@/lib/auth/config";
import { setModuleBulk, PROTECTED_MODULE_KEYS } from "@/lib/db/operator-modules";
import { APP_MODULES } from "@/lib/app-modules";

export type BereicheResult = { ok: true } | { ok: false; fehler: string };

/**
 * Bulk-Save der Modul-Schalter. Checkbox checked = "on", unchecked = fehlt in
 * FormData. Geschützte Module werden nicht ausgelesen (bleiben aktiv).
 */
export async function setModuleBereicheAction(
  _prev: BereicheResult | null,
  formData: FormData,
): Promise<BereicheResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, fehler: "Нет прав" };

  const updates: Record<string, boolean> = {};
  for (const m of APP_MODULES) {
    if (PROTECTED_MODULE_KEYS.has(m.key)) continue;
    updates[m.key] = formData.get(m.key) === "on";
  }

  try {
    await setModuleBulk(updates, session.user.email ?? undefined);
    // /app & /admin-Layouts lesen aktive Module → Cache der Layouts erneuern.
    revalidatePath("/app", "layout");
    revalidatePath("/admin", "layout");
    return { ok: true };
  } catch (err) {
    return { ok: false, fehler: err instanceof Error ? err.message : "Ошибка сохранения" };
  }
}
```

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: PASS (keine Fehler in der neuen Datei).

- [ ] **Step 3: Commit**

```bash
git add "src/app/(admin)/admin/einstellungen/bereiche/actions.ts"
git commit -m "feat(modules): setModuleBereicheAction (Bulk-Save Modul-Schalter)"
```

---

## Task 5: Einstellungs-Seite „Разделы" + Re-Export

**Files:**
- Create: `src/app/(admin)/admin/einstellungen/bereiche/page.tsx`
- Create: `src/app/(admin)/admin/einstellungen/bereiche/client.tsx`
- Create: `src/app/app/(modules)/einstellungen/bereiche/page.tsx`

- [ ] **Step 1: Server-Seite schreiben**

`src/app/(admin)/admin/einstellungen/bereiche/page.tsx`:

```tsx
import { getModuleBase } from "@/lib/module-base-server";
import { LayoutGrid, Info } from "lucide-react";
import { getModulStatus, PROTECTED_MODULE_KEYS } from "@/lib/db/operator-modules";
import { APP_MODULES, MENU_GROUP_ORDER } from "@/lib/app-modules";
import { BereicheFormular } from "./client";
import { BackLink } from "@/components/ui/back-link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Разделы" };
export const dynamic    = "force-dynamic";
export const revalidate = 0;

/**
 * Admin > Einstellungen > Разделы
 *
 * Globale An/Aus-Schalter für die Operator-Module. Wirkt sofort: deaktiviertes
 * Modul verschwindet aus Menü/Tab-Bar und seine Route gibt 404. Kern-Module
 * (Настройки/Товары/Заказы) sind geschützt (immer an).
 */
export default async function BereichePage() {
  const base   = await getModuleBase();
  const status = await getModulStatus();

  // Serialisierbare Liste (Icons bleiben in der Registry, nicht über Server-Grenze).
  const module = APP_MODULES.map(m => ({
    key:           m.key,
    label:         m.label,
    group:         m.group,
    enabled:       status[m.key] !== false,
    protectedKern: PROTECTED_MODULE_KEYS.has(m.key),
  }));

  return (
    <div className="space-y-5 max-w-3xl">
      <BackLink href={`${base}/einstellungen`}>Настройки</BackLink>

      <header>
        <p className="text-[11px] uppercase font-medium mb-1" style={{ letterSpacing: "0.28em", color: "var(--color-coral)" }}>
          ✦ Система
        </p>
        <h1 className="flex items-center gap-2" style={{ fontFamily: "var(--font-display)", fontSize: 26, color: "var(--color-ink)" }}>
          <LayoutGrid className="w-5 h-5" style={{ color: "var(--color-coral)" }} />
          Разделы
        </h1>
        <p className="text-[12px] font-sans mt-0.5" style={{ color: "var(--color-ink-soft)" }}>
          Включить/выключить разделы операторской панели
        </p>
      </header>

      <div className="settings-note p-4 flex items-start gap-3">
        <Info className="w-4 h-4 shrink-0 mt-0.5" style={{ color: "var(--color-coral)" }} />
        <div className="text-sm font-sans" style={{ color: "var(--color-ink)" }}>
          <p>
            Выключенный раздел исчезает из меню и нижней панели, а его страница
            возвращает <strong>404</strong>. Изменения вступают в силу сразу (кэш 5 секунд).
          </p>
          <p className="mt-1 text-xs" style={{ color: "var(--color-ink-mute)" }}>
            «Настройки», «Товары» и «Заказы» защищены и всегда включены.
          </p>
        </div>
      </div>

      <BereicheFormular module={module} groupOrder={MENU_GROUP_ORDER} />
    </div>
  );
}
```

- [ ] **Step 2: Client-Formular schreiben**

`src/app/(admin)/admin/einstellungen/bereiche/client.tsx`:

```tsx
"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { CheckCircle2, AlertCircle, Lock } from "lucide-react";
import { setModuleBereicheAction, type BereicheResult } from "./actions";

interface ModuleItem {
  key: string; label: string; group: string; enabled: boolean; protectedKern: boolean;
}

export function BereicheFormular({
  module, groupOrder,
}: {
  module:     ModuleItem[];
  groupOrder: string[];
}) {
  const [state, formAction, isPending] = useActionState<BereicheResult | null, FormData>(
    setModuleBereicheAction, null,
  );

  const initial = Object.fromEntries(module.map(m => [m.key, m.enabled])) as Record<string, boolean>;
  const [flags, setFlags] = useState<Record<string, boolean>>(initial);

  // Dirty nur über umschaltbare (nicht geschützte) Module.
  const toggleable = module.filter(m => !m.protectedKern);
  const dirty = toggleable.some(m => flags[m.key] !== initial[m.key]);

  return (
    <form action={formAction} className="space-y-5">
      {state?.ok === true && (
        <div className="settings-success flex items-center gap-3 p-4 text-sm font-sans" style={{ color: "#52663F" }}>
          <CheckCircle2 className="w-4 h-4" /> Сохранено.
        </div>
      )}
      {state?.ok === false && (
        <div className="settings-danger flex items-center gap-3 p-4 text-sm font-sans" style={{ color: "#A53E26" }}>
          <AlertCircle className="w-4 h-4" /> {state.fehler}
        </div>
      )}

      {groupOrder.map(group => {
        const items = module.filter(m => m.group === group);
        if (items.length === 0) return null;
        return (
          <section key={group} className="space-y-2">
            <p className="text-[11px] uppercase font-medium" style={{ letterSpacing: "0.18em", color: "var(--color-ink-mute)" }}>
              {group}
            </p>
            <div className="space-y-2">
              {items.map(m => {
                const enabled = m.protectedKern ? true : flags[m.key];
                return (
                  <label
                    key={m.key}
                    className="settings-panel flex items-start gap-4 p-4 transition-colors"
                    style={{
                      borderLeft: `4px solid ${enabled ? "var(--color-sage, #7F8C5A)" : "var(--color-line)"}`,
                      cursor:     m.protectedKern ? "default" : "pointer",
                      opacity:    m.protectedKern ? 0.9 : 1,
                    }}
                  >
                    <div className="shrink-0 mt-1 relative">
                      <input
                        type="checkbox"
                        name={m.key}
                        checked={enabled}
                        disabled={m.protectedKern}
                        onChange={e => {
                          if (m.protectedKern) return;
                          setFlags(prev => ({ ...prev, [m.key]: e.target.checked }));
                        }}
                        className="sr-only peer"
                      />
                      <div className="w-10 h-6 rounded-full transition-colors"
                           style={{ background: enabled ? "var(--color-sage, #7F8C5A)" : "#D6CFC0" }} />
                      <div className="absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-transform"
                           style={{ transform: enabled ? "translateX(16px)" : "translateX(0)" }} />
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-baseline justify-between gap-3 flex-wrap">
                        <h3 style={{ fontFamily: "var(--font-display)", fontSize: 16, color: "var(--color-ink)" }}>{m.label}</h3>
                        {m.protectedKern ? (
                          <span className="text-[10px] font-mono uppercase tracking-widest flex items-center gap-1"
                                style={{ color: "var(--color-ink-mute, #9B9B9B)" }}>
                            <Lock className="w-3 h-3" /> всегда вкл
                          </span>
                        ) : (
                          <span className="text-[10px] font-mono uppercase tracking-widest"
                                style={{ color: enabled ? "var(--color-sage, #7F8C5A)" : "var(--color-ink-mute, #9B9B9B)" }}>
                            {enabled ? "ВКЛ" : "ВЫКЛ"}
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] font-mono mt-1 opacity-60" style={{ color: "var(--color-ink-mute)" }}>
                        key: {m.key}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
          </section>
        );
      })}

      <div className="flex justify-end items-center gap-3 pt-2">
        {dirty && (
          <span className="text-xs font-sans" style={{ color: "var(--color-ink-mute)" }}>
            Есть несохранённые изменения
          </span>
        )}
        <Button variant="step" type="submit" loading={isPending} disabled={!dirty}>
          Сохранить
        </Button>
      </div>
    </form>
  );
}
```

- [ ] **Step 3: Re-Export für `/app` schreiben**

`src/app/app/(modules)/einstellungen/bereiche/page.tsx`:

```tsx
export { default } from "@/app/(admin)/admin/einstellungen/bereiche/page";
```

- [ ] **Step 4: Typecheck**

Run: `npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add "src/app/(admin)/admin/einstellungen/bereiche/page.tsx" \
        "src/app/(admin)/admin/einstellungen/bereiche/client.tsx" \
        "src/app/app/(modules)/einstellungen/bereiche/page.tsx"
git commit -m "feat(modules): Einstellungs-Seite 'Разделы' (Modul-Schalter, gruppiert)"
```

---

## Task 6: Index-Eintrag „Разделы"

**Files:**
- Modify: `src/app/(admin)/admin/einstellungen/page.tsx` (Import-Block + „Система"-Sektion)

- [ ] **Step 1: Icon importieren**

In `src/app/(admin)/admin/einstellungen/page.tsx` den Lucide-Import (aktuell Zeilen 4-7) um `LayoutGrid` ergänzen:

```tsx
import {
  Shield, Briefcase, UserCheck, ToggleLeft, Activity,
  Palette, MessageSquareText, Sparkles, Send, Receipt, Settings, ChevronDown, LayoutGrid,
} from "lucide-react";
```

- [ ] **Step 2: SettingsRow in „Система" ergänzen**

In der „Система"-Sektion die neue Zeile **vor** „Системное состояние" einfügen:

```tsx
        <div className="settings-list">
          <SettingsRow href={`${base}/einstellungen/module`}   icon={ToggleLeft} title="Модули"              desc="Вкл/выкл функции" />
          <SettingsRow href={`${base}/einstellungen/bereiche`} icon={LayoutGrid} title="Разделы"             desc="Вкл/выкл разделы панели" />
          <SettingsRow href={`${base}/einstellungen/system`}   icon={Activity}   title="Системное состояние" desc="БД, Redis, e-mail, uploads" />
        </div>
```

- [ ] **Step 3: Typecheck**

Run: `npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add "src/app/(admin)/admin/einstellungen/page.tsx"
git commit -m "feat(modules): 'Разделы' in den Einstellungs-Index (Система)"
```

---

## Task 7: Menü + Tab-Bar nach aktiven Modulen filtern

**Files:**
- Modify: `src/app/app/(modules)/layout.tsx`
- Modify: `src/app/app/(today)/layout.tsx`
- Modify: `src/app/app/(today)/menu/page.tsx`
- Modify: `src/app/app/(today)/menu/menu-client.tsx`
- Modify: `src/components/app/tabbar-editor.tsx`

- [ ] **Step 1: `(modules)/layout.tsx` ersetzen**

```tsx
import { auth } from "@/lib/auth/config";
import { AppShell } from "../app-shell";
import { getOperatorPreferences } from "@/lib/db/operator-preferences";
import { aktiveModulKeys } from "@/lib/db/operator-modules";
import { sanitizeModuleTabs } from "@/lib/app-modules";
import { adminBadgeCounts } from "@/lib/db/dashboard-v2";

/* (modules) — volle Breite App-Hülle für die unter /app gespiegelten
   /admin-Module. Tab-Bar-Prefs, Badges + aktive Module serverseitig laden;
   die mittleren Tabs werden auf aktive Module gefiltert. */
export default async function ModulesLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  const [prefs, badges, activeKeys] = await Promise.all([
    session?.user?.id ? getOperatorPreferences(session.user.id) : Promise.resolve(null),
    adminBadgeCounts().catch(() => null),
    aktiveModulKeys(),
  ]);
  const middleTabs = sanitizeModuleTabs(prefs?.module_tabs ?? null, activeKeys);
  return (
    <AppShell userName={session?.user?.name} middleTabs={middleTabs} badges={badges} fluid>
      {children}
    </AppShell>
  );
}
```

- [ ] **Step 2: `(today)/layout.tsx` ersetzen**

```tsx
import { auth } from "@/lib/auth/config";
import { AppShell } from "../app-shell";
import { getOperatorPreferences } from "@/lib/db/operator-preferences";
import { aktiveModulKeys } from "@/lib/db/operator-modules";
import { sanitizeModuleTabs } from "@/lib/app-modules";
import { adminBadgeCounts } from "@/lib/db/dashboard-v2";

/* (today) — schmale App-Hülle für Сегодня + Меню. Tab-Bar-Prefs, Badges +
   aktive Module serverseitig laden; mittlere Tabs auf aktive Module gefiltert. */
export default async function TodayLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  const [prefs, badges, activeKeys] = await Promise.all([
    session?.user?.id ? getOperatorPreferences(session.user.id) : Promise.resolve(null),
    adminBadgeCounts().catch(() => null),
    aktiveModulKeys(),
  ]);
  const middleTabs = sanitizeModuleTabs(prefs?.module_tabs ?? null, activeKeys);
  return (
    <AppShell userName={session?.user?.name} middleTabs={middleTabs} badges={badges}>
      {children}
    </AppShell>
  );
}
```

> Hinweis: `AppShell` bleibt unverändert — es bekommt jetzt immer eine bereits gefilterte, nicht-leere `middleTabs`-Liste.

- [ ] **Step 3: `menu/page.tsx` ersetzen**

```tsx
import { auth } from "@/lib/auth/config";
import { adminBadgeCounts } from "@/lib/db/dashboard-v2";
import { getOperatorPreferences } from "@/lib/db/operator-preferences";
import { aktiveModulKeys } from "@/lib/db/operator-modules";
import { MenuClient } from "./menu-client";

export const dynamic = "force-dynamic";

/* /app/menu — Modul-Übersicht. Ansicht + Tab-Bar-Editor in MenuClient; Daten
   (Badges, Prefs, aktive Module) hier serverseitig geladen. */
export default async function AppMenuPage() {
  const session = await auth();
  const [badges, prefs, activeKeys] = await Promise.all([
    adminBadgeCounts().catch(() => null),
    session?.user?.id ? getOperatorPreferences(session.user.id) : Promise.resolve(null),
    aktiveModulKeys(),
  ]);

  return (
    <MenuClient
      badges={badges}
      initialView={prefs?.view_style ?? "tiles"}
      initialTabs={prefs?.module_tabs ?? ["bestellungen", "kunden", "leads"]}
      activeKeys={activeKeys}
    />
  );
}
```

- [ ] **Step 4: `menu-client.tsx` anpassen**

(a) Prop-Typ erweitern (aktuell Zeilen 15-21):

```tsx
export function MenuClient({
  badges, initialView, initialTabs, activeKeys,
}: {
  badges:      AdminBadgeCounts | null;
  initialView: View;
  initialTabs: string[];
  activeKeys:  string[];
}) {
```

(b) Direkt nach der `useState`/`useTransition`-Zeile für `editorOpen` (aktuell Zeile 26) ein Set anlegen:

```tsx
  const active = new Set(activeKeys);
```

(c) Gruppen-Filter (aktuell Zeile 65) erweitern:

```tsx
        const items = APP_MODULES.filter(m => m.group === group && active.has(m.key));
```

(d) Den `TabBarEditor`-Aufruf (aktuell Zeilen 120-124) um `activeKeys` ergänzen:

```tsx
        <TabBarEditor
          initialTabs={initialTabs}
          activeKeys={activeKeys}
          onClose={() => setEditorOpen(false)}
          onSaved={() => { setEditorOpen(false); router.refresh(); }}
        />
```

- [ ] **Step 5: `tabbar-editor.tsx` anpassen**

(a) Import-Zeile (aktuell Zeile 14) bleibt; (b) Props + `selected`-Init + `available` ändern:

Props-Block (aktuell Zeilen 20-26):

```tsx
export function TabBarEditor({
  initialTabs, activeKeys, onClose, onSaved,
}: {
  initialTabs: string[];
  activeKeys:  string[];
  onClose:  () => void;
  onSaved:  () => void;
}) {
```

`selected`-Init (aktuell Zeile 28) — deaktivierte Keys aus der gespeicherten Auswahl filtern:

```tsx
  const [selected, setSelected] = useState<string[]>(() => sanitizeModuleTabs(initialTabs, activeKeys));
```

`available`-Liste (aktuell Zeile 36) — nur aktive Module anbieten:

```tsx
  const available = APP_MODULES.filter(m => !selected.includes(m.key) && activeKeys.includes(m.key));
```

- [ ] **Step 6: Typecheck + bestehende Tests**

Run: `npx tsc --noEmit && npx vitest run`
Expected: PASS (tsc ohne Fehler; vitest grün inkl. der neuen Lib-/app-modules-Tests).

- [ ] **Step 7: Commit**

```bash
git add "src/app/app/(modules)/layout.tsx" "src/app/app/(today)/layout.tsx" \
        "src/app/app/(today)/menu/page.tsx" "src/app/app/(today)/menu/menu-client.tsx" \
        "src/components/app/tabbar-editor.tsx"
git commit -m "feat(modules): Menü + Tab-Bar blenden deaktivierte Module aus"
```

---

## Task 8: Route-Guard auf den 19 Modul-Quellseiten

**Files (alle `src/app/(admin)/admin/...`):** je `page.tsx` zwei identische Änderungen — Import + erste Zeile im Funktionskörper.

**Muster** (Beispiel `journal/page.tsx`):

(a) Import bei den übrigen Imports ergänzen:

```tsx
import { requireModul } from "@/lib/db/operator-modules";
```

(b) Als **allererste Anweisung** im Body der `default export`-async-Funktion:

```tsx
export default async function JournalAdminPage() {
  await requireModul("journal");
  // … bestehender Code (z.B. const base = await getModuleBase(); …)
```

> Der Guard MUSS die erste Anweisung sein (vor jeder DB-/Daten-Arbeit), damit ein deaktiviertes Modul sofort 404 liefert. Über die `/app`-Re-Exporte greift derselbe Guard automatisch auch für `/app/<modul>`.

- [ ] **Step 1: Guard in alle 19 Seiten einfügen** — Datei → einzufügender Key:

| # | Datei (`src/app/(admin)/admin/…`) | `requireModul(...)` |
|---|---|---|
| 1 | `rechnungen/page.tsx` | `"rechnungen"` |
| 2 | `statistiken/page.tsx` | `"statistiken"` |
| 3 | `preisanalyse/page.tsx` | `"preisanalyse"` |
| 4 | `kategorien/page.tsx` | `"kategorien"` |
| 5 | `heros/page.tsx` | `"heros"` |
| 6 | `coupons/page.tsx` | `"coupons"` |
| 7 | `kunden/page.tsx` | `"kunden"` |
| 8 | `b2b/page.tsx` | `"b2b"` |
| 9 | `leads/page.tsx` | `"leads"` |
| 10 | `kontakt/page.tsx` | `"kontakt"` |
| 11 | `crm/pipeline/page.tsx` | `"crm-pipeline"` |
| 12 | `crm/segments/page.tsx` | `"crm-segments"` |
| 13 | `crm/flows/page.tsx` | `"crm-flows"` |
| 14 | `crm/tasks/page.tsx` | `"crm-tasks"` |
| 15 | `affiliates/page.tsx` | `"affiliates"` |
| 16 | `provisionen/page.tsx` | `"provisionen"` |
| 17 | `auszahlungen/page.tsx` | `"auszahlungen"` |
| 18 | `journal/page.tsx` | `"journal"` |
| 19 | `newsletter/page.tsx` | `"newsletter"` |

> **Nicht** anfassen: `produkte`, `bestellungen`, `einstellungen` (geschützt — `requireModul` würde dort ohnehin nur sofort zurückkehren). Auch Unterseiten (z. B. `produkte/[id]`, `kunden/[id]`) sind nicht im Scope.

- [ ] **Step 2: Verifizieren, dass alle 19 den Guard tragen**

Run: `npx tsc --noEmit`
Expected: PASS.
Run (Zählung, PowerShell): `(Select-String -Path "src/app/(admin)/admin/**/page.tsx" -Pattern "requireModul\(" -AllMatches).Count`
Expected: `19`.

- [ ] **Step 3: Smoke-Test des Guards (eine Seite)**

Run: `npx vitest run src/lib/__tests__/operator-modules.test.ts`
Expected: PASS (deckt `requireModul`-Logik ab; die Seiten rufen dieselbe Funktion auf).

- [ ] **Step 4: Commit**

```bash
git add "src/app/(admin)/admin/rechnungen/page.tsx" "src/app/(admin)/admin/statistiken/page.tsx" \
        "src/app/(admin)/admin/preisanalyse/page.tsx" "src/app/(admin)/admin/kategorien/page.tsx" \
        "src/app/(admin)/admin/heros/page.tsx" "src/app/(admin)/admin/coupons/page.tsx" \
        "src/app/(admin)/admin/kunden/page.tsx" "src/app/(admin)/admin/b2b/page.tsx" \
        "src/app/(admin)/admin/leads/page.tsx" "src/app/(admin)/admin/kontakt/page.tsx" \
        "src/app/(admin)/admin/crm/pipeline/page.tsx" "src/app/(admin)/admin/crm/segments/page.tsx" \
        "src/app/(admin)/admin/crm/flows/page.tsx" "src/app/(admin)/admin/crm/tasks/page.tsx" \
        "src/app/(admin)/admin/affiliates/page.tsx" "src/app/(admin)/admin/provisionen/page.tsx" \
        "src/app/(admin)/admin/auszahlungen/page.tsx" "src/app/(admin)/admin/journal/page.tsx" \
        "src/app/(admin)/admin/newsletter/page.tsx"
git commit -m "feat(modules): requireModul-Guard auf den 19 abschaltbaren Modul-Seiten"
```

---

## Task 9: Vollverifikation, Migration anwenden, Stand + Push

**Files:**
- Modify: `PROJECT_STATE.md` (Changelog + Stand)

- [ ] **Step 1: Volllauf grün**

Run: `npx tsc --noEmit`
Expected: PASS.
Run: `npx vitest run`
Expected: PASS (alle bestehenden + neue Tests).
Run: `npx next build`
Expected: Build grün (Exit aus dem Log lesen, nicht dem Wrapper-Exit trauen — PROJECT_STATE-Konvention).

- [ ] **Step 2: Migration 068 manuell gegen Prod anwenden**

Über `mcp__supabase` (`apply_migration` oder `execute_sql` mit dem Inhalt aus Task 1) gegen die Prod-DB ausführen. Danach prüfen:
`SELECT to_regclass('sebo.operator_module_flags');` → nicht NULL.

- [ ] **Step 3: Live-Verifikation (nach Deploy)**

1. `/app/einstellungen/bereiche` öffnen → Toggles gruppiert; „Настройки"/„Товары"/„Заказы" disabled mit „всегда вкл".
2. „Журнал" deaktivieren, speichern → nach ~5 s aus Menü (`/app/menu`) + Tab-Bar-Editor verschwunden; `/app/journal` und `/admin/journal` geben 404.
3. „Журнал" reaktivieren → wieder sichtbar + erreichbar.

- [ ] **Step 4: PROJECT_STATE.md aktualisieren**

- Changelog-Eintrag oben (UTC via `date -u +"%Y-%m-%d %H:%M UTC"`), Format
  `YYYY-MM-DD HH:MM UTC · (dieser Commit) · feat(modules): Operator-Module global ab-/anschaltbar …`.
- Im „Offen"-Abschnitt den Punkt als erledigt vermerken bzw. die neue Seite kurz im Stand notieren.

- [ ] **Step 5: Commit + Push**

```bash
git add PROJECT_STATE.md
git commit -m "docs(state): Operator-Modul-Aktivierung — Changelog + Stand"
git push
```

Expected: `pre-push`-Hook passiert (jüngster Commit fasst `PROJECT_STATE.md` an) → Coolify-Deploy.

---

## Self-Review (durchgeführt)

**Spec-Coverage:** Datenmodell (T1) · Lib inkl. Kern-Schutz/fail-open/Audit (T2) · UI-Seite „Разделы" + Index (T5/T6) · Menü/Tab-Bar-Filter (T3/T7) · Route-Guard 19 Seiten (T8) · Tests (T2/T3) · Verifikation + manuelle Migration (T9). Alle Spec-Abschnitte abgedeckt.

**Placeholder-Scan:** Keine TBD/TODO; jeder Code-Step zeigt vollständigen Code; der 19-fach-Guard ist über Muster + vollständige Datei/Key-Tabelle eindeutig (kein „siehe Task N").

**Typ-Konsistenz:** `getModulStatus`/`istModulAktiv`/`aktiveModulKeys`/`setModul`/`setModuleBulk`/`requireModul`/`PROTECTED_MODULE_KEYS`/`__clearOperatorModulesCache` einheitlich über T2/T4/T5/T7/T8. `sanitizeModuleTabs(keys, allowed?)`-Signatur konsistent in T3/T7. `BereicheResult`/`setModuleBereicheAction` in T4/T5. `MenuClient`/`TabBarEditor` um `activeKeys: string[]` erweitert (T7).

**Out-of-Scope dokumentiert:** klassische `/admin`-Sidebar + ⌘K bewusst ungefiltert (Route-404 als Netz); Modul-Unterseiten ungeschützt.
