# GalerieDuTemps → Medusa-System: Vollumbauplan

Stand: 2026-07-06

> **Statusupdate 2026-07-13:** Phasen 1–7 sind als native GalerieDuTemps-
> Grundlage mit Migrationen `081–105` implementiert und auf dem verifizierten
> Produktionsstand `2fed7248` vorhanden. Migration `106` ergänzt den Runtime-
> Timestamp für Variantenpreise. „Implementiert" bedeutet hier nicht automatisch
> end-to-end abgenommen. Aktuelle Reife, Tests und Blocker stehen in
> `docs/COMMERCE_IMPLEMENTATION_MATRIX.md`; der aktive Stabilisierungspfad steht im
> Completion-Masterplan. Phase 8 bleibt optional und ist nicht Teil der aktuellen P0-Arbeit.

## Entscheidung

Kein Big-Bang-Replace. GalerieDuTemps wird schrittweise auf Medusa-Kernprinzipien umgebaut, damit Checkout, Payments, Telegram, Orders, CRM und bestehende Daten jederzeit funktionsfähig bleiben.

Ziel ist ein Medusa-kompatibler Commerce-Kern innerhalb der bestehenden Next.js/Supabase-App:

- Product / Variant als kaufbare Einheit
- Sales Channel als Context für Storefronts
- Stock Location + Inventory Level als operative Bestandsquelle
- Reservation Lifecycle für Orders
- Price Lists / Rules für kontextuelle Preise
- Promotions als Adjustments
- Fulfillment / Returns als eigene Order-Subdomains
- Admin-UX bleibt GalerieDuTemps/BorzSport-inspiriert

## Warum nicht sofort echte Medusa-App ersetzen?

Medusa v2 besteht aus Node Backend + Admin + Storefront und bringt eigene Module, Workflows, APIs und Datenmodelle mit. GalerieDuTemps hat bereits viele produktive Spezialfunktionen:

- Telegram Mini App und Bot-Flows
- Kaspi / Vor-Ort / Anzahlung / Bank / Stripe-Flows
- CRM, Leads, Pipeline
- Loyalty, Affiliate, Newsletter
- PII-Verschlüsselung und Audit-Log
- bestehende SEO-/Content-/Landing-Systeme

Ein direkter Austausch gegen `create-medusa-app` würde diese Flows zuerst brechen. Der sichere Weg ist: Medusa-Domänenmodell und Runtime-Lifecycle in GDT nachziehen, danach optional Medusa-Module/API-Kompatibilität ergänzen.

## Zielarchitektur

```text
Storefront / Telegram / Admin
  -> Cart / Checkout API
    -> Sales Channel Context
    -> Region / Currency / Tax Context
    -> Product Variant Resolution
    -> Price Calculation
    -> Inventory Availability
    -> Inventory Reservation
    -> Payment Session
    -> Order
      -> Fulfillment
      -> Returns / Exchanges / Claims
```

## Phasen

### Phase 0 — Stabilisierung und Audit

- Build, TypeScript, Tests müssen vor/nach jedem Block laufen.
- Jede Migration ist additive/idempotent.
- Legacy-Spalten bleiben bis alle Runtime-Flows umgestellt sind.

Verifikation:

```bash
npx tsc --noEmit
npm test
npm run build
git diff --check
```

### Phase 1 — Inventory Runtime

Status: implementiert mit `081`, `085` und `086`. Produkt-Oversell und transaktionales
All-or-nothing sind gegen PostgreSQL 16 grün; wiederholte und parallele Stornierung gibt
Bestand nach dem Stabilisierungspatch genau einmal frei. Offen bleiben Varianten,
Mehrlager, Fulfillment und weitere Retry-/Rollback-Grenzen. Draft-Konvertierung ist
mit sequenziellem Retry, Parallelrace, Rollback und Context-Übernahme gegen PostgreSQL 16 grün.

Ziel:

- `inventory_levels` wird operative Quelle.
- `sales_channel_stock_locations` verbindet Channel und Lager.
- `inventory_reservations` dokumentiert Reservierungen.
- `orderErstellen` reserviert Inventory + hält `produkte.lagerbestand` als Legacy-Cache synchron.
- `orderCanceln` gibt Reservations frei.
- `fulfilled` finalisiert Reservations.

### Phase 2 — Draft Order Commerce Context

- Draft Orders speichern und übertragen:
  - `sales_channel_id`
  - `shipping_option_id`
  - `price_list_id`
- Konvertierung Draft → Order übernimmt den kompletten Commerce Context.

### Phase 3 — Variant Checkout

- `CartItem` / Checkout akzeptiert `variant_id` optional.
- `order_items.variant_id` und `draft_order_items.variant_id`.
- Preisauflösung:
  1. Variant Price List Override
  2. Product Price List Override
  3. B2B Preis
  4. Variant Base Price
  5. Product Base Price
- Inventory-Auflösung:
  - Variant wenn vorhanden
  - Produkt-Fallback für Legacy-Produkte

### Phase 4 — Variant Pricing / Price Sets

Pragmatischer Zwischenschritt:

- `product_variant_price_list_prices`
- Checkout nutzt Variant Overrides vor Product Overrides.

Später optional medusa-näher:

- `price_sets`
- `price_set_prices`
- `price_rules`
- `variant_price_sets`

### Phase 5 — Promotions als Adjustments

- `order_adjustments`
- `order_item_adjustments`
- `shipping_adjustments`
- Coupons/Promotions werden auditierbar verteilt.
- Free Shipping und Item-spezifische Rabatte werden sauber modelliert.

### Phase 6 — Fulfillment Foundation

- `fulfillment_providers`
- `shipping_profiles`
- `product_shipping_profiles`
- `fulfillments`
- `fulfillment_items`
- Fulfillment reduziert Inventory final und hält Tracking separat.

### Phase 7 — Order Changes

- Returns
- Exchanges
- Claims
- Edits
- Order Change Actions
- Timeline / Versionierung

### Phase 8 — Medusa API-Kompatibilität optional

Wenn gewünscht:

- Store API Facade: `/store/products`, `/store/carts`, `/store/orders`
- Admin API Facade: `/admin/products`, `/admin/orders`, ...
- Publishable API Keys
- External Integrations können Medusa-ähnliche APIs nutzen, ohne GDT-Frontend zu verlieren.

## Harte Regeln

1. Keine Produktivdatenmigration ohne Dry-Run/Backup.
2. Keine Entfernung alter Spalten, bevor mindestens ein Release stabil lief.
3. Checkout darf nie nur Frontend-Preisen vertrauen.
4. Inventory-Reservierung muss in derselben DB-Transaktion wie Order-Insert passieren.
5. Payment-Provider dürfen keine Order ohne Rollback-Pfad erzeugen.
6. Jeder Block endet mit TypeScript, Tests, Build und Git-Status.

## Aktueller nächster Block

Die frühere Ausbaufolge ist implementiert. Der aktuelle nächste Block ist Stabilisierung:

1. ✅ vollständige Test-DB-Infrastruktur und Fresh-Migration-Lauf (`npm run test:db`)
2. Price-/Inventory-/Checkout-/Order-Lifecycle-Integrationstests: aktiv; Produkt-Oversell,
   All-or-nothing, Cancel-Exactly-once, atomare Draft-Konvertierung sowie Return-/Refund-
   Mengen-, Budget- und Replay-Grenzen grün; übrige P0-Fälle offen
3. Payment-Provider fail-closed klassifizieren und abnehmen
4. Customer-Service-Autorisierung und sichere Suggestions verifizieren
5. Backup/Restore, Storage und kontrollierten End-to-End-Betrieb abnehmen
