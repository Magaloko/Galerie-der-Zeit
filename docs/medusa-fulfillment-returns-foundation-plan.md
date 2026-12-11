# Medusa Fulfillment / Returns Foundation — Phase 4

Stand: 2026-07-06

## Ziel

Nach Checkout und Inventory Reservation soll der Bestell-Lifecycle Medusa-näher werden:

```text
Order paid
  -> Fulfillment erzeugen
  -> aktive Reservations finalisieren
  -> Tracking/Provider speichern
  -> Returns/Exchanges/Claims als eigene Objekte starten
```

## Umfang Phase 4

1. Additive Schema-Basis
   - `fulfillments`
   - `fulfillment_items`
   - `return_requests`
   - `return_request_items`
   - `exchange_requests`
   - `claim_requests`

2. Runtime
   - Admin kann Fulfillment aus einer Order erzeugen.
   - Fulfillment übernimmt aktive `inventory_reservations`.
   - Inventory wird von `reserved` auf endgültig fulfilled umgebucht.
   - Order bekommt `status='fulfilled'`, Tracking, `versendet_am`.

3. Returns Foundation
   - Admin kann Return Request erfassen.
   - Return ist zunächst ein eigenes Lifecycle-Objekt und verändert Inventory noch nicht automatisch.
   - Damit bleibt Refund/Restock bewusst getrennt und sicher.

4. Admin UX
   - Bestell-Detail zeigt Fulfillment- und Return-Status.
   - Editor bekommt einfache Aktionen für Fulfillment und Return Request.

## Nicht in Phase 4

- Automatische Payment-Refunds über Stripe/PayPal/Kaspi.
- Exchange-Neubestellung automatisch erzeugen.
- Claim-Foto-/Dokumentenworkflow.
- Multi-Package Split Fulfillment pro Teilmenge. Phase 4 erfüllt alle aktuell aktiven Reservations einer Order.

## Verifikation

```bash
npx tsc --noEmit
git diff --check
npm test
npm run build
```
