# Medusa Telegram Commerce Checkout — Phase 1

Stand: 2026-07-06

## Ziel

Telegram Checkout darf nicht mehr neben dem neuen Web-Checkout als Legacy-Pfad laufen. Er soll denselben Medusa-nahen Runtime-Kern nutzen:

```text
Telegram Cart
  -> sales_channel = telegram
  -> variant/product validation
  -> checkoutCommerceContext()
  -> variant/product price override
  -> inventory availability
  -> Telegram payment session
  -> successful_payment
  -> orderErstellen()
```

## Warum Payment Session?

Telegram `invoice_payload` ist auf 128 Bytes begrenzt. Produkt- und Variantenlisten passen dort nicht zuverlässig hinein. Deshalb speichern wir den vollständigen serverseitigen Checkout-Snapshot in einer DB-Session und senden an Telegram nur:

```json
{ "sid": "uuid" }
```

## Umfang dieses Blocks

1. Additive Migration
   - `telegram_checkout_sessions`
   - Status: `pending`, `paid`, `expired`, `failed`
   - speichert Customer, Chat, Währung, Total, Items, Order-Input, Commerce Context

2. `/api/telegram/checkout`
   - akzeptiert `variant_id` optional
   - ignoriert Client-Preise weiter
   - nutzt `checkoutCommerceContext({ sales_channel_handle: 'telegram' })`
   - wendet Variant/Product Price Overrides an
   - rechnet Versand über Commerce Context
   - erstellt Telegram Checkout Session
   - sendet Invoice mit Payload `{sid}`

3. Payment Validation
   - unterstützt Legacy-Payload `{cid, items}` vorerst weiter
   - unterstützt neue Session-Payload `{sid}`
   - pre_checkout validiert Session gegen Customer, Chat, Currency, Total, Status

4. `handleSuccessfulPayment`
   - nutzt neue Session, wenn Payload `{sid}` ist
   - erstellt Order aus `order_input` Snapshot
   - setzt Commerce Context, Payment Method/Status
   - markiert Session als `paid`
   - Legacy-Payload bleibt Fallback

## Nicht in diesem Block

- Storefront/TG Produktdetail Variant Selector
- Fulfillment
- Promotion Adjustments
- echte Medusa Payment Session API

## Verifikation

```bash
npx tsc --noEmit
git diff --check
npm test
npm run build
```
