# Medusa Phase 9 – Payment Provider Abstraction

## Ziel

Phase 9 ergänzt eine provider-neutrale Payment-Schicht, damit Stripe, Telegram Payments, Kaspi, Bank Transfer, Vor-Ort-Zahlungen und manuelle Refunds nicht nur als verstreute Felder in `orders.payment_meta` liegen, sondern als einheitliche Payment Provider Records nachvollziehbar werden.

## Umfang

1. **Additives Schema**
   - Neue `payment_provider_records` speichern Payment-/Refund-Ereignisse provider-neutral.
   - Bestehende Order-Felder bleiben weiter kompatibel:
     - `payment_method`
     - `payment_status`
     - `payment_meta`
     - `stripe_payment_intent`
     - `kaspi_payment_id`
     - `payment_reference`

2. **Runtime-Anbindung**
   - `orderSetPaymentMethod()` schreibt einen `method_selected` Record.
   - `orderSetPaymentStatus()` schreibt einen `status_update` Record.
   - `refundRecordErzeugen()` schreibt einen `refund_recorded` Record.
   - Provider wird aus Payment Method und bekannten Meta-Keys abgeleitet.

3. **Admin UI / Timeline**
   - Order Detail zeigt Payment Provider Records separat.
   - Customer-Service-Timeline nimmt Payment Provider Events auf.

## Nicht-Ziele

- Keine automatische Stripe/Kaspi/Telegram-Refund-Auslösung.
- Keine Ablösung bestehender Webhooks.
- Keine destruktive Migration.

## Verifikation

- `npx tsc --noEmit`
- `git diff --check`
- `npm test`
- `npm run build`
