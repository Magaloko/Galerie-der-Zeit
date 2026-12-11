# Operator-Menü konfigurierbar — Implementierungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Admin konfiguriert global Reihenfolge/Namen/Gruppen-Zuordnung der Operator-Menüpunkte; jeder Operator blendet einzelne Punkte für sich aus. Wirkt auf das `/app`-Menü; umbenannte Labels auch in der Tab-Bar.

**Architecture:** Reine Auflösungs-Schicht `menu-config.ts` (Default aus `APP_MODULES`, robust gegen neue/entfernte Module) + globaler JSON-Store `operator-menu.ts` (`affiliate_einstellungen`) + pro-User `hidden_modules` in `operator_preferences`. Menü rendert aus aufgelösten Gruppen; Global-Editor unter `/einstellungen/menu`; Hide-Edit-Modus in `/app/menu`.

**Tech Stack:** Next.js 16 App Router, React 19, TS, Postgres (`sebo`), Vitest.
Spec: `docs/superpowers/specs/2026-06-04-operator-menu-konfigurierbar-design.md`.

**Editor-Mechanik (bewusste Implementierungs-Entscheidung):** Der Global-Editor nutzt **Hoch/Runter-Pfeile + ein Gruppen-Dropdown + Inline-Rename-Felder** statt Cross-Container-Drag&Drop — funktional identisch (Reihenfolge/Zuordnung/Umbenennen), aber deutlich robuster/wartbarer. Drag wäre ein optionales späteres Upgrade.

---

## File Structure

**Neu:**
- `src/lib/menu-config.ts` — Typen (`MenuGroupConfig`, `OperatorMenuConfig`, `ResolvedGroup`) + reine Funktionen `defaultMenuConfig`, `resolveLabel`, `resolveOperatorMenu`.
- `src/lib/db/operator-menu.ts` — `getOperatorMenuConfig`/`setOperatorMenuConfig` (JSON in `affiliate_einstellungen`).
- `src/lib/__tests__/menu-config.test.ts`.
- `src/app/(admin)/admin/einstellungen/menu/{page,client,actions}.tsx` + `src/app/app/(modules)/einstellungen/menu/page.tsx` (Re-Export).

**Geändert:**
- `src/lib/db/operator-preferences.ts` — `hidden_modules`.
- `src/app/app/operator-prefs-actions.ts` — `setHiddenModulesAction`.
- `src/app/app/(today)/menu/page.tsx` + `menu-client.tsx` — Render aus `ResolvedGroup[]` + Hide-Edit-Modus.
- `src/app/app/(today)/layout.tsx`, `src/app/app/(modules)/layout.tsx`, `src/app/app/app-shell.tsx` — Config laden, Tab-Bar-Labels via `resolveLabel`.
- `src/app/(admin)/admin/einstellungen/page.tsx` — Index-Eintrag „Меню".

---

## Task 1: Auflösungs-Schicht `menu-config.ts` (TDD)

**Files:**
- Create: `src/lib/menu-config.ts`
- Test: `src/lib/__tests__/menu-config.test.ts`

- [ ] **Step 1: Failing test schreiben**

`src/lib/__tests__/menu-config.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { APP_MODULES, MENU_GROUP_ORDER } from "@/lib/app-modules";
import { defaultMenuConfig, resolveLabel, resolveOperatorMenu } from "@/lib/menu-config";

const ALL = APP_MODULES.map(m => m.key);

describe("defaultMenuConfig", () => {
  it("enthält alle Module + Gruppen in MENU_GROUP_ORDER", () => {
    const c = defaultMenuConfig();
    expect(c.groups.map(g => g.key)).toEqual([...MENU_GROUP_ORDER]);
    const keys = c.groups.flatMap(g => g.modules).sort();
    expect(keys).toEqual([...ALL].sort());
  });
});

describe("resolveLabel", () => {
  it("Default-Label ohne Config", () => {
    expect(resolveLabel("bestellungen", null)).toBe("Заказы");
  });
  it("Umbenennung gewinnt", () => {
    expect(resolveLabel("bestellungen", { groups: [], moduleLabels: { bestellungen: "Продажи!" } }))
      .toBe("Продажи!");
  });
});

describe("resolveOperatorMenu", () => {
  it("ohne Config = Default-Struktur, nur aktive Keys", () => {
    const r = resolveOperatorMenu(["bestellungen", "produkte"], null);
    const flat = r.flatMap(g => g.module.map(m => m.key));
    expect(flat.sort()).toEqual(["bestellungen", "produkte"]);
    expect(r.every(g => g.module.length > 0)).toBe(true); // leere Gruppen raus
  });

  it("Custom-Config ändert Gruppe/Reihenfolge", () => {
    const cfg = {
      groups: [
        { key: "Каталог", label: "Каталог", modules: ["bestellungen", "produkte"] },
      ],
      moduleLabels: {},
    };
    const r = resolveOperatorMenu(["bestellungen", "produkte"], cfg);
    expect(r[0].key).toBe("Каталог");
    expect(r[0].module.map(m => m.key)).toEqual(["bestellungen", "produkte"]);
  });

  it("hiddenKeys entfernt Module", () => {
    const r = resolveOperatorMenu(["bestellungen", "produkte"], null, ["produkte"]);
    expect(r.flatMap(g => g.module.map(m => m.key))).not.toContain("produkte");
  });

  it("aktives Modul nicht in Config → an Default-Gruppe angehängt (nicht verloren)", () => {
    const cfg = { groups: [{ key: "Продажи", label: "Продажи", modules: [] }], moduleLabels: {} };
    const r = resolveOperatorMenu(["journal"], cfg); // journal default-group = Контент
    expect(r.flatMap(g => g.module.map(m => m.key))).toContain("journal");
  });

  it("unbekannter Modul-Key in Config wird ignoriert", () => {
    const cfg = { groups: [{ key: "Продажи", label: "X", modules: ["quatsch", "bestellungen"] }], moduleLabels: {} };
    const r = resolveOperatorMenu(["bestellungen"], cfg);
    expect(r.flatMap(g => g.module.map(m => m.key))).toEqual(["bestellungen"]);
  });
});
```

- [ ] **Step 2: Test laufen lassen — muss fehlschlagen**

Run: `npx vitest run src/lib/__tests__/menu-config.test.ts`
Expected: FAIL („Failed to resolve import @/lib/menu-config").

- [ ] **Step 3: Implementieren**

`src/lib/menu-config.ts`:

```ts
import { APP_MODULES, MODULE_BY_KEY, MENU_GROUP_ORDER } from "@/lib/app-modules";

export interface MenuGroupConfig { key: string; label: string; modules: string[] }
export interface OperatorMenuConfig { groups: MenuGroupConfig[]; moduleLabels: Record<string, string> }

export interface ResolvedGroup {
  key: string;
  label: string;
  module: { key: string; label: string }[];
}

/** Default-Config aus der Registry (Gruppen in MENU_GROUP_ORDER, Module in APP_MODULES-Order). */
export function defaultMenuConfig(): OperatorMenuConfig {
  return {
    groups: MENU_GROUP_ORDER.map(g => ({
      key:     g,
      label:   g,
      modules: APP_MODULES.filter(m => m.group === g).map(m => m.key),
    })),
    moduleLabels: {},
  };
}

/** Modul-Label: globale Umbenennung > Registry-Default. */
export function resolveLabel(key: string, config: OperatorMenuConfig | null): string {
  const custom = config?.moduleLabels?.[key];
  if (custom && custom.trim()) return custom.trim();
  return MODULE_BY_KEY[key]?.label ?? key;
}

/**
 * Fertige, sortierte Gruppen fürs Menü: nur aktive (Разделы) Keys, ohne hiddenKeys,
 * Reihenfolge/Gruppen/Labels aus config (sonst Default). Robust: unbekannte Keys raus;
 * aktive Module ohne Config-Platz → an Default-Gruppe angehängt.
 */
export function resolveOperatorMenu(
  activeKeys: string[],
  config: OperatorMenuConfig | null,
  hiddenKeys: string[] = [],
): ResolvedGroup[] {
  const active = new Set(activeKeys);
  const hidden = new Set(hiddenKeys);
  const validGroup = new Set<string>(MENU_GROUP_ORDER);
  const cfg = config ?? defaultMenuConfig();
  const placed = new Set<string>();
  const groups: ResolvedGroup[] = [];

  const usable = (k: string) => MODULE_BY_KEY[k] && active.has(k) && !hidden.has(k) && !placed.has(k);

  for (const g of cfg.groups) {
    if (!validGroup.has(g.key)) continue; // unbekannte Gruppe → Module fallen in den Merge unten
    const mods = g.modules
      .filter(usable)
      .map(k => { placed.add(k); return { key: k, label: resolveLabel(k, config) }; });
    groups.push({ key: g.key, label: g.label?.trim() || g.key, module: mods });
  }

  // Merge: aktive Module ohne Platz → an ihre Default-Gruppe (in Registry-Reihenfolge).
  for (const m of APP_MODULES) {
    if (!usable(m.key)) continue;
    let grp = groups.find(x => x.key === m.group);
    if (!grp) { grp = { key: m.group, label: m.group, module: [] }; groups.push(grp); }
    grp.module.push({ key: m.key, label: resolveLabel(m.key, config) });
    placed.add(m.key);
  }

  return groups.filter(g => g.module.length > 0);
}
```

- [ ] **Step 4: Test laufen lassen — muss bestehen**

Run: `npx vitest run src/lib/__tests__/menu-config.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/menu-config.ts src/lib/__tests__/menu-config.test.ts
git commit -m "feat(menu): Aufloesungs-Schicht menu-config (default/resolveLabel/resolveOperatorMenu)"
```

---

## Task 2: Globaler Config-Store `operator-menu.ts`

**Files:**
- Create: `src/lib/db/operator-menu.ts`

- [ ] **Step 1: Implementieren** (Vorbild `getSpotlightConfig`/`setSpotlightConfig`)

```ts
import { query } from "./index";
import type { OperatorMenuConfig } from "@/lib/menu-config";

const MENU_CONFIG_KEY = "operator_menu_config";

/** Globale Menü-Config lesen. null = keine gesetzt (Aufrufer nutzt defaultMenuConfig). */
export async function getOperatorMenuConfig(): Promise<OperatorMenuConfig | null> {
  try {
    const r = await query<{ wert: string }>(
      `SELECT wert FROM sebo.affiliate_einstellungen WHERE schluessel = $1`,
      [MENU_CONFIG_KEY],
    );
    if (!r.rows[0]?.wert) return null;
    const parsed = JSON.parse(r.rows[0].wert) as Partial<OperatorMenuConfig>;
    if (!parsed || !Array.isArray(parsed.groups)) return null;
    return { groups: parsed.groups, moduleLabels: parsed.moduleLabels ?? {} };
  } catch {
    return null;
  }
}

/** Globale Menü-Config speichern (UPSERT). */
export async function setOperatorMenuConfig(cfg: OperatorMenuConfig): Promise<void> {
  const clean: OperatorMenuConfig = {
    groups: (cfg.groups ?? []).map(g => ({
      key:     String(g.key),
      label:   String(g.label ?? ""),
      modules: Array.isArray(g.modules) ? g.modules.map(String) : [],
    })),
    moduleLabels: cfg.moduleLabels && typeof cfg.moduleLabels === "object" ? cfg.moduleLabels : {},
  };
  await query(
    `INSERT INTO sebo.affiliate_einstellungen (schluessel, wert, beschreibung, aktualisiert_am)
     VALUES ($1, $2, $3, now())
     ON CONFLICT (schluessel) DO UPDATE SET wert = EXCLUDED.wert, aktualisiert_am = now()`,
    [MENU_CONFIG_KEY, JSON.stringify(clean), "Operator-Menü-Konfiguration (JSON)"],
  );
}
```

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add src/lib/db/operator-menu.ts
git commit -m "feat(menu): operator-menu Config-Store (affiliate_einstellungen JSON)"
```

---

## Task 3: `hidden_modules` in operator-preferences (TDD)

**Files:**
- Modify: `src/lib/db/operator-preferences.ts`
- Test: `src/lib/__tests__/operator-preferences.test.ts` (neu)

- [ ] **Step 1: Failing test schreiben**

`src/lib/__tests__/operator-preferences.test.ts`:

```ts
import { describe, it, expect, beforeEach, vi } from "vitest";

const queryMock = vi.fn();
vi.mock("../db/index", () => ({ query: (...a: unknown[]) => queryMock(...a) }));

import { getOperatorPreferences } from "../db/operator-preferences";

beforeEach(() => queryMock.mockReset());

describe("getOperatorPreferences hidden_modules", () => {
  it("fehlendes Feld → []", async () => {
    queryMock.mockResolvedValue({ rows: [{ operator_preferences: { view_style: "tiles", module_tabs: [] } }] });
    const p = await getOperatorPreferences("u1");
    expect(p.hidden_modules).toEqual([]);
  });

  it("nur bekannte Modul-Keys bleiben erhalten", async () => {
    queryMock.mockResolvedValue({ rows: [{ operator_preferences: {
      view_style: "tiles", module_tabs: [], hidden_modules: ["journal", "quatsch"],
    } }] });
    const p = await getOperatorPreferences("u1");
    expect(p.hidden_modules).toContain("journal");
    expect(p.hidden_modules).not.toContain("quatsch");
  });

  it("DB-Fehler → Default mit leerem hidden_modules", async () => {
    queryMock.mockRejectedValue(new Error("x"));
    const p = await getOperatorPreferences("u1");
    expect(p.hidden_modules).toEqual([]);
  });
});
```

- [ ] **Step 2: Test laufen lassen — muss fehlschlagen**

Run: `npx vitest run src/lib/__tests__/operator-preferences.test.ts`
Expected: FAIL (`hidden_modules` existiert noch nicht im Typ/Default).

- [ ] **Step 3: `operator-preferences.ts` anpassen**

(a) Import oben ergänzen:
```ts
import { sanitizeModuleTabs, DEFAULT_MODULE_TABS, MODULE_BY_KEY } from "@/lib/app-modules";
```
(b) Interface + Default:
```ts
export interface OperatorPreferences {
  view_style:     "tiles" | "list";
  module_tabs:    string[];
  hidden_modules: string[];
}

export const DEFAULT_OPERATOR_PREFERENCES: OperatorPreferences = {
  view_style:     "tiles",
  module_tabs:    [...DEFAULT_MODULE_TABS],
  hidden_modules: [],
};
```
(c) Helper zum Sanitisieren (bekannte Keys, dedupe) — vor `getOperatorPreferences` einfügen:
```ts
function sanitizeHidden(keys: unknown): string[] {
  const arr = Array.isArray(keys) ? keys : [];
  return arr.filter((k): k is string => typeof k === "string" && !!MODULE_BY_KEY[k])
            .filter((k, i, a) => a.indexOf(k) === i);
}
```
(d) In `getOperatorPreferences` das Mapping erweitern (im `return` nach dem Lesen von `raw`):
```ts
    return {
      view_style:     raw.view_style === "list" ? "list" : "tiles",
      module_tabs:    sanitizeModuleTabs(raw.module_tabs),
      hidden_modules: sanitizeHidden((raw as { hidden_modules?: unknown }).hidden_modules),
    };
```
(e) In `setOperatorPreferences` das `next`-Objekt erweitern:
```ts
  const next: OperatorPreferences = {
    view_style:  updates.view_style === "list" ? "list"
               : updates.view_style === "tiles" ? "tiles"
               : current.view_style,
    module_tabs: updates.module_tabs !== undefined
               ? sanitizeModuleTabs(updates.module_tabs)
               : current.module_tabs,
    hidden_modules: updates.hidden_modules !== undefined
               ? sanitizeHidden(updates.hidden_modules)
               : current.hidden_modules,
  };
```
(Beide Fallback-Returns in `getOperatorPreferences` geben bereits `{ ...DEFAULT_OPERATOR_PREFERENCES }` zurück → enthalten `hidden_modules: []`.)

- [ ] **Step 4: Test + tsc**

Run: `npx vitest run src/lib/__tests__/operator-preferences.test.ts && npx tsc --noEmit`
Expected: PASS, tsc grün.

- [ ] **Step 5: Commit**

```bash
git add src/lib/db/operator-preferences.ts src/lib/__tests__/operator-preferences.test.ts
git commit -m "feat(menu): hidden_modules in operator-preferences"
```

---

## Task 4: `setHiddenModulesAction`

**Files:**
- Modify: `src/app/app/operator-prefs-actions.ts`

- [ ] **Step 1: Action ergänzen** (am Dateiende; Muster wie `setTabBarAction`)

```ts
/** Pro-Operator ausgeblendete Menüpunkte setzen. */
export async function setHiddenModulesAction(keys: string[]): Promise<{ ok: boolean; error?: string }> {
  const session = await requireAdminSession();
  if (!session?.user?.id) return { ok: false, error: "Нет прав" };
  try {
    await setOperatorPreferences(session.user.id, { hidden_modules: keys });
    revalidatePath("/app", "layout");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Ошибка сохранения" };
  }
}
```

(`requireAdminSession`, `setOperatorPreferences`, `revalidatePath` sind in der Datei bereits importiert.)

- [ ] **Step 2: tsc**

Run: `npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add src/app/app/operator-prefs-actions.ts
git commit -m "feat(menu): setHiddenModulesAction (pro-User Sichtbarkeit)"
```

---

## Task 5: Global-Editor `/einstellungen/menu`

**Files:**
- Create: `src/app/(admin)/admin/einstellungen/menu/actions.ts`
- Create: `src/app/(admin)/admin/einstellungen/menu/client.tsx`
- Create: `src/app/(admin)/admin/einstellungen/menu/page.tsx`
- Create: `src/app/app/(modules)/einstellungen/menu/page.tsx` (Re-Export)

- [ ] **Step 1: Action**

`src/app/(admin)/admin/einstellungen/menu/actions.ts`:
```ts
"use server";

import { revalidatePath } from "next/cache";
import { requireAdminSession } from "@/lib/auth/config";
import { setOperatorMenuConfig } from "@/lib/db/operator-menu";
import type { OperatorMenuConfig } from "@/lib/menu-config";

export type MenuConfigResult = { ok: boolean; error?: string };

export async function setMenuConfigAction(cfg: OperatorMenuConfig): Promise<MenuConfigResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Нет прав" };
  try {
    await setOperatorMenuConfig(cfg);
    revalidatePath("/app", "layout");
    revalidatePath("/admin", "layout");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Ошибка сохранения" };
  }
}
```

- [ ] **Step 2: Client-Editor** (Pfeile + Gruppen-Dropdown + Inline-Rename)

`src/app/(admin)/admin/einstellungen/menu/client.tsx`:
```tsx
"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { ChevronUp, ChevronDown, CheckCircle2, AlertCircle, RotateCcw } from "lucide-react";
import { setMenuConfigAction } from "./actions";
import { defaultMenuConfig, type OperatorMenuConfig } from "@/lib/menu-config";

interface ModuleMeta { key: string; defaultLabel: string }

export function MenuEditor({
  initialConfig, modulesMeta, groupKeys,
}: {
  initialConfig: OperatorMenuConfig;
  modulesMeta:   ModuleMeta[];           // key → Default-Label (für Platzhalter)
  groupKeys:     string[];               // MENU_GROUP_ORDER
}) {
  const [cfg, setCfg] = useState<OperatorMenuConfig>(initialConfig);
  const [isPending, startT] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const labelOf = (key: string) => modulesMeta.find(m => m.key === key)?.defaultLabel ?? key;

  function moveGroup(i: number, dir: -1 | 1) {
    setCfg(c => {
      const g = [...c.groups]; const j = i + dir;
      if (j < 0 || j >= g.length) return c;
      [g[i], g[j]] = [g[j], g[i]];
      return { ...c, groups: g };
    });
  }
  function renameGroup(i: number, label: string) {
    setCfg(c => { const g = [...c.groups]; g[i] = { ...g[i], label }; return { ...c, groups: g }; });
  }
  function moveModule(gi: number, mi: number, dir: -1 | 1) {
    setCfg(c => {
      const g = c.groups.map(x => ({ ...x, modules: [...x.modules] }));
      const arr = g[gi].modules; const j = mi + dir;
      if (j < 0 || j >= arr.length) return c;
      [arr[mi], arr[j]] = [arr[j], arr[mi]];
      return { ...c, groups: g };
    });
  }
  function moveModuleToGroup(fromGi: number, key: string, toGroupKey: string) {
    setCfg(c => {
      const g = c.groups.map(x => ({ ...x, modules: x.modules.filter(k => k !== key) }));
      const target = g.find(x => x.key === toGroupKey);
      if (target) target.modules.push(key);
      return { ...c, groups: g };
    });
  }
  function renameModule(key: string, label: string) {
    setCfg(c => {
      const moduleLabels = { ...c.moduleLabels };
      if (label.trim()) moduleLabels[key] = label; else delete moduleLabels[key];
      return { ...c, moduleLabels };
    });
  }

  function save() {
    startT(async () => {
      const r = await setMenuConfigAction(cfg);
      setMsg(r.ok ? { ok: true, text: "Сохранено." } : { ok: false, text: r.error ?? "Ошибка" });
    });
  }
  function reset() { setCfg(defaultMenuConfig()); setMsg(null); }

  return (
    <div className="space-y-5">
      {msg && (
        <div className={msg.ok ? "settings-success" : "settings-danger"} style={{ color: msg.ok ? "#52663F" : "#A53E26" }}>
          <span className="flex items-center gap-2 p-4 text-sm font-sans">
            {msg.ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />} {msg.text}
          </span>
        </div>
      )}

      {cfg.groups.map((g, gi) => (
        <section key={g.key} className="settings-panel p-4 space-y-3">
          <div className="flex items-center gap-2">
            <div className="flex flex-col">
              <button type="button" onClick={() => moveGroup(gi, -1)} disabled={gi === 0} className="row-action disabled:opacity-30" aria-label="Группа вверх"><ChevronUp className="w-4 h-4" /></button>
              <button type="button" onClick={() => moveGroup(gi, 1)} disabled={gi === cfg.groups.length - 1} className="row-action disabled:opacity-30" aria-label="Группа вниз"><ChevronDown className="w-4 h-4" /></button>
            </div>
            <input value={g.label} onChange={e => renameGroup(gi, e.target.value)} placeholder={g.key}
              className="field-input flex-1 font-medium" />
          </div>

          <ul className="space-y-1.5 pl-2">
            {g.modules.map((key, mi) => (
              <li key={key} className="flex items-center gap-2">
                <div className="flex flex-col">
                  <button type="button" onClick={() => moveModule(gi, mi, -1)} disabled={mi === 0} className="row-action disabled:opacity-30" aria-label="Вверх"><ChevronUp className="w-3.5 h-3.5" /></button>
                  <button type="button" onClick={() => moveModule(gi, mi, 1)} disabled={mi === g.modules.length - 1} className="row-action disabled:opacity-30" aria-label="Вниз"><ChevronDown className="w-3.5 h-3.5" /></button>
                </div>
                <input value={cfg.moduleLabels[key] ?? ""} onChange={e => renameModule(key, e.target.value)}
                  placeholder={labelOf(key)} className="field-input flex-1" />
                <select value={g.key} onChange={e => moveModuleToGroup(gi, key, e.target.value)}
                  className="field-input" style={{ maxWidth: 160 }}>
                  {groupKeys.map(gk => <option key={gk} value={gk}>{cfg.groups.find(x => x.key === gk)?.label || gk}</option>)}
                </select>
                <span className="text-[10px] font-mono opacity-50" style={{ color: "var(--color-ink-mute)" }}>{key}</span>
              </li>
            ))}
            {g.modules.length === 0 && (
              <li className="text-xs" style={{ color: "var(--color-ink-mute)" }}>— пусто —</li>
            )}
          </ul>
        </section>
      ))}

      <div className="flex justify-between items-center pt-2">
        <button type="button" onClick={reset} className="flex items-center gap-1.5 text-xs uppercase tracking-widest"
          style={{ color: "var(--color-ink-mute)" }}><RotateCcw className="w-3.5 h-3.5" /> Сбросить</button>
        <Button variant="step" type="button" onClick={save} loading={isPending}>Сохранить</Button>
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Server-Seite**

`src/app/(admin)/admin/einstellungen/menu/page.tsx`:
```tsx
import { getModuleBase } from "@/lib/module-base-server";
import { ListTree } from "lucide-react";
import { BackLink } from "@/components/ui/back-link";
import { getOperatorMenuConfig } from "@/lib/db/operator-menu";
import { defaultMenuConfig } from "@/lib/menu-config";
import { APP_MODULES, MENU_GROUP_ORDER } from "@/lib/app-modules";
import { MenuEditor } from "./client";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Меню" };
export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function MenuConfigPage() {
  const base = await getModuleBase();
  const config = (await getOperatorMenuConfig()) ?? defaultMenuConfig();
  const modulesMeta = APP_MODULES.map(m => ({ key: m.key, defaultLabel: m.label }));

  return (
    <div className="space-y-5 max-w-3xl">
      <BackLink href={`${base}/einstellungen`}>Настройки</BackLink>
      <header>
        <p className="text-[11px] uppercase font-medium mb-1" style={{ letterSpacing: "0.28em", color: "var(--color-coral)" }}>✦ Система</p>
        <h1 className="flex items-center gap-2" style={{ fontFamily: "var(--font-display)", fontSize: 26, color: "var(--color-ink)" }}>
          <ListTree className="w-5 h-5" style={{ color: "var(--color-coral)" }} /> Меню
        </h1>
        <p className="text-[12px] font-sans mt-0.5" style={{ color: "var(--color-ink-soft)" }}>
          Порядок, названия и группы разделов операторской панели
        </p>
      </header>
      <MenuEditor initialConfig={config} modulesMeta={modulesMeta} groupKeys={[...MENU_GROUP_ORDER]} />
    </div>
  );
}
```

- [ ] **Step 4: Re-Export**

`src/app/app/(modules)/einstellungen/menu/page.tsx`:
```tsx
export { default } from "@/app/(admin)/admin/einstellungen/menu/page";
```

- [ ] **Step 5: tsc + build**

Run: `npx tsc --noEmit && npx next build`
Expected: tsc grün; build „Compiled successfully" mit `/admin/einstellungen/menu` + `/app/einstellungen/menu`.

- [ ] **Step 6: Commit**

```bash
git add "src/app/(admin)/admin/einstellungen/menu" "src/app/app/(modules)/einstellungen/menu"
git commit -m "feat(menu): Global-Editor /einstellungen/menu (Reihenfolge/Namen/Gruppen)"
```

---

## Task 6: Einstellungs-Index-Eintrag „Меню"

**Files:**
- Modify: `src/app/(admin)/admin/einstellungen/page.tsx`

- [ ] **Step 1: Icon importieren** — `ListTree` zum lucide-Import ergänzen (zur bestehenden Liste, die bereits `LayoutGrid` enthält).

- [ ] **Step 2: SettingsRow in „Система" ergänzen** — nach der „Разделы"-Zeile:
```tsx
          <SettingsRow href={`${base}/einstellungen/menu`} icon={ListTree} title="Меню" desc="Порядок, названия, группы" />
```

- [ ] **Step 3: tsc**

Run: `npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add "src/app/(admin)/admin/einstellungen/page.tsx"
git commit -m "feat(menu): 'Menu' in den Einstellungs-Index"
```

---

## Task 7: Menü-Rendering + Hide-Edit-Modus

**Files:**
- Modify: `src/app/app/(today)/menu/page.tsx`
- Modify: `src/app/app/(today)/menu/menu-client.tsx`

- [ ] **Step 1: `menu/page.tsx` — Config + Auflösung laden**

Ersetze den Loader-Block + Render so, dass aufgelöste Gruppen + `hidden_modules` an den Client gehen:
```tsx
import { auth } from "@/lib/auth/config";
import { adminBadgeCounts } from "@/lib/db/dashboard-v2";
import { getOperatorPreferences } from "@/lib/db/operator-preferences";
import { aktiveModulKeys } from "@/lib/db/operator-modules";
import { getOperatorMenuConfig } from "@/lib/db/operator-menu";
import { resolveOperatorMenu } from "@/lib/menu-config";
import { MenuClient } from "./menu-client";

export const dynamic = "force-dynamic";

export default async function AppMenuPage() {
  const session = await auth();
  const [badges, prefs, activeKeys, menuConfig] = await Promise.all([
    adminBadgeCounts().catch(() => null),
    session?.user?.id ? getOperatorPreferences(session.user.id) : Promise.resolve(null),
    aktiveModulKeys(),
    getOperatorMenuConfig().catch(() => null),
  ]);
  const hidden = prefs?.hidden_modules ?? [];
  const groups = resolveOperatorMenu(activeKeys, menuConfig, hidden);

  return (
    <MenuClient
      badges={badges}
      initialView={prefs?.view_style ?? "tiles"}
      initialTabs={prefs?.module_tabs ?? ["bestellungen", "kunden", "leads"]}
      activeKeys={activeKeys}
      groups={groups}
      hidden={hidden}
    />
  );
}
```

- [ ] **Step 2: `menu-client.tsx` — aus ResolvedGroup rendern + Hide-Edit**

Vollständiger Ersatz der Datei:
```tsx
"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LayoutGrid, List, ChevronRight, SlidersHorizontal, Eye, EyeOff } from "lucide-react";
import { MODULE_BY_KEY } from "@/lib/app-modules";
import { PROTECTED_MODULE_KEYS } from "@/lib/db/operator-modules";
import type { ResolvedGroup } from "@/lib/menu-config";
import type { AdminBadgeCounts } from "@/lib/db/dashboard-v2";
import { setMenuViewAction, setHiddenModulesAction } from "@/app/app/operator-prefs-actions";
import { useToast } from "@/components/ui/toast-provider";
import { TabBarEditor } from "@/components/app/tabbar-editor";

type View = "tiles" | "list";

export function MenuClient({
  badges, initialView, initialTabs, activeKeys, groups, hidden,
}: {
  badges:      AdminBadgeCounts | null;
  initialView: View;
  initialTabs: string[];
  activeKeys:  string[];
  groups:      ResolvedGroup[];
  hidden:      string[];
}) {
  const router = useRouter();
  const toast  = useToast();
  const [view, setView] = useState<View>(initialView);
  const [, startView]   = useTransition();
  const [editorOpen, setEditorOpen] = useState(false);
  const [hideMode, setHideMode] = useState(false);
  const [hiddenSet, setHiddenSet] = useState<Set<string>>(new Set(hidden));
  const [, startHide] = useTransition();

  const badgeOf = (key: string) => {
    const bk = MODULE_BY_KEY[key]?.badgeKey;
    return bk && badges ? badges[bk] : undefined;
  };

  const switchView = (v: View) => {
    if (v === view) return;
    setView(v);
    startView(async () => { const r = await setMenuViewAction(v); if (!r.ok) { setView(view); toast.error(r.error ?? "Ошибка"); } });
  };

  const toggleHidden = (key: string) => {
    if (PROTECTED_MODULE_KEYS.has(key)) return;
    const next = new Set(hiddenSet);
    next.has(key) ? next.delete(key) : next.add(key);
    setHiddenSet(next);
    startHide(async () => {
      const r = await setHiddenModulesAction([...next]);
      if (!r.ok) toast.error(r.error ?? "Ошибка"); else router.refresh();
    });
  };

  // Im Hide-Modus werden auch ausgeblendete (für DIESE Sitzung sichtbare) Module gezeigt,
  // damit man sie wieder einblenden kann. groups enthält nur sichtbare → im Hide-Modus
  // ergänzen wir die ausgeblendeten zurück ist nicht nötig: groups kommt server-gefiltert.
  // Daher: im Hide-Modus zeigen wir ALLE aktiven (über activeKeys), sonst die groups.

  return (
    <div className="px-4 py-4 space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div className="inline-flex p-0.5" style={{ background: "var(--color-bone)", borderRadius: "var(--radius-app)" }}>
          {([["tiles", LayoutGrid], ["list", List]] as const).map(([v, Icon]) => (
            <button key={v} type="button" onClick={() => switchView(v)} aria-pressed={view === v}
              className="flex items-center justify-center w-9 h-8 transition-colors"
              style={{ borderRadius: "var(--radius-app)", background: view === v ? "var(--color-app-surface)" : "transparent",
                       color: view === v ? "var(--color-coral)" : "var(--color-ink-mute)",
                       boxShadow: view === v ? "0 1px 2px rgba(0,0,0,0.08)" : "none" }}>
              <Icon className="w-4 h-4" />
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setHideMode(h => !h)}
            className="flex items-center gap-1.5 px-3 py-2 text-[11px] uppercase font-medium transition-colors"
            style={{ letterSpacing: "0.12em", border: "1px solid var(--color-line)",
                     color: hideMode ? "var(--color-coral)" : "var(--color-ink-soft)", borderRadius: "var(--radius-app)" }}>
            {hideMode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />} Разделы
          </button>
          <button type="button" onClick={() => setEditorOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 text-[11px] uppercase font-medium transition-colors hover:bg-[var(--color-paper-warm)]"
            style={{ letterSpacing: "0.12em", border: "1px solid var(--color-line)", color: "var(--color-ink-soft)", borderRadius: "var(--radius-app)" }}>
            <SlidersHorizontal className="w-3.5 h-3.5" /> Панель
          </button>
        </div>
      </div>

      {hideMode ? (
        // Hide-Modus: alle AKTIVEN Module mit Auge-Toggle (server-`groups` zeigt nur sichtbare;
        // hier nutzen wir activeKeys, damit ausgeblendete wieder einblendbar sind).
        <ul className="space-y-2">
          {activeKeys.map(key => {
            const m = MODULE_BY_KEY[key]; if (!m) return null;
            const isHidden = hiddenSet.has(key);
            const protectedK = PROTECTED_MODULE_KEYS.has(key);
            return (
              <li key={key} className="flex items-center gap-3 px-4 py-3"
                  style={{ background: "var(--color-app-surface)", border: "1px solid var(--color-line)", borderRadius: "var(--radius-app)", opacity: isHidden ? 0.5 : 1 }}>
                <m.icon className="w-5 h-5 shrink-0" strokeWidth={1.6} style={{ color: "var(--color-ink-soft)" }} />
                <span className="flex-1 min-w-0 truncate text-sm" style={{ color: "var(--color-ink)" }}>{m.label}</span>
                <button type="button" onClick={() => toggleHidden(key)} disabled={protectedK}
                  className="row-action disabled:opacity-30" aria-label={isHidden ? "Показать" : "Скрыть"}>
                  {isHidden ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        groups.map(group => (
          <section key={group.key}>
            <h2 className="text-[11px] uppercase font-medium mb-3 px-1" style={{ letterSpacing: "0.18em", color: "var(--color-ink-mute)" }}>
              {group.label}
            </h2>
            {view === "tiles" ? (
              <ul className="grid grid-cols-3 gap-3">
                {group.module.map(({ key, label }) => {
                  const m = MODULE_BY_KEY[key]; if (!m) return null;
                  const b = badgeOf(key);
                  return (
                    <li key={key}>
                      <Link href={m.href} className="flex flex-col items-center gap-2" style={{ touchAction: "manipulation" }}>
                        <div className="app-tile relative w-full aspect-square flex items-center justify-center">
                          <m.icon className="w-6 h-6" strokeWidth={1.6} style={{ color: "var(--color-ink-soft)" }} />
                          {b != null && b > 0 && <span className="app-badge absolute top-1.5 right-1.5">{b > 99 ? "99+" : b}</span>}
                        </div>
                        <span className="text-[11px] text-center leading-tight" style={{ color: "var(--color-ink)" }}>{label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <ul className="space-y-2">
                {group.module.map(({ key, label }) => {
                  const m = MODULE_BY_KEY[key]; if (!m) return null;
                  const b = badgeOf(key);
                  return (
                    <li key={key}>
                      <Link href={m.href} className="flex items-center gap-3 px-4 py-3"
                        style={{ background: "var(--color-app-surface)", border: "1px solid var(--color-line)", borderRadius: "var(--radius-app)", touchAction: "manipulation" }}>
                        <m.icon className="w-5 h-5 shrink-0" strokeWidth={1.6} style={{ color: "var(--color-ink-soft)" }} />
                        <span className="flex-1 min-w-0 truncate text-sm" style={{ color: "var(--color-ink)" }}>{label}</span>
                        {b != null && b > 0 && (
                          <span className="min-w-[18px] h-[18px] px-1 text-[10px] font-medium flex items-center justify-center"
                                style={{ background: "var(--color-coral)", color: "#fff", borderRadius: 999 }}>{b > 99 ? "99+" : b}</span>
                        )}
                        <ChevronRight className="w-4 h-4 shrink-0" style={{ color: "var(--color-ink-mute)" }} />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        ))
      )}

      {editorOpen && (
        <TabBarEditor initialTabs={initialTabs} activeKeys={activeKeys}
          onClose={() => setEditorOpen(false)} onSaved={() => { setEditorOpen(false); router.refresh(); }} />
      )}
    </div>
  );
}
```

- [ ] **Step 3: tsc + build**

Run: `npx tsc --noEmit && npx next build`
Expected: tsc grün; build grün.

- [ ] **Step 4: Commit**

```bash
git add "src/app/app/(today)/menu/page.tsx" "src/app/app/(today)/menu/menu-client.tsx"
git commit -m "feat(menu): /app/menu rendert aus Config + Hide-Edit-Modus"
```

---

## Task 8: Tab-Bar-Labels via Config

**Files:**
- Modify: `src/app/app/(today)/layout.tsx`, `src/app/app/(modules)/layout.tsx`, `src/app/app/app-shell.tsx`

- [ ] **Step 1: Beide Layouts — Config laden + `menuLabels` an AppShell**

In BEIDEN Layouts (`(today)/layout.tsx` und `(modules)/layout.tsx`): Import + Promise.all erweitern + Prop berechnen. Beispiel `(modules)/layout.tsx` (für `(today)` identisch, nur ohne `fluid`):
```tsx
import { auth } from "@/lib/auth/config";
import { AppShell } from "../app-shell";
import { getOperatorPreferences } from "@/lib/db/operator-preferences";
import { aktiveModulKeys } from "@/lib/db/operator-modules";
import { getOperatorMenuConfig } from "@/lib/db/operator-menu";
import { resolveLabel } from "@/lib/menu-config";
import { sanitizeModuleTabs } from "@/lib/app-modules";
import { adminBadgeCounts } from "@/lib/db/dashboard-v2";

export default async function ModulesLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  const [prefs, badges, activeKeys, menuConfig] = await Promise.all([
    session?.user?.id ? getOperatorPreferences(session.user.id) : Promise.resolve(null),
    adminBadgeCounts().catch(() => null),
    aktiveModulKeys(),
    getOperatorMenuConfig().catch(() => null),
  ]);
  const middleTabs = sanitizeModuleTabs(prefs?.module_tabs ?? null, activeKeys);
  const tabLabels = Object.fromEntries(middleTabs.map(k => [k, resolveLabel(k, menuConfig)]));
  return (
    <AppShell userName={session?.user?.name} middleTabs={middleTabs} badges={badges} tabLabels={tabLabels} fluid>
      {children}
    </AppShell>
  );
}
```
(`(today)/layout.tsx`: dieselben Zeilen, aber `<AppShell ... tabLabels={tabLabels}>` OHNE `fluid`.)

- [ ] **Step 2: `app-shell.tsx` — `tabLabels`-Prop nutzen**

(a) Prop-Typ ergänzen (im `AppShell({...})`-Destrukturieren + Typ):
```tsx
export function AppShell({
  children, userName, fluid = false, middleTabs, badges, tabLabels,
}: {
  children:    React.ReactNode;
  userName?:   string | null;
  fluid?:      boolean;
  middleTabs?: string[];
  badges?:     AdminBadgeCounts | null;
  tabLabels?:  Record<string, string>;
}) {
```
(b) Beim Bauen der `mid`-Tabs das Label überschreiben — die Zeile, die `mid.map((m): Tab => ({...}))` macht, so ändern, dass `label` aus `tabLabels` kommt:
```tsx
    ...mid.map((m): Tab => ({
      href: m.href, label: tabLabels?.[m.key] ?? m.label, icon: m.icon, active: isOn(m.href),
      badge: m.badgeKey && badges ? badges[m.badgeKey] : undefined,
    })),
```

- [ ] **Step 3: tsc + build**

Run: `npx tsc --noEmit && npx next build`
Expected: tsc grün; build grün.

- [ ] **Step 4: Commit**

```bash
git add "src/app/app/(today)/layout.tsx" "src/app/app/(modules)/layout.tsx" "src/app/app/app-shell.tsx"
git commit -m "feat(menu): Tab-Bar zeigt umbenannte Labels (resolveLabel)"
```

---

## Task 9: Vollverifikation + Stand + Push

**Files:**
- Modify: `PROJECT_STATE.md`

- [ ] **Step 1: Volllauf grün**

Run: `npx tsc --noEmit`
Expected: PASS.
Run: `npx vitest run`
Expected: PASS (inkl. menu-config + operator-preferences-Tests).
Run: `npx next build`
Expected: „Compiled successfully" (inkl. `/admin|app/einstellungen/menu`).

- [ ] **Step 2: Live-Verifikation (nach Deploy, sauberer Browser)**

1. `/app/einstellungen/menu`: Gruppe umbenennen, Modul per Pfeil sortieren, Modul per Dropdown in andere Gruppe, Modul umbenennen, „Сохранить" → `/app/menu` zeigt neue Struktur/Namen; umbenanntes Label auch in der Tab-Bar (wenn es ein Tab-Slot ist).
2. „Сбросить" → Default.
3. `/app/menu` → „Разделы"-Edit-Modus: Modul ausblenden → verschwindet aus dem Menü; Настройки/Товары/Заказы nicht ausblendbar (Auge disabled); wieder einblenden funktioniert.
4. Global via Разделы deaktiviertes Modul bleibt überall weg.

- [ ] **Step 3: PROJECT_STATE.md aktualisieren** — Changelog-Eintrag oben (UTC), „Offen" entsprechend.

- [ ] **Step 4: Commit + Push**

```bash
git add PROJECT_STATE.md
git commit -m "docs(state): Operator-Menue konfigurierbar — Changelog + Stand"
git push
```

---

## Self-Review (durchgeführt)

**Spec-Coverage:** Auflösung+Default+Robustheit (T1) · globaler Store (T2) · hidden_modules (T3) · Hide-Action (T4) · Global-Editor Reihenfolge/Namen/Gruppen (T5) · Index (T6) · Menü-Render + Hide-Modus (T7) · Tab-Bar-Labels (T8) · Verifikation (T9). Alle Spec-Punkte abgedeckt.

**Placeholder-Scan:** Keine TBD/TODO; vollständiger, sauberer Code je Step (T5-Hook-Zeilen bereinigt).

**Typ-Konsistenz:** `OperatorMenuConfig`/`MenuGroupConfig`/`ResolvedGroup` aus `menu-config.ts` (T1) → genutzt in `operator-menu.ts` (T2), Editor (T5), `menu/page.tsx`/`menu-client.tsx` (T7), Layouts (T8). `resolveOperatorMenu(activeKeys, config, hidden)`/`resolveLabel(key, config)`-Signaturen identisch in T1/T7/T8. `hidden_modules` in `OperatorPreferences` (T3) → `setHiddenModulesAction` (T4) → menu-client (T7). `tabLabels`-Prop (T8) konsistent Layout↔app-shell. `PROTECTED_MODULE_KEYS` (operator-modules.ts) in T7 fürs Nicht-Ausblenden.

**Out of scope (YAGNI):** keine Gruppen-CRUD, keine /admin-Sidebar, pro-User nur Sichtbarkeit, keine Cross-Drag (Pfeile/Dropdown bewusst).
