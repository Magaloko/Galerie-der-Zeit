# Medusa Phase 12 – Commerce Foundation Settings / Seed UI

## Ziel

Phase 12 macht die bisher entstandene Medusa-nahe Commerce Foundation zentral sichtbar und sicher initialisierbar: Sales Channels, Stock Locations, Delivery Profiles, Shipping Options, Tax Regions und Payment Provider Defaults sollen nicht mehr nur verstreut in Migrationen/Einzelformen stecken.

## Umfang

1. **Additives Schema**
   - `commerce_foundation_settings` als Key/Value-Registry für Default-Handles.
   - `payment_provider_configs` für provider-neutrale Zahlungsanbieter-Konfiguration.

2. **Seed Runtime**
   - Idempotenter Admin-Seed für Standardwerte:
     - website/admin/telegram Sales Channels
     - default Stock Location
     - default Delivery Profile
     - Standard Shipping Option
     - KZ VAT Tax Region
     - manual/stripe/telegram/kaspi Payment Provider Configs
     - Foundation Default Handles

3. **Admin UI**
   - Commerce Dashboard bekommt Foundation-Panel mit Readiness/Counts.
   - Seed-Button ist explizit im Admin-Kontext und idempotent.
   - Listen für Stock Locations, Tax Regions, Payment Providers und Default Settings.

## Nicht-Ziele

- Kein Live-Deploy.
- Keine Secrets im UI speichern.
- Keine Änderung der Checkout-Logik über Default-Handles hinaus.
- Keine destruktive Migration bestehender Daten.

## Verifikation

- `npx tsc --noEmit`
- `git diff --check`
- `npm test`
- `npm run build`
