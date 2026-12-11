# Medusa Phase 10 – Shipping Options / Delivery Profiles

## Ziel

Phase 10 vertieft die bestehende Shipping-Option-Schicht um Medusa-nahe Delivery Profiles und Provider-Metadaten. Versandkosten, Fulfillment Provider, Tracking-Anforderungen und Profilbindung sollen nicht nur als freie `provider`-/`versandart`-Strings an Order/Fulfillment hängen, sondern als nachvollziehbarer Commerce-Kontext.

## Umfang

1. **Additives Schema**
   - Neue `delivery_profiles` gruppieren Shipping Options nach Versand-/Fulfillment-Strategie.
   - `shipping_options` bekommen optionale Profilbindung, Fulfillment Provider, Service Level und Tracking-Requirement.
   - `fulfillments` bekommen optionale `shipping_option_id`, `delivery_profile_id`, `service_level`.

2. **Checkout Context**
   - `checkoutCommerceContext()` lädt Delivery Profile und Provider-Metadaten der gewählten Shipping Option.
   - Web/Telegram Checkout speichern weiterhin `shipping_option_id` auf Order; der Kontext ist ab Phase 10 reicher.

3. **Fulfillment Runtime**
   - `fulfillmentErzeugen()` übernimmt Shipping Context der Order automatisch, wenn vorhanden.
   - Provider-Fallback kommt aus `shipping_options.fulfillment_provider`, danach `shipping_options.provider`, danach Admin-Eingabe/manual.

4. **Admin UI**
   - Commerce Dashboard zeigt Delivery Profiles und Shipping Option Details.
   - Order Detail zeigt Shipping / Delivery Context separat.

## Nicht-Ziele

- Keine automatische Carrier-API-Anbindung.
- Kein Live-Label-Kauf.
- Keine destruktiven Änderungen an bestehenden Orders.

## Verifikation

- `npx tsc --noEmit`
- `git diff --check`
- `npm test`
- `npm run build`
