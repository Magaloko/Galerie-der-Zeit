# Medusa Phase 13 – Commerce Event Observability

## Ziel

Phase 13 bündelt Checkout-, Payment-, Fulfillment-, Refund-, Promotion-, Tax-, Webhook- und Audit-Ereignisse in einer zentralen Admin-Observability-Ansicht. Support und Betrieb sollen schneller erkennen, was bei einer Order passiert ist, welche Provider-Events offen/fehlgeschlagen sind und wo kritische Commerce-Events auftreten.

## Umfang

1. **Additives Schema**
   - `commerce_event_stream` als read-only View über bestehende Commerce-Event-Quellen.
   - Keine neue aktive Pipeline, keine Änderung an Checkout/Payment/Fulfillment.

2. **Runtime Queries**
   - Summary für Event-Health:
     - Events letzte 24h / 7 Tage
     - Warn/Critical Counts
     - offene Webhooks
     - fehlgeschlagene Payment Events
   - Filterbare Event-Liste nach Kind, Severity, Status und Freitext.

3. **Admin UI**
   - Neue Seite `/admin/commerce/events` und App-Spiegelung über bestehende Module-Base.
   - Link vom Commerce Dashboard.
   - Tabellenansicht mit Order-Link, Provider, Status, Severity, Betrag und Zeit.

## Nicht-Ziele

- Keine Live-Alerts/Cron-Jobs.
- Keine Änderung der Event-Producer.
- Keine Verarbeitung oder Replay von Webhooks.
- Keine Secrets oder Payload-Dumps in der UI.

## Verifikation

- `npx tsc --noEmit`
- `git diff --check`
- `npm test`
- `npm run build`
