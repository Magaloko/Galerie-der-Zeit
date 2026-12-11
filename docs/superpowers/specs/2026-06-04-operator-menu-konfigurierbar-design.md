# Spec — Operator-Menü konfigurierbar (Reihenfolge / Namen / Gruppen / pro-User-Sichtbarkeit)

**Datum:** 2026-06-04
**Status:** Design freigegeben (Brainstorming), Spec-Review ausstehend
**Projekt:** Galerie du Temps (`galeriedutemps`)

---

## 1. Problem / Ziel

Das `/app`-Operator-Menü (`/app/menu`) rendert die Module fest aus `APP_MODULES` +
`MENU_GROUP_ORDER` (`src/lib/app-modules.ts`): Reihenfolge, Namen und Gruppen sind
hartkodiert. Bereits konfigurierbar: Module **global an/aus** („Разделы", `feature`-
unabhängiges `operator_module_flags`) und die **3 Tab-Bar-Slots + Kacheln/Liste** pro
Account (`operator_preferences`).

**Ziel:** Das Menü wird anpassbar — **Reihenfolge** der Module/Gruppen, **Umbenennen**
von Modulen/Gruppen, **Modul-zu-Gruppe-Zuordnung**, plus **pro-Operator Ein-/Ausblenden**
einzelner Menüpunkte.

---

## 2. Designentscheidungen (aus Brainstorming)

| # | Entscheidung | Wahl |
|---|---|---|
| 1 | Fähigkeiten | Reihenfolge ändern · Umbenennen · Modul↔Gruppe zuordnen · pro-User aus-/einblenden |
| 2 | Geltung | **Geschichtet:** global (Struktur: Reihenfolge/Namen/Gruppen) **+ pro-User (nur Sichtbarkeit)** |
| 3 | Gruppen | Module zwischen den **bestehenden 7 Gruppen** verschieben + Gruppen-Reihenfolge + Gruppen umbenennen. **Kein** Anlegen/Löschen eigener Gruppen |
| 4 | Flächen | **Nur `/app`-Menü** (`/app/menu`). Klassische `/admin`-Sidebar bleibt unangetastet |
| 5 | pro-User-Hide | reine Menü-Sichtbarkeit (Modul bleibt per URL/Tab-Bar erreichbar, **kein 404** — anders als Разделы) |

---

## 3. Verifizierte Voraussetzungen (Ist-Stand)

- `src/lib/app-modules.ts`: `APP_MODULES` (22, Felder `key/href/label/icon/group/badgeKey?`), `MENU_GROUP_ORDER` (7 Gruppen), `MODULE_BY_KEY`, `sanitizeModuleTabs(keys, allowed?)`.
- `src/lib/db/operator-modules.ts`: `aktiveModulKeys()` (Разделы — global aktive Module).
- `src/lib/db/operator-preferences.ts`: `OperatorPreferences { view_style, module_tabs }`, `getOperatorPreferences`/`setOperatorPreferences` (JSONB `sebo.benutzer.operator_preferences`, robust mit Defaults).
- Globaler Config-Store: `sebo.affiliate_einstellungen (schluessel PK, wert, beschreibung, aktualisiert_am)` mit UPSERT; Vorbild `getSpotlightConfig`/`setSpotlightConfig` (`src/lib/db/heros.ts`) — JSON in `wert`, Default bei Abwesenheit.
- Menü-Render: `src/app/app/(today)/menu/menu-client.tsx` (rendert Gruppen aus `APP_MODULES`, hat bereits `activeKeys`-Filter + `view`-Toggle + `TabBarEditor`). Daten geladen in `src/app/app/(today)/menu/page.tsx`.
- Tab-Bar: `src/app/app/app-shell.tsx` (mid-Tabs aus `MODULE_BY_KEY`), `src/components/app/tabbar-editor.tsx`.

---

## 4. Architektur

### 4.1 Datenmodell — zwei Schichten

**(a) Global** — JSON in `sebo.affiliate_einstellungen`, Key `operator_menu_config`:

```ts
interface MenuGroupConfig { key: string; label: string; modules: string[] }  // key = stabiler Gruppen-Key; label = (ggf. umbenannt); modules = geordnete Modul-Keys
interface OperatorMenuConfig {
  groups:       MenuGroupConfig[];          // Gruppen-Reihenfolge = Array-Order
  moduleLabels: Record<string, string>;     // optionale Modul-Umbenennungen (key → Name)
}
```

- Gruppen-Keys = slugifizierte Defaults der 7 Gruppen (stabil; werden NICHT angelegt/gelöscht). Default-`label` = Original-Gruppenname; überschreibbar.
- `getOperatorMenuConfig(): Promise<OperatorMenuConfig | null>` + `setOperatorMenuConfig(cfg)` (UPSERT) in `src/lib/db/operator-menu.ts` (Vorbild `getSpotlightConfig`). `null`/Parse-Fehler → Aufrufer nutzt Default-Ableitung (siehe 4.2).

**(b) Pro Operator** — `operator_preferences` um ein Feld erweitern:

```ts
interface OperatorPreferences { view_style; module_tabs; hidden_modules: string[] }  // NEU: hidden_modules
```

- `getOperatorPreferences` defaultet `hidden_modules` auf `[]`; `setOperatorPreferences` akzeptiert es (sanitisiert auf bekannte Modul-Keys via `MODULE_BY_KEY`). Kein Schema-Migration nötig (JSONB-Spalte existiert; alte Zeilen ohne Feld → `[]`).

### 4.2 Auflösungs-Schicht — `src/lib/menu-config.ts` (pur, testbar)

```ts
interface ResolvedGroup { key: string; label: string; module: { key: string; label: string }[] }

/** Default-Config aus APP_MODULES + MENU_GROUP_ORDER (wenn keine globale Config gesetzt). */
export function defaultMenuConfig(): OperatorMenuConfig;

/** Modul-Label: globale Umbenennung > APP_MODULES.label. */
export function resolveLabel(key: string, config: OperatorMenuConfig | null): string;

/**
 * Fertige, sortierte Gruppen fürs Menü:
 *  - nur Module aus `activeKeys` (Разделы),
 *  - ohne `hiddenKeys` (pro-User),
 *  - Reihenfolge/Gruppen/Labels aus `config` (sonst Default),
 *  - ROBUST: unbekannte Keys (nicht in APP_MODULES) raus; aktive Module, die in der
 *    Config fehlen (z.B. neu hinzugefügt nach Code-Update), werden an ihre
 *    Default-Gruppe angehängt → nie ein „verschwundenes" Modul.
 */
export function resolveOperatorMenu(
  activeKeys: string[],
  config: OperatorMenuConfig | null,
  hiddenKeys?: string[],
): ResolvedGroup[];
```

Reine Funktionen über `APP_MODULES`/`MODULE_BY_KEY` — keine DB, voll unit-testbar.

### 4.3 Rendering

- `menu/page.tsx` lädt zusätzlich `getOperatorMenuConfig()`; ruft `resolveOperatorMenu(activeKeys, config, prefs.hidden_modules)` und reicht die **`ResolvedGroup[]`** + `hidden_modules` an `MenuClient`.
- `menu-client.tsx`: rendert aus `ResolvedGroup[]` statt `APP_MODULES.filter(...)`; Icon weiterhin aus `MODULE_BY_KEY[key].icon`, Label aus der ResolvedGroup. Badges unverändert (`badgeKey` via `MODULE_BY_KEY`).
- Tab-Bar (`app-shell.tsx`): Label je Tab über `resolveLabel(key, config)` statt `MODULE_BY_KEY[key].label` → umbenannte Namen erscheinen konsistent. (Config wird in den `(today)`/`(modules)`-Layouts mitgeladen und durchgereicht.) Slot-Auswahl/Reihenfolge der Tab-Bar bleibt der bestehende Editor (`module_tabs`).

### 4.4 UI — Global-Editor `/einstellungen/menu`

- Quelle `src/app/(admin)/admin/einstellungen/menu/page.tsx` (+ client) + `/app`-Re-Export; Eintrag im Einstellungs-Index unter „Система" (neben „Разделы"/„Системное состояние").
- Client-Editor (dnd-kit, schon im Projekt — vgl. `tabbar-editor.tsx`/Kategorie-Verwaltung):
  - Gruppen als sortierbare Sektionen (Drag = Gruppen-Reihenfolge), Gruppen-`label` inline editierbar.
  - Module je Gruppe als sortierbare Liste; Drag **innerhalb** (Reihenfolge) und **zwischen** Gruppen (Zuordnung).
  - Modul-`label` inline editierbar (leeres Feld = Default-Name).
  - „Сбросить" (Reset → Default) + „Сохранить" → `setOperatorMenuConfigAction` (requireAdminSession, `revalidatePath("/app","layout")`+`/admin`).
- Helle App-Tokens (`tone="app"`/`settings-*`), RU-Labels.

### 4.5 UI — pro-User Ein-/Ausblenden

- Im `/app/menu` ein **Edit-Modus** (Button „Скрыть/показать" neben „Панель"): jede Modul-Kachel bekommt ein Auge-Toggle; ausgeblendete werden ausgegraut/entfernt. Speichert `hidden_modules` via neuer Action `setHiddenModulesAction` (erweitert `operator-prefs-actions.ts`). Optimistisch + `router.refresh()`.
- Geschützte Kern-Module (`einstellungen`/`produkte`/`bestellungen` aus `PROTECTED_MODULE_KEYS`) sind **nicht** ausblendbar (Auge disabled) — verhindert, dass man sich die Settings wegschaltet.

### 4.6 Einstellungs-Index

In `src/app/(admin)/admin/einstellungen/page.tsx`, „Система"-Sektion: neue `SettingsRow` „Меню" (`/einstellungen/menu`, Icon z.B. `ListTree`) — „Порядок, названия, группы разделов".

---

## 5. Edge Cases & Fehler

- **Keine globale Config** → `defaultMenuConfig()` (heutiges Verhalten 1:1).
- **Neues Modul nach Code-Update** (nicht in Config) → an Default-Gruppe angehängt (resolveOperatorMenu-Merge).
- **Modul global deaktiviert** (Разделы) → erscheint nicht (activeKeys-Filter), unabhängig von Config/Hide.
- **pro-User alle sichtbaren ausgeblendet** → leeres Menü möglich, aber „Сегодня"/„Меню"/Tab-Bar + Settings bleiben erreichbar (geschützte Kern-Module nicht ausblendbar; Edit-Modus erlaubt Wieder-Einblenden).
- **Config referenziert entferntes Modul** → beim Auflösen ignoriert.
- **DB-Fehler** beim Config-Laden → Default (fail-open, Menü funktioniert).
- **Gruppen-Key in Config unbekannt** → Gruppe mit ihren Modulen wird auf Default-Gruppen zurückgemappt (Module nach `APP_MODULES.group`), Gruppe verworfen.

---

## 6. Tests (Vitest)

`src/lib/__tests__/menu-config.test.ts` (rein, ohne DB):
1. `defaultMenuConfig()` enthält alle `APP_MODULES`-Keys, Gruppen in `MENU_GROUP_ORDER`.
2. `resolveOperatorMenu(activeKeys, null)` = Default-Reihenfolge, nur aktive Keys.
3. Custom-Config ändert Reihenfolge/Gruppe (Modul in anderer Gruppe erscheint dort).
4. `resolveLabel`: Umbenennung gewinnt; sonst `APP_MODULES.label`.
5. **Merge:** aktives Modul nicht in Config → an Default-Gruppe angehängt (nicht verloren).
6. `hiddenKeys` entfernt Module aus dem Ergebnis.
7. unbekannter Key in Config → ignoriert.

`src/lib/__tests__/operator-preferences.test.ts` (falls vorhanden erweitern, sonst neu): `hidden_modules` defaultet `[]`, wird auf bekannte Keys sanitisiert.

(Editor-/Seiten-UI ohne Unit-Test — Konvention; Abdeckung via tsc/build + Live.)

---

## 7. Verifikation

- `npx tsc --noEmit`, `npx vitest run`, `npx next build` grün.
- Live (nach Deploy):
  1. `/app/einstellungen/menu` → Gruppe umbenennen, Modul in andere Gruppe ziehen, Modul umbenennen, Reihenfolge ändern, speichern → `/app/menu` zeigt neue Struktur/Namen; umbenanntes Label auch in der Tab-Bar.
  2. „Сбросить" → zurück auf Default.
  3. `/app/menu` Edit-Modus: ein Modul ausblenden → verschwindet aus dem eigenen Menü; geschützte (Настройки/Товары/Заказы) nicht ausblendbar; auf einem anderen Operator-Konto unverändert (pro-User).
  4. Global deaktiviertes Modul (Разделы) bleibt weg, unabhängig von Config/Hide.

---

## 8. Bewusst NICHT im Scope (YAGNI)

- Eigene Gruppen anlegen/löschen (nur die 7 bestehenden umsortieren/umbenennen/zuordnen).
- Klassische `/admin`-Sidebar-Umstellung (bleibt hartkodiert).
- Pro-User Reihenfolge/Namen/Gruppen (pro-User nur Sichtbarkeit).
- Mehrsprachige Modul-Umbenennung (eine Bezeichnung; RU-Primär — i18n der Custom-Labels out of scope).
- Tab-Bar-Slot-Auswahl ändern (bleibt bestehender `TabBarEditor`).

---

## 9. Betroffene Dateien (Überblick)

**Neu:**
- `src/lib/db/operator-menu.ts` — `OperatorMenuConfig`-Typ, `getOperatorMenuConfig`/`setOperatorMenuConfig`.
- `src/lib/menu-config.ts` — `defaultMenuConfig`/`resolveLabel`/`resolveOperatorMenu` (+ `ResolvedGroup`).
- `src/lib/__tests__/menu-config.test.ts`.
- `src/app/(admin)/admin/einstellungen/menu/{page,client,actions}.tsx` + `/app`-Re-Export.

**Geändert:**
- `src/lib/db/operator-preferences.ts` — `hidden_modules` ergänzen.
- `src/app/app/operator-prefs-actions.ts` — `setHiddenModulesAction`.
- `src/app/app/(today)/menu/page.tsx` + `menu-client.tsx` — ResolvedGroup-Rendering + Hide-Edit-Modus.
- `src/app/app/(today)/layout.tsx` + `(modules)/layout.tsx` + `app-shell.tsx` — Config laden, Tab-Bar-Labels via `resolveLabel`.
- `src/app/(admin)/admin/einstellungen/page.tsx` — Index-Eintrag „Меню".
