# Medusa Admin Variant Pricing & Inventory — Phase 3

Stand: 2026-07-06

## Ziel

Die neue Variant-Runtime soll im Admin bedienbar werden:

```text
Variant Base Price / Currency / Inventory
Variant Price List Overrides
```

## Umfang

1. Product Model Admin
   - bestehende Variant-Liste zeigt SKU, Base Price, Inventory, Flags
   - Inline-Update für Base Price, Currency, Inventory, Aktiv, Manage Inventory, Backorder

2. Commerce Admin
   - Price Lists zeigen Product- und Variant-Override-Zählung
   - neues Formular für Variant Price List Override
   - Liste der letzten Variant Overrides mit Price List, Variant, Produkt, Amount

3. Backend
   - additive DB-Helper, keine Migration nötig
   - `product_variant_price_list_prices` wird per Upsert gepflegt
   - Admin Actions mit Zod-Validierung und Revalidate

## Nicht in diesem Block

- Voller Medusa PriceSet/PriceRule-Engine-Umbau
- Multi-Location Variant Inventory
- Fulfillment/Returns

## Verifikation

```bash
npx tsc --noEmit
git diff --check
npm test
npm run build
```
