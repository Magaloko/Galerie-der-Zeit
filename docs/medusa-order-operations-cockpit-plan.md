# Phase 14 — Order Operations Cockpit

## Ziel

Eine operative Admin-Ansicht für Commerce-/Order-Arbeitsschlangen: offene Zahlungen, fehlende Fulfillments, fehlende Tracking-Daten, offene Webhooks, Payment-Fehler sowie offene Returns/Claims/Exchanges.

## Prinzipien

- Additiv und read-only: keine Änderung an Checkout-, Payment-, Fulfillment- oder Return-Logik.
- Bestehende Medusa-nahe Tabellen aus Phasen 8–13 werden gebündelt.
- Admins erhalten eine priorisierte Arbeitsliste statt nur einzelner Detailseiten.
- Legacy-Order-Felder bleiben Quelle der Wahrheit und werden mit neuen Provider-/Lifecycle-Tabellen angereichert.

## Datenmodell

Neue View `sebo.order_operations_cockpit` als operative Projektion über:

- `orders`
- `sales_channels`
- `shipping_options`
- `fulfillments`
- `webhook_events`
- `payment_provider_records`
- `return_requests`
- `refund_records`
- `restock_records`
- `exchange_requests`
- `claim_requests`

Queues:

- `payment`
- `fulfillment`
- `tracking`
- `webhook`
- `return`
- `refund`
- `restock`
- `exchange`
- `claim`

## Runtime

Neuer Query-Layer `src/lib/db/order-operations.ts`:

- `orderOperationsSummary()`
- `orderOperationsListe()`

Filter:

- Queue
- Severity
- Status
- Suche

## Admin UI

Neue Route:

```text
/admin/commerce/operations
```

Die Seite zeigt KPIs, Filter und eine priorisierte Tabelle mit Order-Link, Queue, Status, Betrag, Fälligkeit und Handlungshinweis.

## Verifikation

- `npx tsc --noEmit`
- `git diff --check`
- `npm test`
- `npm run build`
