# Spec: Plattform-Betriebs- und Analyse-System

**Author:** Codex
**Date:** 2026-06-24
**Status:** Approved
**Reviewers:** Mo
**Related specs:** `2026-06-03-operator-modul-aktivierung-design.md`, `2026-06-19-sourcing-candidates-design.md`

## Context

Galerie du Temps besitzt bereits viele produktive Module: Shop, Operator-App,
Produktverwaltung, Bestellungen, Kunden, Leads, Affiliate, Newsletter, Loyalty,
Sourcing und Dashboards. Der aktuelle Engpass ist nicht fehlende Funktionalität,
sondern operative Schärfe: zu viele sichtbare Module, uneinheitliche Artikelpflege
und noch kein durchgängiges Messsystem von Artikelinteresse bis Rohertrag.

Im Projektstand ist explizit vermerkt, dass 81 Produktentwürfe Fotos und Freigabe
benötigen. Gleichzeitig existieren bereits Bausteine für Modulaktivierung,
Produktentwürfe, Sourcing-Kandidaten, CRM-Events, Affiliate-Tracking, Orders,
Statistiken und Dashboard-Action-Items. Diese Spec bündelt diese vorhandenen
Bausteine zu einem wiederholbaren Betriebssystem: Was muss gepflegt werden, was
wird gemessen, welche Auswertungen steuern Einkauf, Preis, Veröffentlichung und
Marketing.

Das primäre Ziel ist ein kleines, geldnahes Kernsystem. Es priorisiert
Verkaufsbereitschaft, Nachfrage, Marge, Lagerdauer und operative To-dos vor
weiteren Content-, Kampagnen- oder Bonusfunktionen.

## Functional Requirements

- FR-1: The system MUST define a core module set for daily operation:
  products, categories, orders, customers, contact/leads, statistics,
  price analysis/sourcing and settings.
- FR-2: The system SHOULD classify all other operator modules as optional until
  they have a direct weekly decision rule tied to sales, margin, demand or
  customer follow-up.
- FR-3: The system MUST define a product publication checklist that separates
  "draft", "ready for review", "published", "reserved", "sold" and "archived"
  states.
- FR-4: The system MUST require a minimum product data set before publication:
  name, category, price, currency, stock, condition, at least one usable image,
  short description, visibility state and tax status.
- FR-5: The system SHOULD require the profit data set before regular publication:
  purchase price, source or sourcing candidate, acquisition date, acquisition
  cost, target margin, minimum price and pricing rationale.
- FR-6: The system SHOULD calculate a product readiness score with data,
  media, pricing and SEO components.
- FR-7: The system MUST define a tracking taxonomy using lowercase snake_case
  event names in `object_action` format.
- FR-8: The system MUST track the minimum commercial funnel: product viewed,
  product contact clicked, wishlist added, cart item added, checkout started,
  checkout completed, lead submitted, order paid and order fulfilled.
- FR-9: The system MUST include product, customer/session, channel, campaign and
  monetary parameters where applicable.
- FR-10: The system MUST respect privacy consent for non-essential analytics and
  MUST NOT store raw IP addresses in analytics events.
- FR-11: The system MUST define dashboard layers for executive, product health,
  inventory/profit and weekly actions.
- FR-12: The system MUST define weekly operating outputs: products to publish,
  products to improve, prices to change, sourcing decisions and marketing actions.
- FR-13: The system SHOULD use existing database sources first: products,
  product images, orders/order_items, contact requests, leads, wishlist,
  CRM events, affiliate clicks/attributions, sourcing candidates and dashboard
  helper queries.
- FR-14: The system MUST NOT introduce new public customer-facing features as
  part of this work unless required to capture a defined event or protect
  publication quality.

## Non-Functional Requirements

- NFR-P1: Dashboard queries for weekly operational views SHOULD complete in
  less than 800 ms p95 on current production-scale data.
- NFR-P2: Publication-readiness checks MUST avoid N+1 product image queries for
  list views.
- NFR-S1: Admin/operator-only analytics and product-quality views MUST require
  existing admin authorization.
- NFR-S2: Analytics payloads MUST be validated server-side and reject unknown
  event names once the taxonomy is enforced.
- NFR-S3: Tracking MUST NOT include raw IP address, raw user agent or free-form
  PII beyond already authenticated customer references.
- NFR-R1: Tracking failures MUST NOT block checkout, product pages, contact
  forms or order status changes.
- NFR-R2: Weekly reports MUST be reproducible from stored database facts, not
  from ephemeral browser-only state.
- NFR-A1: Any new operator UI produced from this spec MUST remain keyboard
  operable and use existing App design-system tokens.

## Acceptance Criteria

### AC-1: Core modules are identified (FR-1, FR-2)
Given the operator module registry contains all `/app` modules
When the operating plan is reviewed
Then each module is classified as core, optional or deferred
And each optional/deferred module has a reason tied to operating focus.

### AC-2: Product publication checklist exists (FR-3, FR-4, FR-5)
Given an admin reviews a product draft
When they evaluate readiness
Then the checklist identifies missing minimum publication fields
And separately identifies missing profit fields.

### AC-3: Drafts cannot be treated as ready by price alone (FR-3, FR-4)
Given a draft product has a positive price but lacks category or image
When readiness is calculated
Then it is not classified as ready for publication.

### AC-4: Product readiness score is explainable (FR-6)
Given a product has partial data
When the readiness score is calculated
Then the response includes component scores for data, media, pricing and SEO
And includes a list of missing fields.

### AC-5: Tracking taxonomy is constrained (FR-7, FR-8, NFR-S2)
Given a client submits an analytics event
When the event name is not in the approved taxonomy
Then the server rejects it with a validation error
And no CRM event row is written.

### AC-6: Commercial events carry usable parameters (FR-9)
Given a product-related event is accepted
When it is stored
Then it includes product identifier, channel and session or customer reference
where available
And monetary events include value and currency.

### AC-7: Privacy guardrails are preserved (FR-10, NFR-S3)
Given an analytics event is logged
When the stored payload is inspected
Then it does not contain raw IP address or raw user agent
And it only contains customer identity when the user is authenticated.

### AC-8: Dashboards support weekly decisions (FR-11, FR-12)
Given the weekly operating dashboard is loaded
When current data contains drafts, stale products or sales
Then it shows products to publish, products to improve, prices to review,
sourcing follow-ups and recent revenue/margin signals.

### AC-9: Existing sources are reused first (FR-13)
Given an implementation task needs product, order or lead data
When an existing query/helper already exposes that data
Then the implementation uses or extends that helper rather than duplicating
unrelated query logic.

### AC-10: Tracking does not break commerce (NFR-R1)
Given the analytics event sink is unavailable
When a customer views a product, submits contact, checks out or pays
Then the primary user action still completes
And the tracking failure is logged server-side.

### AC-11: No unrelated public features are introduced (FR-14)
Given an implementation task is derived from this spec
When the code diff is reviewed
Then it contains no new public customer-facing feature unless the feature is
required by an accepted tracking event or publication-quality requirement.

## Edge Cases and Error Scenarios

- EC-1: Product has legacy image URL but no `produktbilder` row -> media score
  counts the legacy main image but flags missing gallery depth.
- EC-2: Product has mixed or missing currency -> pricing readiness fails until
  a supported currency is set.
- EC-3: Product has purchase price greater than selling price -> profit score
  fails and marks price review as critical.
- EC-4: Category-specific required attributes are missing -> readiness includes
  the existing dynamic attribute errors.
- EC-5: Analytics event contains unknown keys -> unknown keys are ignored or
  rejected according to the final API implementation, but raw PII is never stored.
- EC-6: Consent for statistics is denied -> non-essential browser analytics is
  not sent; server-side order facts still support revenue reporting.
- EC-7: Database write for tracking fails -> customer action is not blocked.
- EC-8: Affiliate click attribution is absent -> funnel reporting uses direct or
  unknown channel rather than dropping the event.
- EC-9: Draft batch contains more than 200 products -> batch readiness actions
  are paginated or capped using existing bulk limits.

## API Contracts

### Existing Event Endpoint

`POST /api/crm/track`

```ts
interface TrackEventRequest {
  typ: TrackingEventName;
  daten?: TrackingEventPayload;
}

type TrackingEventName =
  | "product_viewed"
  | "product_contact_clicked"
  | "product_favorited"
  | "cart_item_added"
  | "checkout_started"
  | "checkout_completed"
  | "checkout_failed"
  | "lead_submitted"
  | "newsletter_subscribed"
  | "search_performed"
  | "category_viewed"
  | "affiliate_click_received"
  | "order_paid"
  | "order_fulfilled";

interface TrackingEventPayload {
  product_id?: string;
  category_id?: number;
  order_id?: string;
  value?: number;
  currency?: "KZT" | "EUR" | "USD" | "RUB";
  channel?: "shop" | "telegram" | "admin" | "affiliate";
  source?: string;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  referral_code?: string;
  session_id?: string;
}

interface TrackEventResponse {
  ok: true;
}

interface TrackEventError {
  error: string;
}
```

### Planned Product Readiness Helper

N/A as public HTTP endpoint. The preferred first implementation is a server-side
helper used by operator pages and tests.

```ts
interface ProductReadiness {
  product_id: string;
  status: "draft" | "ready_for_review" | "published" | "reserved" | "sold" | "archived";
  score: number;
  components: {
    data: number;
    media: number;
    pricing: number;
    seo: number;
  };
  missing_required: string[];
  missing_profit: string[];
  critical: string[];
}
```

## Data Models

### Existing Product Inputs

| Field | Type | Required for Publication | Required for Profit Analysis |
|---|---|---:|---:|
| `name` | string | yes | yes |
| `kategorie_id` | number | yes | yes |
| `preis` | number | yes | yes |
| `waehrung` | enum | yes | yes |
| `einkaufspreis` | number | no | yes |
| `lagerbestand` | integer | yes | yes |
| `zustand` | enum | yes | yes |
| `beschreibung` / `kurzbeschreibung` | string | yes | no |
| `material` | string | recommended | recommended |
| `herkunft` | string | recommended | recommended |
| `era` | string | recommended | recommended |
| `abmessungen` | json | category-dependent | no |
| `tax_exempt` | boolean | yes | yes |
| `aktiv` / `b2c_mode` | boolean/enum | yes | yes |
| `hauptbild_url` / `produktbilder` | image refs | yes | no |
| `seo_titel` / `seo_beschreibung` | string | recommended | no |
| `meta.attribute` | json | category-dependent | no |

### Existing Facts for Analytics

| Entity | Source | Purpose |
|---|---|---|
| Products | `sebo.produkte` | inventory, pricing, status, readiness |
| Product images | `sebo.produktbilder` | media completeness |
| Orders | `sebo.orders` | revenue, payment status, fulfillment |
| Order items | `sebo.order_items` | item-level revenue and tax |
| Wishlist | `sebo.wunschliste` | demand signal |
| CRM events | `sebo.crm_events` via `eventLoggen` | behavior funnel |
| Leads/contact | `sebo.leads`, `sebo.kontaktanfragen` | inquiry demand |
| Affiliate clicks | `sebo.affiliate_klicks` | acquisition/referral |
| Sourcing candidates | `sebo.sourcing_candidates` | buying pipeline and margin planning |

## Out of Scope

- OS-1: Full GA4/GTM setup is out of scope for the first implementation pass;
  this spec only defines the taxonomy and consent-safe internal tracking base.
- OS-2: Public redesign, new landing pages and journal expansion are out of
  scope until core product data and reporting are reliable.
- OS-3: New payment providers are out of scope; revenue reporting uses existing
  order/payment facts.
- OS-4: Automated scraping for sourcing is out of scope; current sourcing remains
  manual link capture and calculation.
- OS-5: Broad CRM automation and drip campaigns are out of scope until lead,
  contact and order events are reliably tracked.
- OS-6: Renaming legacy `_eur` fields is out of scope due to existing project
  risk note and migration blast radius.
