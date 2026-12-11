# Galerie du Temps – Loyalty-/Bonus-System Integration Plan

> **Plan-Modus:** Keine Code-Änderungen, nur Planung.
> **Quelle:** Membercard (`/opt/analysis/coolify-repos/membercard`)
> **Ziel:** Galerie du Temps (`/opt/analysis/GalerieDuTemps`)

---

## 1. Ziel

Ein vollständiges Kunden-Loyalty-System in Galerie du Temps integrieren:

- Punkte sammeln pro Bestellung
- Mitgliedschaftsstufen (Silber / Gold / Platinum)
- Punkte im Checkout einlösen
- Admin-Panel zum Punkte-Verwalten
- QR-Code-Scan am Ladentisch / für Versand-Retouren
- Kunden-Profil: Punktestand + Stufe anzeigen

---

## 2. Architektur

### Tech-Stack (identisch mit GalerieDuTemps)

- Next.js 16 App Router
- TypeScript
- PostgreSQL + `pg` (kein Prisma – GalerieDuTemps nutzt raw SQL via `src/lib/db/index.ts`)
- Tailwind CSS + Brand-Tokens
- NextAuth v5 (`@/lib/auth/config`)
- Zod für Validierung
- React Server Actions

### Strategie

Wir portieren die Membercard-Logik NICHT 1:1 (die nutzt Prisma). Stattdessen bauen wir das Loyalty-System nativ in GalerieDuTemps' bestehende SQL/DB-Struktur ein.

---

## 3. Datenbank-Schema

### Migration: `sql/071_loyalty_system.sql`

#### 3.1 Kundentabelle erweitern

```sql
ALTER TABLE sebo.customers
  ADD COLUMN IF NOT EXISTS loyalty_points INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS loyalty_level VARCHAR(20) NOT NULL DEFAULT 'silver'
    CHECK (loyalty_level IN ('silver','gold','platinum')),
  ADD COLUMN IF NOT EXISTS loyalty_points_lifetime INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_customers_loyalty
  ON sebo.customers(loyalty_level, loyalty_points);
```

#### 3.2 Punkte-Historie (Audit-Trail)

```sql
CREATE TABLE IF NOT EXISTS sebo.loyalty_points_history (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id     UUID NOT NULL REFERENCES sebo.customers(id) ON DELETE CASCADE,
  order_id        UUID REFERENCES sebo.orders(id) ON DELETE SET NULL,
  points_change   INTEGER NOT NULL,
  reason          VARCHAR(50) NOT NULL
    CHECK (reason IN ('purchase','redeem','bonus','manual_add','manual_remove','level_upgrade','expire')),
  description     TEXT,
  created_by      UUID REFERENCES sebo.users(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_loyalty_history_customer
  ON sebo.loyalty_points_history(customer_id, created_at DESC);
```

#### 3.3 Einlöse-Regeln (konfigurierbar)

```sql
CREATE TABLE IF NOT EXISTS sebo.loyalty_settings (
  key             VARCHAR(50) PRIMARY KEY,
  value           TEXT NOT NULL,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO sebo.loyalty_settings (key, value) VALUES
  ('points_per_euro', '1'),        -- 1€ = 1 Punkt
  ('min_points_redeem', '100'),    -- Ab 100 Punkten einlösbar
  ('points_value_cents', '100'),   -- 1 Punkt = 1 Cent / 100 Punkte = 1€
  ('silver_threshold', '0'),       -- ab 0 Punkte Silber
  ('gold_threshold', '500'),       -- ab 500 Punkte Gold
  ('platinum_threshold', '1500')   -- ab 1500 Punkte Platinum
ON CONFLICT (key) DO NOTHING;
```

#### 3.4 Punkte-Transaktion in Order (Idempotenz)

```sql
ALTER TABLE sebo.orders
  ADD COLUMN IF NOT EXISTS loyalty_points_earned INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS loyalty_points_redeemed INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS loyalty_discount_cents INTEGER NOT NULL DEFAULT 0;
```

---

## 4. Module & Dateien

### 4.1 DB-Layer

**Neu:** `src/lib/db/loyalty.ts`

Funktionen:
- `loyaltySettingsLaden()` – alle Regeln
- `loyaltyBerechnePunkteFuerBetrag(cents: number): number`
- `loyaltyPunkteGutschreiben(customerId, orderId, points, reason)`
- `loyaltyPunkteAbbuchen(customerId, orderId, points, reason)`
- `loyaltyPunkteManuellSetzen(customerId, points, adminUserId, reason)`
- `loyaltyHistoryKunde(customerId)`
- `loyaltyLevelBerechnen(lifetimePoints): 'silver' | 'gold' | 'platinum'`
- `loyaltyLevelUpgradeWennNoetig(customerId)`

### 4.2 Types

**Modifizieren:** `src/types/commerce.ts`

```typescript
export interface Customer {
  // ... existing fields ...
  loyalty_points: number;
  loyalty_level: 'silver' | 'gold' | 'platinum';
  loyalty_points_lifetime: number;
}

export interface LoyaltySettings {
  points_per_euro: number;
  min_points_redeem: number;
  points_value_cents: number;
  silver_threshold: number;
  gold_threshold: number;
  platinum_threshold: number;
}
```

### 4.3 Checkout-Integration

**Modifizieren:** `src/lib/checkout/pricing.ts` (oder äquivalent)

- `berechneLoyaltyRabatt(points, subtotalCents)` → max. 50% des Subtotals
- Punkte-Einlösung im Checkout-Formular anbieten

**Modifizieren:** `src/app/(public)/checkout/zahlung/page.tsx`

- Punkte-Slider oder Input anzeigen
- Live-Preis-Update

**Neu:** `src/app/api/checkout/loyalty/route.ts`

- POST: Punkte einlösen (Session/Cookie-Check)
- GET: verfügbare Punkte + Wert

**Modifizieren:** `src/lib/db/orders.ts` → `orderErstellen`

- `loyalty_points_redeemed` speichern
- `loyalty_discount_cents` speichern

### 4.4 Punkte-Gutschrift nach Bezahlung

**Modifizieren:** `src/app/api/checkout/stripe/route.ts` und alle anderen Payment-Webhooks

- Nach erfolgreichem Payment: `loyaltyPunkteGutschreiben()` aufrufen
- Alternative: zentraler Hook nach Order-Status-Wechsel zu `paid`

**Empfohlen:** `src/lib/db/orders.ts` → `orderStatusAktualisieren`

```typescript
if (newStatus === 'paid') {
  await loyaltyPunkteGutschreiben(order.customer_id, order.id, earnedPoints, 'purchase');
  await loyaltyLevelUpgradeWennNoetig(order.customer_id);
}
```

### 4.5 Kunden-Profil

**Modifizieren:** `src/app/kunde/profil/page.tsx`

- Loyalty-Karte anzeigen (Punkte, Level, History)

**Neu:** `src/app/kunde/profil/loyalty-section.tsx`

- Stufen-Fortschrittsbalken
- Letzte Transaktionen
- Regeln erklären

### 4.6 Admin-Panel

**Neu:** `src/app/(admin)/admin/kunden/loyalty/page.tsx`

- Suche Kunde
- Punkte manuell addieren / entfernen
- History anzeigen
- Einstellungen bearbeiten

**Neu:** `src/app/(admin)/admin/kunden/[id]/loyalty-actions.ts`

- Server Actions für Punkte-Verwaltung

### 4.7 QR-Code / Scanner

**Neu:** `src/app/(admin)/admin/loyalty/scan/page.tsx`

- QR-Code-Scanner für Mitarbeiter
- Punkte abziehen oder Kundeninfo anzeigen

**Neu:** `src/app/api/loyalty/scan/route.ts`

- QR-Code validieren
- Punkte-Abzug

### 4.8 Kundenkarte / Wallet

**Neu:** `src/app/kunde/profil/membercard/page.tsx`

- Mitgliedskarte als PNG generieren (Canvas, wie Membercard)
- QR-Code mit Kunden-ID
- Download-Button

---

## 5. User Flows

### Flow 1: Punkte sammeln

1. Kunde kauft Produkt für 50.000 ₸ (~100€)
2. Order wird auf `paid` gesetzt
3. System gutschreibt 100 Punkte (1€ = 1 Punkt)
4. Kunden-Level wird neu berechnet
5. Kunde sieht Punkte im Profil

### Flow 2: Punkte einlösen

1. Kunde ist im Checkout
2. Input: "100 Punkte einlösen" → 1€ Rabatt
3. Rabatt wird vom Subtotal abgezogen
4. Bei Bezahlung: `loyalty_points_redeemed` gespeichert
5. Punkte werden aus dem Konto abgebucht

### Flow 3: Ladentisch / QR

1. Kunde zeigt QR-Code aus seinem Profil
2. Mitarbeiter scannt im Admin-Panel
3. Mitarbeiter wählt Aktion: „50 Punkte abziehen für Gratis-Versand“
4. System bucht Punkte ab und speichert History

---

## 6. Sicherheit & Race Conditions

### Punkte-Einlösung

- Atomic DB-Update: `UPDATE customers SET loyalty_points = loyalty_points - $1 WHERE id = $2 AND loyalty_points >= $1`
- Wenn `rowCount === 0` → Fehler (nicht genug Punkte)

### Idempotenz

- `loyalty_points_history` prüft, ob für diese `order_id` bereits `purchase` oder `redeem` existiert
- Verhindert doppelte Gutschrift bei Webhook-Retries

### Admin-Rechte

- Punkte manuell setzen nur für Rollen `superadmin` oder `admin`

---

## 7. UI-Konzept

### Loyalty-Karte (Kunden-Profil)

- Farbe je Level:
  - Silver: `#9CA3AF`
  - Gold: `#EAB308`
  - Platinum: `#9333EA`
- Fortschrittsbalken zum nächsten Level
- „Du hast X Punkte“ prominent
- CTA: „Im Shop einlösen“ → Link zu `/katalog`

### Checkout

- Deutlicher Block: „Loyalty-Punkte einlösen“
- Slider von 0 bis max(verfügbar, subtotal/2 in Punkten)
- Live-Rabatt-Anzeige

### Admin

- Tabelle aller Kunden mit Punkten
- „+ / -“ Buttons
- Modal für Begründung
- Einstellungen inline editierbar

---

## 8. Schritt-für-Schritt Implementierung

### Phase 1: Datenbank (1 Tag)

1. Migration `sql/071_loyalty_system.sql` schreiben
2. Lokal in Test-DB anwenden
3. Types erweitern (`src/types/commerce.ts`)

### Phase 2: DB-Layer + Settings (1 Tag)

1. `src/lib/db/loyalty.ts` erstellen
2. Helper-Funktionen testen (lokal mit DB)
3. Settings-UI im Admin-Panel

### Phase 3: Punkte sammeln (1 Tag)

1. `orderStatusAktualisieren` erweitern
2. Gutschrift nach `paid` einbauen
3. Level-Upgrade-Logik
4. History-Einträge

### Phase 4: Punkte einlösen (2 Tage)

1. Checkout-UI erweitern
2. API-Endpunkt `/api/checkout/loyalty`
3. Pricing-Logik anpassen
4. `orderErstellen` erweitern
5. Idempotenz sicherstellen

### Phase 5: Kunden-Profil (1 Tag)

1. `loyalty-section.tsx` bauen
2. Profil-Page erweitern
3. Membercard-Download

### Phase 6: Admin (1–2 Tage)

1. Admin-Übersicht
2. Punkte manuell verwalten
3. QR-Scanner

### Phase 7: Tests & Deploy (1 Tag)

1. DB-Migration in Staging/Prod anwenden
2. TypeScript-Check
3. Build
4. Deploy über Coolify
5. Smoke-Tests

---

## 9. Risiken & Trade-offs

| Risiko | Lösung |
|--------|--------|
| Punkte-Doppler bei Webhook-Retries | Idempotenz via `loyalty_points_history` |
| Kunde hat nicht genug Punkte | Atomic UPDATE mit `WHERE points >= X` |
| Checkout-Preis inkonsistent | Server-seitige Neuberechnung vor Order-Insert |
| Währung KZT vs EUR | Punkte-Regel auf Basis-Währung normalisieren |
| Übermäßiger Rabatt | Max 50% des Subtotals via Punkte |

---

## 10. Offene Fragen

1. Soll das System für **bestehende Kunden/Orders** rückwirkend Punkte geben?
2. Soll es **Ablaufdatum** für Punkte geben?
3. Sollen B2B-Kunden anders behandelt werden?
4. Soll es **Sonderaktionen** geben (z.B. Doppelte-Punkte-Tage)?
5. Soll die Mitgliedskarte auch **Apple Wallet / Google Wallet** unterstützen?

---

## 11. Empfohlener erster Schritt

Mit **Phase 1 + Phase 2** beginnen: Migration + DB-Layer. Das ist risikoarm und legt das Fundament.

Sobald das steht, empfehle ich **Phase 3 (Punkte sammeln)** als nächstes, weil es den unmittelbaren Geschäftswert liefert.

---

**Plan gespeichert unter:** `/opt/analysis/GalerieDuTemps/.hermes/plans/2026-06-19_1315-loyalty-system-galeriedutemps.md`

> Bereit zur Umsetzung. Soll ich starten – und wenn ja, mit welcher Phase?
