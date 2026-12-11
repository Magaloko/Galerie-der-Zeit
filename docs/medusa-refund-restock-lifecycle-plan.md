# Medusa Refund / Restock Lifecycle — Phase 5

Stand: 2026-07-06

## Ziel

Returns sollen nach der Phase-4-Foundation operativ weitergeführt werden:

```text
Return requested
  -> Return received
  -> optional Restock
  -> manual Refund Record
  -> Order/Payment Status aktualisieren
```

## Umfang Phase 5

1. Additive Schema-Erweiterung
   - Return Requests bekommen Empfangs-/Refund-/Restock-Zeitpunkte.
   - Neue `refund_records` speichern manuelle Refunds provider-neutral.
   - Neue `restock_records` speichern Inventory-Restock-Aktionen auditierbar.

2. Runtime
   - Return als received markieren.
   - Optional Restock zurück in `inventory_levels`, Legacy-Produktbestand und Variant-Bestand.
   - Refund Record erstellen, ohne Payment Provider automatisch auszulösen.
   - Order `payment_status='refunded'` und `status='refunded'` erst nach Refund-Abschluss setzen.

3. Admin UX
   - Return-Liste zeigt received/refunded/restocked Zeitpunkte.
   - Pro Return einfache Aktionen: received/restock und manual refund.

## Nicht in Phase 5

- Automatische Stripe/PayPal/Kaspi Refund API Calls.
- Exchange-Ersatzbestellung automatisch erzeugen.

## Verifikation

```bash
npx tsc --noEmit
git diff --check
npm test
npm run build
```
