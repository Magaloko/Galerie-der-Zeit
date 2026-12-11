# BorzSport Admin Analyse (Login-basiert)

Stand: 2026-07-06

> **Historische Referenz, Status 2026-07-13:** Die Analyse war Grundlage des
> nativen Commerce-Ausbaus bis `2fed7248`. Sie ist keine aktuelle Restarbeitsliste.
> Verbindliche Reife, Tests und Blocker stehen in
> `docs/COMMERCE_IMPLEMENTATION_MATRIX.md`.

## Systemtyp

BorzSport läuft auf **Medusa Admin** mit einer kleinen Custom-Erweiterung.

## Sichtbare Hauptmodule

- Orders
- Drafts
- Products
- Inventory
- Customers
- Promotions
- Price Lists
- Settings
- Extension: BorzSport

## Custom BorzSport Extension

### Route

- Admin-Route: `/app/borzsport`
- API: `/admin/borzsport/metrics`

### Payload von `/admin/borzsport/metrics`

```json
{
  "views": [],
  "inquiries": [],
  "summary": {
    "total_views": 0,
    "tracked_products": 0,
    "open_inquiries": 0
  }
}
```

Die UI rendert Karten für:

- Aufrufe gesamt
- Getrackte Produkte
- Neue Anfragen
- Tabelle Produktaufrufe
- Tabelle Anfragen

Aktuell wirft die BorzSport-Extension im Browser einen Render-Error, vermutlich weil die Custom-Page nicht sauber mit Empty-State/Loader-State umgeht. Die API antwortet aber korrekt mit `200`.

## Produktdatenmodell BorzSport

Sample: 62 Produkte, alle als Medusa-Produkte mit Varianten.

Typisches Produkt:

- `title`: deutscher Produktname
- `subtitle`: z.B. MMA/Wrestling
- `status`: `published`
- `external_id`: Alibaba-ID
- `handle`: slug inkl. Alibaba-ID
- `thumbnail`: Bild aus Asset-Host
- `categories`: z.B. MMA, Wrestling
- `options`: Size
- `variants`: S, M, L, XL, 2XL, 3XL, Custom
- `images`: 6–9 Bilder

### Wichtige Metadata

```json
{
  "borzsport": true,
  "alibaba_id": "1601569102940",
  "alibaba_url": "https://www.alibaba.com/...",
  "original_title": "...",
  "source_folder": "05-1601569102940-...",
  "image_count": 6,
  "cost_usd": 25,
  "sample_cost_usd": 30,
  "margin_percent": 150,
  "usd_to_eur": 0.874,
  "sale_price_eur": 54.99,
  "rounding": "up_to_5_x.99"
}
```

### Varianten

Varianten sind größenspezifisch. Beispiel:

```json
{
  "title": "S",
  "sku": "BZS-1601569102940-S",
  "manage_inventory": true,
  "allow_backorder": false,
  "metadata": {
    "size": "S",
    "cost_usd": 25,
    "margin_percent": 150,
    "sale_price_eur": 54.99,
    "sample_cost_usd": 30
  }
}
```

## Kategorien

- Shirts
- Sweatshirts
- Merch
- Pants
- Kids
- MMA
- Shorts
- Wrestling

## Inventory / Stock

- 1 Stock Location: `European Warehouse`, Adresse grob Wien/AT
- Inventory Items nutzen SKU, stocked/reserved quantity und location levels.
- Varianten haben `manage_inventory: true`.

## Store / Channels / Shipping

- Store `BorzSport`
- Währungen: EUR default, USD zusätzlich
- EUR ist tax-inclusive, USD nicht
- Sales Channels: 2 Default Channels
- Shipping Options:
  - Standard Shipping
  - Express Shipping
  - je 10 EUR/USD
- Fulfillment provider: manual
- Plugins: `@medusajs/draft-order`

## Was für GalerieDuTemps sinnvoll ist

### Direkt übernehmen / native portieren

1. Interne Beschaffungsdaten je Produkt
   - source URL
   - supplier/source name
   - EK
   - sample cost
   - currency conversion
   - margin
   - calculated target price
   - rounding rule
2. Product sourcing completeness in Produktliste
3. Dashboard KPIs für offene Beschaffungsdaten
4. Product metrics shape: views, inquiries, summary
5. Draft order concept: Lead/Anfrage → Entwurf → Bestellung
6. Stock/location concepts vereinfacht: Lagerort + Reservierung + Bestand

### Nicht 1:1 übernehmen

- Medusa UI selbst: GalerieDuTemps bleibt Host-Design.
- Variantenmodell komplett: GalerieDuTemps handelt überwiegend Einzelstücke. Varianten nur später für Sets/Größen nötig.
- Vollständige Medusa Promotions/Price Lists: nur als einfaches Kampagnen-/Coupon-System portieren.
- Doppelte Sales Channels: besser native GDT-Kanäle `website`, `telegram`, `instagram`, `b2b`.

## Bereits in GDT umgesetzt

1. `produkte.meta.sourcing` für interne Beschaffungsdaten.
2. Produkteditor-Sektion `Закупка и маржа`.
3. Sourcing-Filter und Sourcing-KPIs in Produktliste.
4. Sourcing-KPIs in Statistikseite.
5. BorzSport-style Produktmetriken:
   - Migration `080_product_metrics.sql`
   - Tabelle `sebo.product_views`
   - Tracking-API `/api/product-views`
   - Client-Tracker auf Produktdetailseiten
   - Admin-Statistikblock für Views, tracked products und offene Produktanfragen

## Offene nächste Entwicklungsblöcke

1. Draft order Flow für Lead → Bestellung.
2. Optional: Sourcing status workflow (`idea`, `contacted`, `ordered`, `received`, `rejected`).
3. Optional: Kanal-spezifische Attribution für Telegram/Instagram/WhatsApp Views.
