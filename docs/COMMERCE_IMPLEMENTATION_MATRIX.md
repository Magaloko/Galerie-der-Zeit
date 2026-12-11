# Commerce Implementation Matrix

Stand: 13. Juli 2026
Baseline-Commit/Live-Image: `2fed7248dbe3ca5d40e6fbb51d1be5bc67c38e28`
Live: https://galerie.apps.dadakaev.tech

## Statuslegende

- ✅ verifiziert: Implementierung und angegebener Nachweis vorhanden
- 🟡 teilweise: Code/Schema vorhanden, aber vollständige Betriebs- oder E2E-Abnahme fehlt
- ⚪ deaktiviert/geplant: bewusst nicht produktiv aktiv
- 🔴 blockiert: sicherheits- oder betriebsrelevanter Nachweis fehlt

Die Begriffe `Schema`, `Backend`, `UI`, `Config`, `Tests`, `Live-Smoke` und `Ops` sind getrennt zu bewerten. Ein vorhandener API-Handler ist nicht automatisch ein produktionsbereiter Provider.

## Katalog und Produktmodell

| Capability | Schema/Backend/UI | Tests/Live | Status | Restarbeit |
|---|---|---|---|---|
| Produkte und Kategorien | produktiv vorhanden | Shop/Admin live | ✅ | laufende Datenpflege |
| Brands und Collections | vorhanden | Build/Routen live | 🟡 | fachliche Admin-Abnahme |
| Produktoptionen/Varianten | Migration 084, Admin + Storefront | Build/schema verifiziert | 🟡 | DB-/Checkout-E2E |
| Variantenpreise | Migration 086/106, Runtime vorhanden | statischer Readiness-Check | 🟡 | Prioritäten und Währungen integrieren testen |
| Sourcing/Marge | `produkte.meta.sourcing`, Admin-KPIs | UI/Build vorhanden | 🟡 | fachliche Datenvollständigkeit |
| Product Views | Migration 080, `/api/product-views` | Schema vorhanden | 🟡 | echtes Tracking/KPI-Smoke |
| Produktbilder | Supabase Storage + Fallback | Prod-Konfiguration vorhanden | 🟡 | Admin-Upload + Persistenz-Smoke |

## Pricing, Promotions und Tax

| Capability | Schema/Backend/UI | Tests/Live | Status | Restarbeit |
|---|---|---|---|---|
| Produkt-/Varianten-Basispreis | vorhanden | bestehende Kaufpfade live | 🟡 | vollständige Price-Resolution-Tests |
| Price Lists | Migration 082/086 | Code und Admin vorhanden | 🟡 | Ablauf, Channel, Currency, Variant-Override testen |
| B2B-Preise | vorhanden | bestehende Unit-Tests teilweise | 🟡 | Kombinationspriorität testen |
| Coupons | produktiv vorhanden | Unit/DB-Suite gegen PostgreSQL 16 grün | ✅ | weitere Campaign-/Kombinationsfälle ergänzen |
| Promotion Campaigns | Migration 083 | Admin/Backend vorhanden | 🟡 | echte Campaign-Abnahme |
| Order-/Item-/Shipping-Adjustments | Migration 091 | Backend/UI vorhanden | 🟡 | Total-Reconciliation und Audit testen |
| Tax Regions/Tax Lines | Migration 094 | Snapshotmodell vorhanden | 🟡 | KZ-Regeln und Order-Snapshots E2E |
| Multi-Currency | KZT/EUR/USD/RUB, Mixed-Currency blockiert | Unit-/Build-Nachweis | 🟡 | Varianten-/Provider-E2E |

## Inventory und Draft Orders

| Capability | Schema/Backend/UI | Tests/Live | Status | Restarbeit |
|---|---|---|---|---|
| Stock Locations/Levels | Migration 081 | Schema/UI vorhanden | 🟡 | DB-Integrationstest |
| Channel→Stock Location | Migration 085 | Runtime vorhanden | 🟡 | mehrere Channels/Lager testen |
| Availability Resolution | Produkt-/Varianten-Fallback | statisch kompiliert | 🟡 | Legacy + Variantenfälle testen |
| Reservation bei Order | transaktional implementiert | Oversell-Race und All-or-nothing gegen PostgreSQL 16 grün | ✅ | Varianten-/Mehrlagerfälle ergänzen |
| Release bei Cancel | implementiert | sequenzieller Retry und parallele Stornierung Exactly-once grün | ✅ | Varianten-/Legacy-Fallbackfälle ergänzen |
| Finalisierung bei Fulfillment | implementiert | Fresh-Schema grün, neuer Lifecycle unvollständig | 🟡 | Exactly-once/Teilfulfillment gezielt testen |
| Legacy-Bestandssynchronisation | vorhanden | unvollständig verifiziert | 🟡 | Drift-/Rollback-Test |
| Draft Orders | Liste, Detail, Konvertierung | atomare Exactly-once-/Rollback-/Context-Integrationstests grün | 🟡 | UI-/Live-Abnahme |

## Cart und Checkout

| Capability | Schema/Backend/UI | Tests/Live | Status | Restarbeit |
|---|---|---|---|---|
| Web-Warenkorb | Client + serverseitiger Cart | bestehender Shop live | 🟡 | serverseitige Repricing-/Manipulationstests |
| Telegram Cart | Mini App vorhanden | live route/build | 🟡 | echter Telegram-Client-Smoke |
| Variant-ID im Cart | implementiert | Build vorhanden | 🟡 | Web/TG E2E |
| Sales-Channel-/Shipping-Context | implementiert | Schema vorhanden | 🟡 | Context-Kombinationen testen |
| Web Checkout | serverseitige Order-Erstellung | bestehender Flow live | 🟡 | Inventory-/Tax-/Rollback-E2E |
| Telegram Checkout Sessions | Migration 087 + Claim-Härtung 107 | 18 Validator- und 13 PostgreSQL-Integrationstests grün | 🟡 | Migration 107 anwenden; echten Provider-Smoke kontrolliert abnehmen |
| Draft→Order | gemeinsame Transaktion mit Draft-Row-Lock | Retry, Parallelrace, Rollback und Variant/Price-List/Shipping-Context gegen PostgreSQL 16 grün | ✅ | kontrollierte UI-Abnahme |

## Payments

| Methode | Implementierung | Prod-Config/Smoke | Status | Restarbeit |
|---|---|---|---|---|
| Kaspi | Checkout + Webhook vorhanden | Provider-Smoke nicht belegt | 🔴 | Signatur fail-closed, Idempotenz und Live/Sandbox-Smoke |
| Bank Transfer | Route/Flow vorhanden | operative Stammdaten prüfen | 🟡 | echte Order-/Admin-Abnahme |
| Vor Ort | Route/Flow vorhanden | operativ möglich | 🟡 | End-to-End-Abnahme |
| Anzahlung | teilweise vorbereitet | Provider-Smoke fehlt | 🔴 | klaren Provider/Lifecycle festlegen |
| Telegram Native Payments | implementiert, Validierungstests vorhanden | echter Provider-Smoke offen | 🟡 | Zahlung→Order→Webhook E2E |
| Stripe Card | Code vorhanden | Secrets nicht als Prod-Nachweis belegt | ⚪ | bis Konfiguration vollständig deaktiviert halten |
| Stripe Connect | Affiliate-Routen vorhanden | nicht abgenommen | ⚪ | nur bei realem Auszahlungsbedarf fertigstellen |
| PayPal | Stub/unvollständig | keine Produktionsabnahme | ⚪ | deaktivieren oder offizielle Sandbox-Integration |
| Crypto | Stub/unvollständig | keine Produktionsabnahme | ⚪ | deaktivieren oder signierte Provider-Integration |
| Payment Records | Migration 092 | providerneutral vorhanden | 🟡 | Webhook-/Reconciliation-Tests |

## Order Lifecycle und After-Sales

| Capability | Implementierung | Tests/Live | Status | Restarbeit |
|---|---|---|---|---|
| Order-Erstellung/Status | produktiv vorhanden | vollständige Suite 371/371 gegen isolierte Test-DB grün | ✅ | neue Varianten-/Context-Fälle ergänzen |
| Order Timeline | vereinheitlichte Events | UI/Backend vorhanden | 🟡 | Ordering/Redaction/Idempotenz testen |
| Fulfillment/Tracking | Migration 088–090 | Cockpit/UI vorhanden | 🔴 | partial/full/duplicate E2E |
| Returns | Order-Lock, Status-Eligibility, explizite Item-Teilmengen und operative Cancel-/Reject-Freigabe | Parallelrace, Restmengen und Refund-Plan-Cap gegen PostgreSQL 16 grün | ✅ | kontrollierte UI-/Live-Abnahme |
| Refund Records | Return-/Order-Budget, Receive-Gate, Operation-Key und global eindeutige Provider-Referenz | Parallelrace, referenziertes/referenzloses Replay, Conflict, Crash-Recovery und offener Cockpit-Restbetrag gegen PostgreSQL 16 grün; kein automatischer Provider-Refund | ✅ | Migrationen 108/109 und manuelle Provider-Abnahme nach Go |
| Restock | vorhanden | Deferred-Restock nach Vollrefund gegen PostgreSQL 16 grün | 🟡 | weitere Partial-/Variant-/Location-E2E |
| Exchanges | vorhanden | nicht E2E verifiziert | 🔴 | Preis-/Bestands-/Payment-Rollback |
| Claims | vorhanden | nicht E2E verifiziert | 🔴 | Status/Compensation/Audit testen |
| Operations Cockpit | `/admin/commerce/operations` | Route live/auth-gated | 🟡 | eingeloggte Prozessabnahme |
| Commerce Events | read-only Event Stream | Route live/auth-gated | 🟡 | Vollständigkeit/PII-Redaction testen |
| Provider Playbooks | interne Retry-/Resolution-Metadaten | Route vorhanden | 🟡 | operativen Runbook-Test durchführen |

## Customer Service

| Capability | Implementierung | Tests/Live | Status | Restarbeit |
|---|---|---|---|---|
| Cases/Inbox | Migration 099+ | Admin-Routen live | 🟡 | Auth-/Data-Scoping-Tests |
| Case Timeline/Notes | vorhanden | UI vorhanden | 🟡 | Lifecycle/Audit/Retry testen |
| SLA/Workload | Migration 102 | Dashboard vorhanden | 🟡 | Daten-/Grenzfalltest |
| Suggestions | Migration 103, manuelle Apply/Dismiss | Readiness statisch grün | 🟡 | beweisen, dass keine externe Side Effect automatisch läuft |
| Knowledge/Resolutions | Migration 104 | UI/Seed vorhanden | 🟡 | fachliche Inhalte/Querytests |
| Insights | Migration 105 | UI vorhanden | 🟡 | Aggregation/PII/Date-Range testen |
| Telegram-Drafts | explizite Admin-Freigabe | Versandpfad vorhanden | 🟡 | Auth/Idempotenz/realer Smoke |
| E-Mail-Drafts | manuelle Queue | kein automatischer Sender im Case-System | ⚪ | nur bei bewusster Integration aktivieren |
| WhatsApp | kein automatischer Versand | deaktiviert | ⚪ | Provider erst bei Bedarf integrieren |

## Betrieb und Compliance

| Capability | Nachweis | Status | Restarbeit |
|---|---|---|---|
| Coolify Deployment | Container `2fed7248` healthy | ✅ | Release-Runbook weiter anwenden |
| Supabase Transaction Pooler | Produktion auf `:6543` | ✅ | keine Session-Pooler-Rückkehr |
| Migration on Boot | Produktionskonfiguration aktiv | 🟡 | Parallel-Läufe verhindern/Logs prüfen |
| DB Health Check | Schema/Data/Stats Exit 0 nach exakter Baseline | ✅ | Fresh-DB-/Idempotenztest |
| App Health | `/api/health` 200 + DB OK | ✅ | Monitoring muss JSON-Feld prüfen |
| Infra Health | `/api/health/infra` public minimal | ✅ | Admin-Detail-Smoke |
| Supabase Storage | aktiv konfiguriert | 🟡 | Objekt-Upload/Read-Smoke |
| Filesystem Volume | `/app/public/uploads` gemountet | 🟡 | Persistenz über kontrollierten Redeploy |
| Produktionsbackup | Compose-Skripte nicht geeignet | 🔴 | Supabase-Dump und Restore-Test |
| Restore-Test | nicht nachgewiesen | 🔴 | isolierte Restore-DB + Checks |
| Redis | konfiguriert | 🟡 | Ausfallverhalten/Infra-Detail prüfen |
| Sentry | fail-closed, Schalter nicht als aktiv belegt | ⚪ | bewusst aktivieren oder deaktiviert dokumentieren |
| CSP | enforced | ✅ | Payment-/Telegram-Smokes bei Änderungen |
| Audit Log/PII | vorhanden | 🟡 | neue Commerce-Events auf Redaction prüfen |
| Emergency Shop Disable | fail-closed Pfad vorhanden | 🟡 | kontrollierten Dry-Smoke dokumentieren |
| Ziel-Domain/TLS | `galeriedutemps.kz` nicht auflösbar | 🔴 | DNS, TLS, Canonical, Auth-URLs, Sitemap |

## P0-Abnahmefolge

1. Erprobten Fresh-DB-/Test-DB-Lauf als reproduzierbaren CI-/Entwicklungsworkflow verstetigen.
2. Price/Inventory/Checkout/Order-Lifecycle/Cases testgetrieben vertiefen.
3. Payment-Provider fail-closed klassifizieren und härten.
4. Backup + Restore und Storage-Persistenz abnehmen.
5. Staging-E2E durchführen.
6. Nach Go Domain/TLS und kontrollierte Produktionstransaktion abnehmen.
