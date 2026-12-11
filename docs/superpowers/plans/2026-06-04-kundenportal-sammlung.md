# Kundenportal „Моя коллекция" (Teilprojekt B) — Implementierungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eingeloggte Kunden sehen unter `/kunde/sammlung` ihre gekauften Artikel als Galerie; Dashboard zeigt eine „Моя коллекция"-Kachel. Eine wiederverwendbare Datenschicht `ownedItemsFuerCustomer()` liefert die besessenen Artikel (Fundament für Teilprojekt C).

**Architecture:** Neue Datenschicht `src/lib/db/owned-items.ts` (JOIN `order_items`×`orders`, Status `paid/fulfilled/completed`). Neue Seite `/kunde/sammlung` (auth-gated wie die übrigen `/kunde`-Seiten) rendert read-only Karten. Dashboard bekommt eine `StatCard`. i18n in ru/en/kz.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript, Postgres (`sebo`), Vitest. Spec: `docs/superpowers/specs/2026-06-04-kundenportal-sammlung-design.md`.

---

## File Structure

**Neu:**
- `src/lib/db/owned-items.ts` — `OwnedItem`-Typ, `ownedItemsFuerCustomer`, `ownedItemsAnzahl`.
- `src/lib/__tests__/owned-items.test.ts` — Status-Filter + Mapping (mock `query`).
- `src/components/kunde/sammlung-karte.tsx` — read-only Artikel-Karte (Client, Bild-Fallback).
- `src/app/kunde/sammlung/page.tsx` — Galerie-Seite.

**Geändert:**
- `src/i18n/messages/ru.ts`, `en.ts`, `kz.ts` — neue `kunde.*`-Keys.
- `src/app/kunde/page.tsx` — Dashboard-Kachel + Loader.

---

## Task 1: Datenschicht `owned-items.ts` (TDD)

**Files:**
- Create: `src/lib/db/owned-items.ts`
- Test: `src/lib/__tests__/owned-items.test.ts`

- [ ] **Step 1: Failing test schreiben**

`src/lib/__tests__/owned-items.test.ts`:

```ts
import { describe, it, expect, beforeEach, vi } from "vitest";

const queryMock = vi.fn();
vi.mock("../db/index", () => ({
  query: (...args: unknown[]) => queryMock(...args),
}));

import { ownedItemsFuerCustomer, ownedItemsAnzahl } from "../db/owned-items";

beforeEach(() => queryMock.mockReset());

describe("ownedItemsFuerCustomer", () => {
  it("filtert auf paid/fulfilled/completed und übergibt die customerId", async () => {
    queryMock.mockResolvedValue({ rows: [] });
    await ownedItemsFuerCustomer("cust-1");
    const sql = String(queryMock.mock.calls[0][0]);
    expect(sql).toMatch(/status\s+in\s*\(\s*'paid'\s*,\s*'fulfilled'\s*,\s*'completed'\s*\)/i);
    expect(queryMock.mock.calls[0][1]).toEqual(["cust-1"]);
  });

  it("mappt Rows auf OwnedItem", async () => {
    queryMock.mockResolvedValue({ rows: [{
      order_item_id: "oi1", produkt_id: "p1", produkt_name: "Ваза",
      produkt_slug: "vaza", produkt_bild_url: "/x.jpg", einzelpreis_cents: 1000,
      menge: 1, order_id: "o1", order_status: "paid", gekauft_am: "2026-01-01T00:00:00Z",
    }] });
    const r = await ownedItemsFuerCustomer("c");
    expect(r).toHaveLength(1);
    expect(r[0].produkt_name).toBe("Ваза");
    expect(r[0].produkt_slug).toBe("vaza");
  });

  it("leeres Ergebnis → []", async () => {
    queryMock.mockResolvedValue({ rows: [] });
    expect(await ownedItemsFuerCustomer("c")).toEqual([]);
  });
});

describe("ownedItemsAnzahl", () => {
  it("liefert die Anzahl", async () => {
    queryMock.mockResolvedValue({ rows: [{ anzahl: 3 }] });
    expect(await ownedItemsAnzahl("c")).toBe(3);
  });

  it("kein Row → 0", async () => {
    queryMock.mockResolvedValue({ rows: [] });
    expect(await ownedItemsAnzahl("c")).toBe(0);
  });
});
```

- [ ] **Step 2: Test laufen lassen — muss fehlschlagen**

Run: `npx vitest run src/lib/__tests__/owned-items.test.ts`
Expected: FAIL („Failed to resolve import ../db/owned-items").

- [ ] **Step 3: Datenschicht implementieren**

`src/lib/db/owned-items.ts`:

```ts
import { query } from "./index";

/* ──────────────────────────────────────────────────────────────────────────
 * Besessene Artikel eines Kunden = Bestellpositionen aus bezahlten/versandten/
 * abgeschlossenen Bestellungen. Fundament für die Sammlung-Galerie (Portal) und
 * für Teilprojekt C (Wiederverkauf: besitzbar = wiederverkaufbar).
 * ────────────────────────────────────────────────────────────────────────── */

export interface OwnedItem {
  order_item_id:     string;
  produkt_id:        string | null;   // null wenn Produkt gelöscht (ON DELETE SET NULL)
  produkt_name:      string;
  produkt_slug:      string | null;
  produkt_bild_url:  string | null;
  einzelpreis_cents: number;
  menge:             number;
  order_id:          string;
  order_status:      string;          // paid | fulfilled | completed
  gekauft_am:        string;          // orders.erstellt_am (ISO)
}

/** Status, die als „besessen" zählen (bezahlt/versandt/abgeschlossen). */
const OWNED_STATUS = "('paid','fulfilled','completed')";

/** Alle besessenen Artikel eines Kunden, neueste zuerst. */
export async function ownedItemsFuerCustomer(customerId: string): Promise<OwnedItem[]> {
  const r = await query<OwnedItem>(
    `SELECT oi.id              AS order_item_id,
            oi.produkt_id      AS produkt_id,
            oi.produkt_name    AS produkt_name,
            oi.produkt_slug    AS produkt_slug,
            oi.produkt_bild_url AS produkt_bild_url,
            oi.einzelpreis_cents AS einzelpreis_cents,
            oi.menge           AS menge,
            o.id               AS order_id,
            o.status           AS order_status,
            o.erstellt_am      AS gekauft_am
       FROM sebo.order_items oi
       JOIN sebo.orders o ON o.id = oi.order_id
      WHERE o.customer_id = $1
        AND o.status IN ${OWNED_STATUS}
      ORDER BY o.erstellt_am DESC, oi.erstellt_am DESC`,
    [customerId],
  );
  return r.rows;
}

/** Anzahl besessener Artikel (schlank fürs Dashboard). */
export async function ownedItemsAnzahl(customerId: string): Promise<number> {
  const r = await query<{ anzahl: number }>(
    `SELECT COUNT(*)::int AS anzahl
       FROM sebo.order_items oi
       JOIN sebo.orders o ON o.id = oi.order_id
      WHERE o.customer_id = $1
        AND o.status IN ${OWNED_STATUS}`,
    [customerId],
  );
  return r.rows[0]?.anzahl ?? 0;
}
```

- [ ] **Step 4: Test laufen lassen — muss bestehen**

Run: `npx vitest run src/lib/__tests__/owned-items.test.ts`
Expected: PASS (5 Fälle).

- [ ] **Step 5: Commit**

```bash
git add src/lib/db/owned-items.ts src/lib/__tests__/owned-items.test.ts
git commit -m "feat(kunde): owned-items Datenschicht (ownedItemsFuerCustomer/Anzahl)"
```

---

## Task 2: i18n-Keys (ru/en/kz)

**Files:**
- Modify: `src/i18n/messages/ru.ts`, `src/i18n/messages/en.ts`, `src/i18n/messages/kz.ts`

> Im `kunde:`-Objekt jeder Datei, direkt nach der Zeile `stat_gesamtsumme: …`, die folgenden 5 Keys einfügen. (Falls `tsc` ein typisiertes Dictionary erzwingt, müssen alle drei Sprachen dieselben Keys haben — daher in ALLE drei einfügen.)

- [ ] **Step 1: ru.ts ergänzen**

In `src/i18n/messages/ru.ts` nach `stat_gesamtsumme:"Общая сумма",`:

```ts
    stat_sammlung:"Моя коллекция",
    sammlung_titel:"Моя коллекция",
    sammlung_sub:"Вещи, которые вы приобрели",
    sammlung_count:"предметов в коллекции",
    sammlung_leer:"В вашей коллекции пока нет вещей",
```

- [ ] **Step 2: en.ts ergänzen**

In `src/i18n/messages/en.ts` an der entsprechenden Stelle im `kunde:`-Objekt (nach `stat_gesamtsumme`):

```ts
    stat_sammlung:"My collection",
    sammlung_titel:"My collection",
    sammlung_sub:"Items you have purchased",
    sammlung_count:"items in your collection",
    sammlung_leer:"Your collection is empty for now",
```

- [ ] **Step 3: kz.ts ergänzen**

In `src/i18n/messages/kz.ts` an der entsprechenden Stelle im `kunde:`-Objekt (nach `stat_gesamtsumme`):

```ts
    stat_sammlung:"Менің топтамам",
    sammlung_titel:"Менің топтамам",
    sammlung_sub:"Сіз сатып алған заттар",
    sammlung_count:"топтамадағы заттар",
    sammlung_leer:"Топтамаңызда әзірге зат жоқ",
```

- [ ] **Step 4: Typecheck**

Run: `npx tsc --noEmit`
Expected: PASS (alle drei Sprachen haben die neuen Keys → kein „missing property"-Fehler).

- [ ] **Step 5: Commit**

```bash
git add src/i18n/messages/ru.ts src/i18n/messages/en.ts src/i18n/messages/kz.ts
git commit -m "i18n(kunde): Keys fuer 'Moja kollekcija' (ru/en/kz)"
```

---

## Task 3: Komponente `SammlungKarte`

**Files:**
- Create: `src/components/kunde/sammlung-karte.tsx`

- [ ] **Step 1: Komponente schreiben**

`src/components/kunde/sammlung-karte.tsx`:

```tsx
"use client";

import { useState } from "react";
import Link from "next/link";
import { formatPreis } from "@/lib/utils/preis";
import type { OwnedItem } from "@/lib/db/owned-items";

/** Read-only Karte für einen besessenen Artikel (Snapshot-Daten). */
export function SammlungKarte({ item, datumLabel }: { item: OwnedItem; datumLabel: string }) {
  const [bildFehler, setBildFehler] = useState(false);
  const zeigeBild = item.produkt_bild_url && !bildFehler;

  const inner = (
    <div style={{ background: "#fff", border: "1px solid var(--color-line)" }}>
      <div className="relative aspect-square overflow-hidden" style={{ background: "var(--color-bone)" }}>
        {zeigeBild ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={item.produkt_bild_url!}
            alt={item.produkt_name}
            className="w-full h-full object-cover"
            onError={() => setBildFehler(true)}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-[10px] uppercase tracking-widest"
               style={{ color: "var(--color-ink-mute)" }}>
            Без фото
          </div>
        )}
      </div>
      <div className="p-3">
        <p className="text-sm truncate" style={{ color: "var(--color-ink)" }}>{item.produkt_name}</p>
        <p className="text-sm mt-1" style={{ fontFamily: "var(--font-display)", color: "var(--color-ink)" }}>
          {formatPreis(item.einzelpreis_cents / 100)}
        </p>
        <p className="text-[11px] mt-0.5" style={{ color: "var(--color-ink-mute)" }}>{datumLabel}</p>
      </div>
    </div>
  );

  return item.produkt_slug
    ? <Link href={`/katalog/${item.produkt_slug}`} className="block transition-shadow hover:shadow-soft">{inner}</Link>
    : inner;
}
```

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add src/components/kunde/sammlung-karte.tsx
git commit -m "feat(kunde): SammlungKarte (read-only Artikel-Karte mit Bild-Fallback)"
```

---

## Task 4: Seite `/kunde/sammlung`

**Files:**
- Create: `src/app/kunde/sammlung/page.tsx`

- [ ] **Step 1: Seite schreiben**

`src/app/kunde/sammlung/page.tsx`:

```tsx
import { auth } from "@/lib/auth/config";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ownedItemsFuerCustomer } from "@/lib/db/owned-items";
import { SammlungKarte } from "@/components/kunde/sammlung-karte";
import { ArrowRight } from "lucide-react";
import { getDictionary } from "@/i18n";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Моя коллекция" };
export const dynamic = "force-dynamic";

export default async function MeineSammlungPage() {
  const session = await auth();
  if (!session || session.user?.role !== "customer") redirect("/kunde/anmelden");

  const [items, { t, locale }] = await Promise.all([
    ownedItemsFuerCustomer(session.user.id).catch(() => []),
    getDictionary(),
  ]);
  const bcp47 = locale === "en" ? "en-US" : "ru-RU";
  const fmtDatum = (iso: string) =>
    new Date(iso).toLocaleDateString(bcp47, { year: "numeric", month: "long", day: "numeric" });

  return (
    <div className="max-w-4xl space-y-8">
      <header>
        <p className="text-[11px] uppercase font-medium mb-2"
           style={{ letterSpacing: "0.28em", color: "var(--color-coral)" }}>
          ✦ {t.kunde.sammlung_titel}
        </p>
        <h1 style={{ fontFamily: "var(--font-display)", fontSize: "clamp(1.875rem, 3.5vw, 2.5rem)",
                     color: "var(--color-ink)", lineHeight: 1.05 }}>
          {t.kunde.sammlung_titel}
        </h1>
        <p className="text-sm mt-2"
           style={{ fontFamily: "var(--font-italic)", fontStyle: "italic", color: "var(--color-ink-soft)" }}>
          {items.length} {t.kunde.sammlung_count}
        </p>
      </header>

      {items.length === 0 ? (
        <div className="text-center py-16" style={{ background: "#fff", border: "1px solid var(--color-line)" }}>
          <p className="mb-5"
             style={{ fontFamily: "var(--font-italic)", fontStyle: "italic", color: "var(--color-ink-soft)" }}>
            {t.kunde.sammlung_leer}
          </p>
          <Link href="/katalog" className="btn-coral btn-coral-sm inline-flex items-center gap-2">
            {t.cart.zum_katalog} <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      ) : (
        <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {items.map(item => (
            <li key={item.order_item_id}>
              <SammlungKarte item={item} datumLabel={fmtDatum(item.gekauft_am)} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
```

> `t.cart.zum_katalog` wird bereits auf dem Dashboard für denselben Zweck genutzt (existiert in allen Sprachen).

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add src/app/kunde/sammlung/page.tsx
git commit -m "feat(kunde): Seite /kunde/sammlung (Galerie 'Moja kollekcija')"
```

---

## Task 5: Dashboard-Kachel

**Files:**
- Modify: `src/app/kunde/page.tsx` (Import, Loader, Stat-Grid)

- [ ] **Step 1: Import ergänzen**

Nach `import { ordersFuerCustomer } from "@/lib/db/orders";` (Zeile 5) eine Zeile einfügen:

```ts
import { ownedItemsAnzahl } from "@/lib/db/owned-items";
```

Im Lucide-Import-Block (Zeilen 7-10) das Icon `Gem` ergänzen (zur bestehenden Liste, z. B. `Package, Clock, UserCircle, ShoppingBag, ArrowRight` → zusätzlich `Gem`).

- [ ] **Step 2: Loader erweitern**

Den `Promise.all`-Block (aktuell Zeilen 22-25) so ändern, dass `ownedItemsAnzahl` mitgeladen wird:

```ts
  const [customer, orders, sammlungAnzahl, { t, locale }] = await Promise.all([
    customerById(session.user.id),
    ordersFuerCustomer(session.user.id).catch(() => []),
    ownedItemsAnzahl(session.user.id).catch(() => 0),
    getDictionary(),
  ]);
```

- [ ] **Step 3: Stat-Grid auf 4 Kacheln + neue Karte**

Das Stat-Grid (aktuell `<div className="grid grid-cols-1 sm:grid-cols-3 gap-3">`, Zeile 128) auf vier Spalten umstellen und die Sammlung-Kachel ergänzen:

```tsx
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          label={t.kunde.stat_bestellungen_gesamt}
          wert={orders.length}
          icon={Package}
          href="/kunde/bestellungen"
        />
        <StatCard
          label={t.kunde.stat_offene_bestellungen}
          wert={aktiveOrders.length}
          icon={Clock}
        />
        <StatCard
          label={t.kunde.stat_gesamtsumme}
          wert={formatPreis(gesamtAusgaben / 100)}
          icon={UserCircle}
        />
        <StatCard
          label={t.kunde.stat_sammlung}
          wert={sammlungAnzahl}
          icon={Gem}
          href="/kunde/sammlung"
        />
      </div>
```

- [ ] **Step 4: Typecheck**

Run: `npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/app/kunde/page.tsx
git commit -m "feat(kunde): Dashboard-Kachel 'Moja kollekcija'"
```

---

## Task 6: Vollverifikation + Stand + Push

**Files:**
- Modify: `PROJECT_STATE.md`

- [ ] **Step 1: Volllauf grün**

Run: `npx tsc --noEmit`
Expected: PASS.
Run: `npx vitest run`
Expected: PASS (inkl. der 5 neuen owned-items-Tests; bestehende grün).
Run: `npx next build`
Expected: „Compiled successfully" (Exit aus dem Log lesen).

- [ ] **Step 2: Live-Verifikation (nach Deploy, sauberer Browser/Inkognito)**

1. Als Kunde mit ≥1 bezahlter/versandter/abgeschlossener Bestellung einloggen.
2. Dashboard: Kachel „Моя коллекция: N" → Klick → `/kunde/sammlung`.
3. Galerie zeigt die gekauften Artikel (Bild/Name/Preis/Datum); Artikel aus `pending`/`cancelled` Bestellungen erscheinen NICHT.
4. Karte mit Slug → öffnet `/katalog/[slug]` (verkaufte zeigen „Продано").
5. Kunde ohne Käufe → Leerstaat + „Открыть каталог".

- [ ] **Step 3: PROJECT_STATE.md aktualisieren**

- Changelog-Eintrag oben (UTC via `date -u +"%Y-%m-%d %H:%M UTC"`):
  `feat(kunde): Kundenportal 'Моя коллекция' (/kunde/sammlung) + Datenschicht ownedItemsFuerCustomer/Anzahl + Dashboard-Kachel; Teilprojekt B`.
- Im „Offen"-Abschnitt: B als erledigt, C (Wiederverkauf) als nächstes offenes Teilprojekt vermerken.

- [ ] **Step 4: Commit + Push**

```bash
git add PROJECT_STATE.md
git commit -m "docs(state): Kundenportal-Sammlung (Teilprojekt B) — Changelog + Stand"
git push
```

Expected: `pre-push`-Hook passiert (jüngster Commit fasst `PROJECT_STATE.md` an) → Coolify-Deploy.

---

## Self-Review (durchgeführt)

**Spec-Coverage:** Datenschicht + Status-Filter + Anzahl (T1) · i18n ru/en/kz (T2) · read-only Karte mit Bild-Fallback + bedingter Link (T3) · Galerie-Seite + auth-Guard + Leerstaat (T4) · Dashboard-Kachel (T5) · Verifikation + Stand (T6). Alle Spec-Punkte abgedeckt.

**Placeholder-Scan:** Keine TBD/TODO; jeder Code-Step zeigt vollständigen Code; Tests mit echtem Code.

**Typ-Konsistenz:** `OwnedItem`/`ownedItemsFuerCustomer`/`ownedItemsAnzahl` (T1) → genutzt in `SammlungKarte` (T3, importiert `OwnedItem`), Seite (T4) und Dashboard (T5). `t.kunde.stat_sammlung/sammlung_titel/sammlung_count/sammlung_leer` (T2) → genutzt in T4/T5. `SammlungKarte`-Props `{item, datumLabel}` konsistent zwischen T3 (Definition) und T4 (Aufruf). Status-Filter `('paid','fulfilled','completed')` identisch in beiden Queries (T1) und im Test geprüft.

**Out of scope (YAGNI):** „Verkaufen"-Aktion (C), Add-to-cart, Filter/Pagination, Adress-/Rechnungsdetails.
