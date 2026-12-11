# Medusa Phase 8 – Promotions / Adjustments

## Ziel

Phase 8 ergänzt die bestehende Coupon-Logik um Medusa-nahe Adjustment Lines. Discounts werden damit nicht nur als summarisches `rabatt_cents` an Order/Items gespeichert, sondern zusätzlich auditierbar als Promotion-/Adjustment-Datensätze nachvollziehbar.

## Umfang

1. **Additives Schema**
   - Neue `order_adjustments` für orderweite Discounts/Promotions.
   - Neue `order_item_adjustments` für itembezogene Discount-Verteilung.
   - Bestehende `coupons`, `orders` und `order_items` bleiben kompatibel.

2. **Runtime-Anbindung**
   - `orderErstellen()` schreibt bei Coupon-/Rabattdaten automatisch Adjustment Lines.
   - Orderweite Coupon-Rabatte werden als `promotion` gespeichert.
   - Item-Rabatte werden als `item_discount` gespeichert.
   - Idempotenz über eindeutige Keys pro Order/Item/Source.

3. **Admin-Anzeige**
   - Order Detail zeigt Promotions/Adjustments separat an.
   - Customer-Service-Timeline bleibt nutzbar und kann Adjustment Events aufnehmen.

## Nicht-Ziele

- Kein Ersatz der bestehenden Coupon-Validierung.
- Keine destruktive Migration.
- Keine neue Coupon-Engine mit komplexen Regeln in dieser Phase.

## Verifikation

- `npx tsc --noEmit`
- `git diff --check`
- `npm test`
- `npm run build`
