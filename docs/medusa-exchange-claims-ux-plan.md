# Medusa Phase 6 – Exchange / Claims UX

## Ziel

Phase 6 macht die in Phase 4 angelegten Exchange- und Claim-Tabellen operativ nutzbar. Ziel ist kein vollautomatischer Ersatzversand- oder Payment-Provider-Flow, sondern ein sicherer, auditierbarer Admin-Lifecycle im Medusa-Stil.

## Umfang

1. **Exchange Requests**
   - Admin kann einen Exchange Request zur Order erfassen.
   - Erfasst werden Grund, gewünschter Ersatz und optionale Trackingdaten.
   - Status-Lifecycle: `requested -> approved -> shipped -> completed` oder `rejected/cancelled`.
   - Trackingdaten werden provider-neutral gespeichert.

2. **Claim Requests**
   - Admin kann Reklamationen/Claims zur Order erfassen.
   - Erfasst werden Claim Type, Beschreibung, Resolution-Text und optionaler Ausgleichsbetrag.
   - Status-Lifecycle: `open -> reviewing -> accepted/rejected -> closed`.
   - Akzeptierte Claims bleiben provider-neutral; Refunds laufen weiterhin über Phase-5-Refund Records.

3. **Admin UI**
   - Order Detail zeigt Exchanges und Claims neben Fulfillment/Returns.
   - Editor bietet Formulare zum Erstellen und Fortschreiben von Exchanges/Claims.

4. **Sicherheit / Idempotenz**
   - Keine automatische Auszahlung und kein automatischer Provider-Versand.
   - Statusübergänge sind explizit und auditierbar.
   - Additive Migration ohne destruktive Änderungen.

## Nicht-Ziele

- Keine direkte Stripe/Kaspi/Telegram-Refund-Auslösung.
- Kein automatisches Erzeugen einer Ersatz-Order.
- Kein destruktives Schema-Refactoring.

## Verifikation

- `npx tsc --noEmit`
- `git diff --check`
- `npm test`
- `npm run build`
