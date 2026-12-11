# Medusa Storefront Variant UX — Phase 2

Stand: 2026-07-06

## Ziel

Kunden sollen Varianten direkt in der Web-Produktdetailseite und Telegram Mini-App auswählen können. Der Cart muss anschließend nicht nur `produkt_id`, sondern `produkt_id + variant_id` enthalten.

## Umfang

1. Public Product Query erweitert
   - aktive `product_variants` werden mit dem Produkt geladen
   - keine eigene Migration nötig

2. Web Storefront
   - Sidebar zeigt Variant Selector, wenn mehrere/aktive Varianten existieren
   - Preis, SKU, Bestand und CTA passen sich an gewählte Variante an
   - Add-to-cart schreibt `variant_id`, `variant_title`, `sku`

3. Telegram Mini-App
   - sichtbarer Variant Selector unter Produktpreis
   - Telegram MainButton nutzt gewählte Variante
   - Cart-Zeile erhält `variant_id`, `variant_title`, `sku`

## Regeln

- Legacy-Produkte ohne Varianten verhalten sich unverändert.
- Inaktive Varianten werden öffentlich nicht angeboten.
- `manage_inventory=true` und `allow_backorder=false`: Variant-Bestand begrenzt Kaufmenge.
- Variant-Preis/Währung überschreibt Produktpreis, wenn gesetzt.
- Product-Level Ausverkauft/Reserviert bleibt hart sperrend.

## Verifikation

```bash
npx tsc --noEmit
git diff --check
npm test
npm run build
```
