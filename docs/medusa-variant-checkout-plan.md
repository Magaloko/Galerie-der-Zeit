# Medusa Variant Checkout Block

Stand: 2026-07-06

## Ziel

GalerieDuTemps soll im Checkout nicht mehr nur Produkt-Zeilen kennen, sondern optional Medusa-nahe Varianten-Zeilen:

```text
Product -> Variant -> Price -> Inventory -> Cart/Order Line
```

Bestehende Produkt-Only-Flows bleiben gültig. `variant_id` ist optional und wird schrittweise zur primären Kauf-Einheit.

## Umfang dieses Blocks

1. Additive DB-Migration
   - `order_items.variant_id`
   - `draft_order_items.variant_id`
   - `product_variant_price_list_prices`
   - Indexe für Varianten-Checkout

2. Runtime
   - `/api/checkout` akzeptiert `variant_id` pro Item.
   - Variant muss aktiv sein und zum Produkt gehören.
   - Variant-Preis überschreibt Produktpreis, wenn gesetzt.
   - Variant-Inventory begrenzt `max_menge`/Checkout-Verfügbarkeit.
   - Product-Only-Fallback bleibt erhalten.

3. Orders / Draft Orders
   - `orderErstellen()` speichert `variant_id` auf `order_items`.
   - `draftOrderErstellen()` speichert `variant_id` auf `draft_order_items`.
   - `draftOrderZuOrder()` übernimmt `variant_id`.
   - Inventory Reservations speichern `variant_id` mit.

4. Pricing
   - `checkoutCommerceContext()` kann Variant Price-List Overrides anwenden.
   - Reihenfolge in diesem Block:
     1. Variant Price List Override
     2. Product Price List Override
     3. B2B Product Price
     4. Variant Base Price
     5. Product Base Price

5. Cart
   - `CartItem.variant_id` optional.
   - Merge-Key wird `produkt_id + variant_id`, damit zwei Varianten desselben Produkts getrennt bleiben.

## Nicht in diesem Block

- Vollständige PriceSet/Rule Engine.
- Variant-spezifische Stock Locations als eigene Tabelle.
- Storefront UI zur Varianten-Auswahl auf Produktdetailseite.
- Produkt-Only-Flows entfernen.

## Verifikation

```bash
npx tsc --noEmit
git diff --check
npm test
npm run build
```
