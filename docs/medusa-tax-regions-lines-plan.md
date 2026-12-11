# Medusa Phase 11 – Tax Regions / Tax Lines

## Ziel

Phase 11 ergänzt eine Medusa-nahe Tax-Schicht: Steuerbeträge sollen nicht nur als `orders.tax_total_cents` und `order_items.tax_amount_cents` existieren, sondern als nachvollziehbare Tax Lines mit Region, Rate, Scope und Bezug zur Order/Order-Position.

## Umfang

1. **Additives Schema**
   - Neue `tax_regions` für Länder-/Regionslogik.
   - Neue `order_tax_lines` für Order-Level Tax Summaries.
   - Neue `order_item_tax_lines` für Item-Level Tax Lines.

2. **Order Runtime**
   - `orderErstellen()` schreibt beim Checkout automatisch Tax Lines aus vorhandenen Item-Steuerdaten.
   - Legacy-Felder bleiben unverändert:
     - `orders.tax_total_cents`
     - `order_items.tax_rate`
     - `order_items.tax_amount_cents`
     - `order_items.tax_exempt`

3. **Admin UI**
   - Order Detail zeigt Tax Region, Order Tax Lines und Item Tax Lines.
   - Invoice-Kompatibilität bleibt erhalten, da bestehende Item-Felder nicht ersetzt werden.

## Nicht-Ziele

- Keine automatische internationale Steuerberechnung.
- Keine Änderung der aktuellen 12%-KZ-Default-Logik.
- Keine destruktive Migration bestehender Orders.

## Verifikation

- `npx tsc --noEmit`
- `git diff --check`
- `npm test`
- `npm run build`
