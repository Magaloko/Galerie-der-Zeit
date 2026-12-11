# Spec — Operator-Module global aktivierbar/deaktivierbar

**Datum:** 2026-06-03
**Status:** Design freigegeben (Brainstorming), Spec-Review ausstehend
**Projekt:** Galerie du Temps (`galeriedutemps`)

---

## 1. Problem / Ziel

Die Operator-App (`/app`, gespiegelt unter `/admin`) hat **22 Module** (Заказы, Товары,
CRM, Партнёры …), zentral definiert in `src/lib/app-modules.ts` (`APP_MODULES`). Heute
sind diese Module **fest** — es gibt keinen Schalter, um ungenutzte Bereiche für die
Installation auszublenden. Eine Galerie ohne Affiliate-Programm sieht trotzdem
„Партнёры/Комиссии/Выплаты", ohne CRM-Nutzung trotzdem die vier CRM-Module usw.

**Ziel:** Der Inhaber/Admin kann in den Einstellungen jedes Modul **global** ein- und
ausschalten. Ein deaktiviertes Modul verschwindet aus Menü und Tab-Bar **und** seine
Route gibt 404.

### Abgrenzung zum bestehenden Feature-Flag-System

Es existiert bereits `src/lib/db/feature-flags.ts` + Seite `/einstellungen/module`
(„Модули"), die **7 funktionale Site-Features** steuert (B2B, KI-Assistent, Wunschliste,
Kontaktformular, Auto-Übersetzung, Kauf/Warenkorb, Auto-Broadcast). Diese wirken auf den
**öffentlichen Shop**.

Die neue Funktion ist ein **komplett getrenntes System** (eigene Tabelle, eigene Lib,
eigene Seite). Begründung: Site-Feature ≠ Operator-Menüpunkt; saubere Trennung der
Verantwortlichkeiten. Überlappungen (z. B. B2B existiert als Site-Flag *und* als
Operator-Modul) bleiben bewusst zwei unabhängige Schalter — das Site-Flag steuert die
Shop-Funktion, das Modul-Flag steuert den Operator-Menüpunkt.

---

## 2. Designentscheidungen (aus Brainstorming)

| # | Entscheidung | Wahl |
|---|---|---|
| 1 | Geltung | **Global** (Inhaber/Admin), nicht pro Operator |
| 2 | Wirkung bei „aus" | **Ausblenden (Menü + Tab-Bar) + Route-Sperre (404)** |
| 3 | Verhältnis zu Feature-Flags | **Komplett getrennt** (eigene Tabelle/Lib/Seite) |
| 4 | Kern-Schutz | **„einstellungen", „produkte", „bestellungen"** sind immer aktiv (operativer Kern); die anderen 19 frei abschaltbar |
| A | Speicherung | **A1: neue Tabelle `sebo.operator_module_flags`** (spiegelt `feature_flags`) |
| B | Route-Sperre | **B1: `requireModul("key")` pro Modul-Quellseite** (analog `requireFeature`) |

---

## 3. Architektur

### 3.1 Datenmodell

Migration `sql/068_operator_module_flags.sql`:

```sql
CREATE TABLE IF NOT EXISTS sebo.operator_module_flags (
  schluessel       text PRIMARY KEY,
  aktiviert        boolean NOT NULL DEFAULT true,
  aktualisiert_von text,
  aktualisiert_am  timestamptz NOT NULL DEFAULT now()
);
```

**Semantik:** opt-out. Fehlende Zeile = Modul aktiv (Default an). Es werden nur Zeilen
geschrieben, sobald ein Modul umgeschaltet wird. So bricht nichts, wenn die Migration vor
einem Code-Deploy/Code vor Migration läuft (analog `feature_flags`).

> Migration wird **manuell** gegen die Prod-DB angewendet (Projektkonvention, Memory
> `migrations-manual-prod-and-dev-db`).

### 3.2 Lib — `src/lib/db/operator-modules.ts`

Spiegelt das bewährte `feature-flags.ts`-Muster (5-Sekunden-In-Memory-Cache + Audit-Trail):

- `PROTECTED_MODULE_KEYS = new Set(["einstellungen", "produkte", "bestellungen"])` —
  Single Source des Kern-Schutzes (operativer Kern: Einstellungen, Produkte, Bestellungen).
- `getModulStatus(): Promise<Record<string, boolean>>` — alle `APP_MODULES`-Keys, default
  `true`, überschrieben durch DB-Zeilen. 5 s gecacht. Bei DB-Fehler **fail-open**
  (alle an) — ein DB-Hiccup darf den Operator nicht aussperren. Alle Keys aus
  `PROTECTED_MODULE_KEYS` werden im Ergebnis **immer** auf `true` erzwungen.
- `istModulAktiv(key): Promise<boolean>` — Einzelabfrage über `getModulStatus`.
- `setModul(key, aktiviert, adminEmail?)` — Upsert + Cache-Invalidierung + Audit-Log
  (`action: "operator_module_changed"`, append-only, best-effort; wie `setFeature`).
  **Lehnt Deaktivierung geschützter Keys ab** (no-op + Warnung), selbst wenn das UI es
  versucht.
- `setModuleBulk(updates, adminEmail?)` — Bulk-Save aus dem Formular (überspringt
  geschützte Keys).
- `requireModul(key)` — `if (!await istModulAktiv(key)) notFound();` (geschützte Keys
  geben nie 404). Aufruf am Anfang der Modul-Quellseite, analog `requireFeature`.
- `__clearOperatorModulesCache()` — für Tests.

### 3.3 UI — neue Einstellungs-Unterseite

- **Route:** `/admin/einstellungen/bereiche` (Quelle) + `/app/einstellungen/bereiche`
  (Re-Export), Titel **„Разделы"**.
- **Index-Eintrag:** in `src/app/(admin)/admin/einstellungen/page.tsx`, Abschnitt
  „Система", neue `SettingsRow` („Разделы" — „Вкл/выкл разделы операторской") neben
  „Модули" und „Системное состояние".
- **Formular** (`./client.tsx`, Client-Component analog `ModuleFormular`): Toggles
  **gruppiert nach `MENU_GROUP_ORDER`** (Продажи, Каталог, Клиенты, Входящие и CRM,
  Партнёры, Контент, Настройки), Label aus `APP_MODULES[].label`. Bulk-Save via neuer
  Server-Action `setModuleBereicheAction` (requireAdminSession). Die Toggles der
  geschützten Module (**Настройки, Товары, Заказы**) werden **disabled + an** gerendert,
  mit Hinweis „всегда включён". Das Formular leitet die geschützten Keys aus
  `PROTECTED_MODULE_KEYS` ab (kein Hardcode im UI).
- **Tokens:** helle App-Tokens (`settings-panel`/`settings-note`/`settings-label`,
  `tone="app"`) — konsistent mit dem aktuellen Settings-Polish-Stand (`bd76f78`).

### 3.4 Wirkung an den drei Konsum-Stellen

1. **Menü** (`src/components/app/menu-client.tsx` bzw. die Stelle, die aus `APP_MODULES`
   die Gruppen rendert): nur **aktive** Module anzeigen. Der Modul-Status wird im
   `(modules)`-Layout (das bereits `operator_preferences` lädt) geladen und durchgereicht.
2. **Tab-Bar** (App-Shell, `(today)`- und `(modules)`-Layout): die drei mittleren Slots
   dürfen keine deaktivierten Module zeigen. `sanitizeModuleTabs` (in `app-modules.ts`)
   bekommt einen optionalen Parameter „erlaubte Keys" und filtert deaktivierte heraus
   (fällt auf Default-Tabs zurück, falls dadurch < 1 übrig bleibt; Default-Tabs werden
   ebenfalls gegen aktive Keys gefiltert). Der Tab-Bar-Editor zeigt nur aktive Module zur
   Auswahl.
3. **Route-Guard:** `requireModul("<key>")` als erste Zeile jeder der **19** nicht
   geschützten Modul-Quellseiten unter `src/app/(admin)/admin/<modul>/…/page.tsx`
   (alle außer `einstellungen`, `produkte`, `bestellungen`). Über
   die `/app`-Re-Exporte greift derselbe Guard automatisch für beide Flächen. CRM hat
   vier Seiten (`crm/pipeline|segments|flows|tasks`) → vier Guards mit den jeweiligen
   Keys (`crm-pipeline` usw.).

   **Mapping Modul-Key → Quellseite** (Plan-Detail): Die Guards sitzen jeweils in der
   `page.tsx` der Hauptansicht des Moduls. Unterseiten (z. B.
   `produkte/[id]`, `produkte/[id]/bilder`) sind nicht Teil dieser Spec — der Schutz auf
   der Listen-/Einstiegsseite genügt für „Modul aus = nicht erreichbar über Menü/Tab".
   (Optionaler späterer Härtungsschritt: Guards auch auf Modul-Unterseiten.)

---

## 4. Edge Cases & Fehlerverhalten

- **DB-Ausfall:** `getModulStatus` fail-open (alle Module an) → Operator wird nie durch
  einen DB-Hiccup ausgesperrt. (Bewusst anders als der fail-closed Kaufpfad — hier geht
  es nur um Menü-Sichtbarkeit, kein Geld/Sicherheit.)
- **Aussperr-/Kern-Schutz:** `einstellungen`, `produkte`, `bestellungen` sind in
  `PROTECTED_MODULE_KEYS`; Setter + Guard + Status-Erzwingung halten sie dreifach offen
  (Einstellungen verhindert Aussperren; Produkte/Bestellungen sichern das Tagesgeschäft).
- **Migration noch nicht angewandt:** Tabelle fehlt → `getModulStatus` fängt den Fehler,
  liefert Defaults (alle an). Nur das Speichern braucht die Tabelle.
- **Tab-Bar zeigte ein jetzt deaktiviertes Modul:** wird beim Rendern weggefiltert; die
  gespeicherte Pref bleibt unverändert (Modul taucht wieder auf, wenn reaktiviert).
- **Cache-Verzögerung:** bis zu 5 s nach dem Umschalten (wie Feature-Flags; im UI
  vermerkt).

---

## 5. Tests (Vitest)

`src/lib/db/operator-modules.test.ts` (DB gemockt wie bestehende Lib-Tests):

1. Default: leere DB → alle `APP_MODULES`-Keys aktiv.
2. DB-Zeile `aktiviert=false` → Modul inaktiv in `getModulStatus`/`istModulAktiv`.
3. Jeder geschützte Key (`einstellungen`/`produkte`/`bestellungen`) wird trotz DB-Zeile
   `false` als aktiv erzwungen.
4. `setModul("produkte", false)` → no-op (bleibt aktiv); gleiches für die anderen
   geschützten Keys.
5. DB-Fehler → fail-open (alle an).

`src/lib/app-modules.test.ts` (erweitern): `sanitizeModuleTabs` mit „erlaubte Keys"
filtert deaktivierte heraus und fällt korrekt auf gefilterte Defaults zurück.

---

## 6. Verifikation

- `npx tsc --noEmit`, `npx vitest run`, `npx next build` grün.
- Live-Check nach Deploy: neue Seite `/app/einstellungen/bereiche` öffnen, ein Modul
  (z. B. „Журнал") deaktivieren → aus Menü/Tab-Bar verschwunden, `/app/journal` gibt 404;
  reaktivieren → wieder da. Die Toggles „Настройки"/„Товары"/„Заказы" sind disabled.

---

## 7. Bewusst NICHT im Scope (YAGNI)

- Keine Pro-Operator-Sichtbarkeit (nur global).
- Kein Reorder/Umbenennen/Icon-Wechsel der Module.
- Keine Zusammenführung mit den 7 Site-Feature-Flags.
- Keine Guards auf Modul-Unterseiten (nur Einstiegsseiten) — optionaler Folgeschritt.
- Keine Notfall-ENV für Modul-Flags (anders als `EMERGENCY_SHOP_DISABLE`).

---

## 8. Betroffene Dateien (Überblick)

**Neu:**
- `sql/068_operator_module_flags.sql`
- `src/lib/db/operator-modules.ts`
- `src/lib/db/operator-modules.test.ts`
- `src/app/(admin)/admin/einstellungen/bereiche/page.tsx`
- `src/app/(admin)/admin/einstellungen/bereiche/client.tsx`
- `src/app/(admin)/admin/einstellungen/bereiche/actions.ts` (oder bestehende einstellungen-actions erweitern)
- `src/app/app/(modules)/einstellungen/bereiche/page.tsx` (Re-Export)

**Geändert:**
- `src/lib/app-modules.ts` (`sanitizeModuleTabs` um erlaubte-Keys-Filter)
- `src/app/(admin)/admin/einstellungen/page.tsx` (Index-Eintrag „Разделы")
- App-Shell-Layouts `(today)`/`(modules)` (Modul-Status laden + Menü/Tab-Bar filtern)
- `src/components/app/menu-client.tsx` + Tab-Bar-Editor (nur aktive Module)
- 19 Modul-Quellseiten unter `src/app/(admin)/admin/<modul>/…/page.tsx` (`requireModul`;
  alle außer `einstellungen`/`produkte`/`bestellungen`)
- `src/app/app/(modules)/einstellungen/page.tsx` ist Re-Export — unverändert
```
