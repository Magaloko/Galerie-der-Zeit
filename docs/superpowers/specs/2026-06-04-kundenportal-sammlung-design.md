# Spec — Kundenportal „Моя коллекция" (Teilprojekt B)

**Datum:** 2026-06-04
**Status:** Design freigegeben (Brainstorming), Spec-Review ausstehend
**Projekt:** Galerie du Temps (`galeriedutemps`)
**Teilprojekt:** B (von A/B/C). Eigenständig lauffähig; liefert die Besitz-Datenschicht, auf der **C (Wiederverkauf)** aufsetzt.

---

## 1. Problem / Ziel

Das Kundenportal `/kunde` zeigt heute Bestellungen (`/kunde/bestellungen`) und Kennzahlen
(Dashboard: Anzahl/offene/Gesamtsumme). Was fehlt, ist eine **produktzentrierte** Sicht:
*welche Artikel* hat der Kunde gekauft (= besitzt er). Ziel ist eine Galerie „Моя
коллекция" + eine wiederverwendbare Datenschicht `ownedItemsFuerCustomer()`.

Die Datenschicht ist das Fundament für **Teilprojekt C** (Wiederverkauf): „besitzbare
Artikel" = „wiederverkaufbare Artikel".

---

## 2. Designentscheidungen (aus Brainstorming)

| # | Entscheidung | Wahl |
|---|---|---|
| 1 | Scope | **Galerie + wiederverwendbare Datenschicht** (beides) |
| 2 | „Besitz"-Definition | Positionen aus Bestellungen mit Status **`paid` / `fulfilled` / `completed`** (nicht `pending`/`cancelled`/`refunded`) |
| 3 | Seite + Name | **`/kunde/sammlung` · „Моя коллекция"** + Dashboard-Kachel |
| 4 | Karte | Read-only (Snapshot-Bild/Name/gezahlter Preis/Datum); kein Warenkorb |
| 5 | Verlinkung | Karte → `/katalog/[slug]` wenn `produkt_slug` vorhanden (verkaufte zeigen dort „Продано"); sonst nicht verlinkt |

---

## 3. Verifizierte Voraussetzungen (Ist-Stand)

- `sebo.order_items` hat `produkt_id UUID REFERENCES sebo.produkte(id) ON DELETE SET NULL` **plus Snapshot** `produkt_name`, `produkt_slug`, `produkt_bild_url`, `menge`, `einzelpreis_cents`, `erstellt_am`.
- `sebo.orders` Status-CHECK: `pending/paid/fulfilled/completed/cancelled/refunded`; Datumsfeld `erstellt_am`; `customer_id`.
- `/kunde`-Seiten: Guard via `auth()` + `redirect`, i18n via `getDictionary`, Daten via `ordersFuerCustomer(session.user.id)`. Referenz für den JOIN: bestehendes `ordersFuerCustomerVorschau` (LATERAL-Join orders×order_items).
- Dashboard nutzt eine `StatCard`-Komponente (Props `label`/`wert`/`href`) — `/kunde/page.tsx`.
- `formatPreis(cents/100)` für Preisformat (`@/lib/utils/preis`).

---

## 4. Architektur

### 4.1 Dateien

**Neu:**
- `src/lib/db/owned-items.ts` — `ownedItemsFuerCustomer(customerId)` + Typ `OwnedItem`. (Eigene Datei statt `orders.ts`, weil semantisch eine eigene, von C wiederverwendete Einheit; `orders.ts` ist bereits groß.)
- `src/app/kunde/sammlung/page.tsx` — Galerie-Seite.
- `src/components/kunde/sammlung-karte.tsx` — read-only Artikel-Karte.
- `src/lib/__tests__/owned-items.test.ts` — Status-Filter-Test (mock `query`).

**Geändert:**
- `src/app/kunde/page.tsx` — Dashboard-Kachel „Моя коллекция".
- i18n-Dateien — neue `kunde.*`-Keys (ru/en/kz).

### 4.2 Datenschicht — `src/lib/db/owned-items.ts`

```ts
export interface OwnedItem {
  order_item_id:    string;
  produkt_id:       string | null;   // null wenn Produkt gelöscht
  produkt_name:     string;
  produkt_slug:     string | null;
  produkt_bild_url: string | null;
  einzelpreis_cents: number;
  menge:            number;
  order_id:         string;
  order_status:     string;          // paid | fulfilled | completed
  gekauft_am:       string;          // orders.erstellt_am (ISO)
}
```

`ownedItemsFuerCustomer(customerId: string): Promise<OwnedItem[]>`:
- SQL: `SELECT oi.id AS order_item_id, oi.produkt_id, oi.produkt_name, oi.produkt_slug, oi.produkt_bild_url, oi.einzelpreis_cents, oi.menge, o.id AS order_id, o.status AS order_status, o.erstellt_am AS gekauft_am FROM sebo.order_items oi JOIN sebo.orders o ON o.id = oi.order_id WHERE o.customer_id = $1 AND o.status IN ('paid','fulfilled','completed') ORDER BY o.erstellt_am DESC, oi.erstellt_am DESC`.
- Bei DB-Fehler: wirft (Aufrufer fängt mit `.catch(()=>[])` wie die anderen `/kunde`-Loader).
- `ownedItemsAnzahl(customerId: string): Promise<number>` — schlanke `COUNT(*)`-Variante (gleicher JOIN + Status-Filter) fürs Dashboard, damit dort nicht die volle Liste geladen wird.

### 4.3 Seite — `src/app/kunde/sammlung/page.tsx`

- `auth()`-Guard wie `/kunde/bestellungen` (kein Customer-Session → `redirect("/kunde/anmelden")`; exakte Guard-Zeile aus der Schwester-Seite übernehmen).
- Lädt `ownedItemsFuerCustomer(session.user.id).catch(() => [])` + `getDictionary`.
- Header (Eyebrow ✦ + „Моя коллекция" + Untertitel) wie die anderen `/kunde`-Seiten.
- Galerie: responsives Grid von `SammlungKarte`. Leerstaat `t.kunde.sammlung_leer` mit Link „Открыть каталог" → `/katalog`.
- `export const dynamic = "force-dynamic"` (nutzer-spezifisch).

### 4.4 Komponente — `src/components/kunde/sammlung-karte.tsx`

- Props: `item: OwnedItem`, `t`/`locale` (für Label/Preisformat) — oder vorformatierte Strings.
- Rendert: Snapshot-Bild (`produkt_bild_url`, Fallback „Без фото" wie `ProduktKarte`), Name, gezahlter Preis (`formatPreis(einzelpreis_cents/100)`), Kaufdatum (lokalisiert).
- Wenn `produkt_slug` vorhanden → ganze Karte ist `<Link href={\`/katalog/${produkt_slug}\`}>`; sonst nicht-klickbares `<div>`.
- **Read-only** — kein Add-to-cart, kein „Verkaufen" (C).

### 4.5 Dashboard-Kachel — `src/app/kunde/page.tsx`

- Zusätzliche `StatCard label={t.kunde.stat_sammlung} wert={sammlungAnzahl} href="/kunde/sammlung"`.
- `sammlungAnzahl` aus `ownedItemsAnzahl(session.user.id)` (in den bestehenden `Promise.all`-Block aufnehmen).

### 4.6 i18n

Neue Keys unter `kunde.` in ru/en/kz: `sammlung_titel` („Моя коллекция"), `sammlung_sub`, `sammlung_count`, `sammlung_leer`, `stat_sammlung`. RU ist Primärsprache; en/kz konsistent ergänzen.

---

## 5. Edge Cases & Fehler

- **Keine Artikel** → Leerstaat mit Katalog-Link.
- **Produkt gelöscht** (`produkt_id`/`produkt_slug` null) → Snapshot-Karte ohne Link (Bild/Name/Preis/Datum bleiben aus dem Snapshot erhalten).
- **Verkauftes Produkt** (Kunde besitzt es, im Katalog als „Продано") → Link führt zur Detailseite, die „Продано" zeigt (informativ, kein Bug).
- **Gleiches Produkt mehrfach gekauft** → mehrere Karten (jede Bestellposition = ein besessenes Stück).
- **DB-Fehler** → Loader `.catch(()=>[])` → Leerstaat statt 500 (wie die anderen `/kunde`-Seiten).

---

## 6. Tests (Vitest)

`src/lib/__tests__/owned-items.test.ts` (mock `../db/index` → `query`, Muster wie `feature-flags.test.ts`):
1. `ownedItemsFuerCustomer` ruft `query` mit dem Customer-Param auf und mappt die Rows auf `OwnedItem` (Feldnamen korrekt).
2. Der SQL-Text enthält den Status-Filter `IN ('paid','fulfilled','completed')` (verhindert versehentliches Aufweichen der Besitz-Definition).
3. Leeres Ergebnis → `[]`.

(UI/Seite ohne Unit-Test — Konvention; Abdeckung via tsc/build + Live-Test.)

---

## 7. Verifikation

- `npx tsc --noEmit`, `npx vitest run`, `npx next build` grün.
- Live (nach Deploy, eingeloggter Kunde mit ≥1 bezahlter Bestellung):
  1. Dashboard zeigt Kachel „Моя коллекция: N" → Klick → `/kunde/sammlung`.
  2. Galerie zeigt die gekauften Artikel (Bild/Name/Preis/Datum); Artikel aus `pending`/`cancelled` Bestellungen erscheinen NICHT.
  3. Karte mit Slug → öffnet `/katalog/[slug]`.
  4. Kunde ohne Käufe → Leerstaat.

---

## 8. Bewusst NICHT im Scope (YAGNI)

- „Verkaufen"-Aktion / Wiederverkauf → **Teilprojekt C** (eigener Spec; nutzt `ownedItemsFuerCustomer`).
- Add-to-cart / Re-Order aus der Sammlung.
- Filter/Sortierung/Pagination der Galerie (bei den aktuell kleinen Stückzahlen unnötig).
- Adress-/Rechnungs-/Steuerdetails (liegen in der Bestellansicht).

---

## 9. Kontext / Zerlegung (A/B/C)

- **A (erledigt, live):** Kundenkonto anlegen + Portal-Zugang.
- **B (dieser Spec):** „Моя коллекция" + Datenschicht `ownedItemsFuerCustomer`.
- **C (offen, eigener Spec):** Wiederverkauf/Consignment — Kunde stellt einen besessenen Artikel auf „Verkaufen" → Admin-Freigabe → Katalog → Kommission (default 10 %, admin-anpassbar). Nutzt die B-Datenschicht als Quelle der wiederverkaufbaren Artikel; lehnt sich am Affiliate-/Provisions-Muster an.
