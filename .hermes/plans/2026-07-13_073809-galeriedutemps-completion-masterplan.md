# GalerieDuTemps Completion Masterplan

> **For Hermes:** Use autonomous-development, test-driven-development and requesting-code-review. Execute task-by-task on a feature branch. Do not deploy, merge or push to `main` without explicit user Go.

**Goal:** GalerieDuTemps vom aktuell live laufenden, aber ungleich abgesicherten Funktionsstand zu einem vollständig dokumentierten, getesteten und betrieblich abgenommenen Commerce-System führen.

**Architecture:** GalerieDuTemps bleibt die führende Next.js-16-/PostgreSQL-Anwendung. Der bereits nativ integrierte Medusa-/BorzSport-inspirierte Commerce-Kern wird nicht ersetzt, sondern systematisch stabilisiert, getestet und auf die tatsächlich benötigten Geschäftsprozesse reduziert. Bestehende öffentliche, Telegram-, Admin- und Operator-Flows bleiben kompatibel.

**Tech Stack:** Next.js 16.2.6, React 19, TypeScript, Vitest, PostgreSQL/Supabase Schema `sebo`, NextAuth v5, Coolify, Telegram Bot/Mini App, Brevo, Redis.

---

## 1. Verbindliche Definition von „fertig“

GalerieDuTemps gilt erst als fertig, wenn alle folgenden Bedingungen erfüllt sind:

- [ ] `PROJECT_STATE.md`, README und Betriebsdokumentation entsprechen dem echten Live-Stand.
- [ ] Der vollständige DB-Health-Check läuft ohne Absturz und ohne unerklärte Migration-Orphans/Drifts.
- [ ] Alle kritischen Commerce-Domänen besitzen automatisierte Verhaltens- und Integrationstests.
- [ ] Web- und Telegram-Checkout vertrauen ausschließlich serverseitig ermittelten Preisen, Steuern und Beständen.
- [ ] Inventory-Reservierung, Cancel, Fulfillment, Return, Refund und Restock sind transaktionssicher verifiziert.
- [ ] Payment-Anbieter sind entweder echt funktionsfähig oder vollständig deaktiviert und nicht als verfügbar dargestellt.
- [ ] Customer-Service-Cases, Suggestions und Kommunikationsaktionen sind auth-gated, auditierbar und fail-safe.
- [ ] Alle aktiven Admin-/Operator-/Telegram-/Public-Routen sind per Smoke-Test abgedeckt.
- [ ] Upload-Volume, Backups, Restore, Monitoring, Domain, TLS und Healthchecks sind betriebsseitig verifiziert.
- [ ] Produktdaten, Entwürfe und Go-live-Inhalte sind fachlich vollständig gepflegt.
- [ ] Ein dokumentierter Produktions-Abnahmelauf ist erfolgreich.
- [ ] Ein Rollback wurde dokumentiert und mindestens technisch trocken geprüft.

---

## 2. Sicherheits- und Arbeitsregeln

1. Identität vor jeder Session prüfen:
   ```bash
   git remote get-url origin
   node -e "console.log(require('./package.json').name)"
   ```
2. Arbeiten auf `stabilization/complete-galeriedutemps`, nicht direkt auf `main`.
3. Vor dem ersten Produktionsmerge Backup-Tag erstellen.
4. Keine destruktive Datenmigration. Nur additive oder explizit rückrollbare Änderungen.
5. Für jede Verhaltensänderung RED → GREEN → REFACTOR.
6. Nach jedem Arbeitspaket:
   ```bash
   npx tsc --noEmit
   npm test
   npm run lint -- --quiet
   npm run build
   git diff --check
   ```
7. Jeder Codeblock erhält unabhängiges Review vor Commit.
8. `PROJECT_STATE.md` und `SESSION_LOG.md` werden laufend aktualisiert.
9. Kein Deploy, Merge oder Push nach `main` ohne explizites Go.

---

# Phase 0: Kontrollierter Arbeitsstand

## Task 0.1: Arbeitsbranch und Rollback-Punkt

**Objective:** Einen sicheren, nachvollziehbaren Entwicklungsstand herstellen.

**Actions:**

```bash
git fetch origin --prune
git checkout main
git pull --ff-only origin main
git tag backup/before-completion-20260713
git checkout -b stabilization/complete-galeriedutemps
```

**Verification:**

```bash
git status --short --branch
git log -1 --oneline
git tag --list 'backup/before-completion-*'
```

## Task 0.2: Repository-Hooks aktivieren

**Objective:** Die dokumentierte `PROJECT_STATE.md`-Pflicht technisch wieder aktivieren.

```bash
git config core.hooksPath .githooks
git config core.hooksPath
```

Expected: `.githooks`.

## Task 0.3: Session-Handover einführen

**Files:**
- Create: `SESSION_LOG.md`
- Create: `scripts/session-snapshot.sh`
- Modify: `.gitignore` nur falls nötig

**Acceptance:** HEAD, Branch, Backup-Tag, offene Pakete, Produktionsstand und harte Regeln sind dokumentiert.

---

# Phase 1: Dokumentations- und Betriebswahrheit

## Task 1.1: `PROJECT_STATE.md` auf aktuellen Stand bringen

**Files:**
- Modify: `PROJECT_STATE.md`

**Required content:**

- Commits `fa90060..2fed724` thematisch zusammenfassen
- Migrationen `080–106`
- Product Metrics
- Medusa-native Commerce Foundation
- Variants, Inventory, Draft Orders, Pricing, Promotions
- Fulfillment, Returns, Refunds, Exchanges und Claims
- Commerce Observability und Operations
- Customer-Service-Cases, SLA, Suggestions, Resolution Library und Insights
- klar trennen: implementiert, getestet, live verifiziert, noch offen

## Task 1.2: README auf reale Infrastruktur aktualisieren

**Files:**
- Modify: `README.md`
- Create or Modify: `docs/OPERATIONS.md`

**Required corrections:**

- Coolify statt Hostinger-Handbetrieb
- Supabase Transaction Pooler statt lokaler Postgres-Annahme
- Traefik/Coolify-Routing statt Caddy als aktueller Standard
- Live-URL und Ziel-Domain
- Migration-, Backup-, Restore- und Health-Kommandos
- Upload-Volume
- reale aktive und deaktivierte Payment-Anbieter

## Task 1.3: Medusa-/BorzSport-Pläne konsolidieren

**Files:**
- Modify: `docs/medusa-full-migration-plan.md`
- Modify: `.hermes/plans/2026-07-06_070113-borzsport-full-system-integration.md`
- Create: `docs/COMMERCE_IMPLEMENTATION_MATRIX.md`

**Matrix columns:** Domain, geplant, Code vorhanden, Migration angewendet, Unit-Test, DB-Integrationstest, UI-Smoke, Produktionsabnahme, aktiv/deaktiviert.

---

# Phase 2: Datenbank- und Migrationshygiene

## Task 2.1: Crash des DB-Checkers reproduzieren

**Files:**
- Test: create `scripts/__tests__/db-check.test.ts` oder extrahierbare Helper-Tests unter `src/lib/__tests__/db-check.test.ts`
- Modify: `scripts/db-check.mjs`

**RED:** Test mit fehlgeschlagenem Sequence-Query muss einen kontrollierten Fehlerstatus statt `undefined.rows.length` erzeugen.

**GREEN:** `safeQuery`/Result-Handling vereinheitlichen.

**Acceptance:** `npm run db:check` beendet sich kontrolliert mit vollständigem Bericht.

## Task 2.2: Migration-Orphans klassifizieren

**Artifacts:**
- Create: `docs/MIGRATION_BASELINE_2026-07.md`

Für jeden Orphan dokumentieren:

- Ursprung
- tatsächliche Produktionswirkung
- ob Legacy-Datei rekonstruiert oder Tracking-Eintrag als historische Ausnahme markiert wird
- warum keine Produktionsdaten verändert werden

Keine Tracking-Zeile löschen, bevor Backup und Entscheidung dokumentiert sind.

## Task 2.3: SHA-Drifts baselinen

**Files:**
- Modify: `scripts/db-check.mjs`
- Create: `scripts/migration-baseline.json`
- Test: migration baseline tests

**Behavior:** Historisch bekannte Drifts werden explizit mit DB- und Repo-Hash dokumentiert; neue Drifts bleiben Fehler.

## Task 2.4: Migrationen `080–106` gegen frische DB prüfen

**Actions:**

1. temporäre PostgreSQL-Testdatenbank starten
2. alle Migrationen `000–106` in Reihenfolge anwenden
3. zweites Apply auf Idempotenz prüfen
4. Schema- und FK-Check ausführen
5. gezielt Views/Funktionen aus `096–105` abfragen

**Acceptance:** Fresh apply und zweiter Apply grün oder jede bewusst nicht-idempotente Migration dokumentiert und vom Runner geschützt.

---

# Phase 3: Testfundament für den neuen Commerce-Kern

## Task 3.1: Gemeinsame DB-Integrationstest-Infrastruktur

**Files:**
- Create: `src/lib/__tests__/helpers/commerce-db.ts`
- Modify: `vitest.config.ts`
- Modify: `TESTS.md`

**Capabilities:** Transaktion pro Test, deterministische Seeds, Cleanup, explizites Skip nur wenn Test-DB fehlt.

## Task 3.2: Product Variant und Price Resolution

**Files:**
- Test: `src/lib/__tests__/db-product-model.test.ts`
- Test: `src/lib/__tests__/db-medusa-pricing.test.ts`
- Inspect/Modify: `src/lib/db/product-model.ts`
- Inspect/Modify: `src/lib/db/medusa-commerce.ts`

**Required cases:**

- Variant Override vor Product Override
- Product Price List Fallback
- B2B-Regel
- Variant Base Price
- Product Base Price
- falsche/fehlende Währung
- abgelaufene Price List
- deaktivierter Sales Channel
- interne EK-/Margin-Daten nie öffentlich

## Task 3.3: Inventory und Reservations

**Files:**
- Test: `src/lib/__tests__/db-inventory-runtime.test.ts`
- Inspect/Modify: `src/lib/db/inventory.ts`
- Inspect/Modify: `src/lib/db/orders.ts`

**Required cases:**

- Reservierung und Order-Insert in einer Transaktion
- zwei parallele Käufer bei Bestand 1
- Cancel gibt Bestand exakt einmal frei
- Fulfillment finalisiert exakt einmal
- Retry ist idempotent
- Legacy-Produkt ohne Variante
- Variante mit eigenem Bestand
- kein negativer Bestand

## Task 3.4: Draft Orders

**Files:**
- Test: `src/lib/__tests__/db-draft-orders.test.ts`
- Inspect/Modify: `src/lib/db/draft-orders.ts`

**Required cases:** Sales Channel, Shipping Option, Price List, Customer, Variant, Adjustments und Währung bleiben beim Konvertieren erhalten.

## Task 3.5: Web Checkout

**Files:**
- Test: `src/app/api/checkout/__tests__/route.test.ts`
- Inspect/Modify: `src/app/api/checkout/route.ts`

**Required cases:**

- Client-Preis wird ignoriert
- Serverpreis und Währung werden ermittelt
- Mixed Currency blockiert
- inaktives Produkt blockiert
- fehlender Bestand blockiert
- Tax und Shipping serverseitig
- Coupon-/Promotion-Adjustments
- Tracking-Fehler blockiert Checkout nicht
- DB-Fehler rollt Reservierung zurück

## Task 3.6: Telegram Checkout

**Files:**
- Test: `src/app/api/telegram/checkout/__tests__/route.test.ts`
- Test: extend `src/lib/__tests__/telegram-payment-validation.test.ts`
- Inspect/Modify: `src/app/api/telegram/checkout/route.ts`
- Inspect/Modify: `src/lib/telegram/payment-handler.ts`

**Required cases:** Session-Binding, Customer-Binding, Payload, Preis, Währung, Bestand, Gesamtbetrag, Replay und Timeout.

---

# Phase 4: Order Lifecycle vollständig absichern

## Task 4.1: Order Timeline

**Test:** `src/lib/__tests__/db-order-timeline.test.ts`

Verify deterministic ordering, actor, event type, payload redaction and idempotency.

## Task 4.2: Fulfillment

**Test:** `src/lib/__tests__/db-fulfillment.test.ts`

Cases: partial, full, duplicate call, tracking, invalid quantity, cross-order item.

## Task 4.3: Returns und Claims

**Test:** `src/lib/__tests__/db-returns-claims.test.ts`

Cases: eligible item, already returned, quantity bounds, reason, audit event, authorization.

## Task 4.4: Refund und Restock

**Test:** `src/lib/__tests__/db-refund-restock.test.ts`

Cases: partial refund, full refund, duplicate provider webhook, restock yes/no, reservation state, currency/amount limits.

## Task 4.5: Exchanges

**Test:** `src/lib/__tests__/db-exchanges.test.ts`

Cases: return item + replacement variant, price difference, stock race, rollback on payment failure.

## Task 4.6: Adjustments, Shipping und Tax

**Tests:**
- `src/lib/__tests__/db-order-adjustments.test.ts`
- `src/lib/__tests__/db-order-shipping.test.ts`
- `src/lib/__tests__/db-order-tax.test.ts`

Verify totals reconcile exactly and are immutable/auditable after payment.

---

# Phase 5: Payment-Anbieter ehrlich fertigstellen

## Task 5.1: Provider-Entscheidungsmatrix

**File:** `docs/PAYMENT_PROVIDER_MATRIX.md`

For each: Kaspi, Bank, Vor Ort, Anzahlung, Stripe Card, Stripe Connect, PayPal, Crypto.

States: production, sandbox-only, implementation incomplete, disabled.

## Task 5.2: Unfertige Provider fail-closed deaktivieren

Bis echte Credentials und Sandbox-Abnahme vorhanden sind:

- kein Checkout-Button
- API liefert klaren kontrollierten Status
- keine Erfolgssimulation
- Admin zeigt „nicht konfiguriert“

## Task 5.3: GitHub-Issues #2, #3 und #11 Stripe

**Likely files:**
- `src/lib/payment/*`
- `src/app/api/affiliate/stripe/*`
- corresponding tests

Implement only with official Stripe SDK, idempotency keys, webhook verification and sandbox E2E.

## Task 5.4: PayPal Issue #5

Official REST SDK/API, create/capture lifecycle, webhook verification, idempotency, refund mapping, sandbox E2E.

## Task 5.5: Crypto/NowPayments Issue #4

Only if commercially required. Otherwise disable and close issue as intentionally deferred. If implemented: signed callbacks, amount/currency validation, expiry and reconciliation.

---

# Phase 6: Customer-Service-System absichern

## Task 6.1: Case Authorization und Tenant/Data Scoping

**Test:** `src/lib/__tests__/db-customer-service-cases-auth.test.ts`

Cases: admin only, customer cannot access another case, no raw internal DB error, PII redaction.

## Task 6.2: Case Lifecycle

**Test:** `src/lib/__tests__/db-customer-service-cases.test.ts`

Cases: create, assign, SLA, status transitions, close/reopen, duplicate event, audit trail.

## Task 6.3: Safe Suggestions

**Test:** `src/lib/__tests__/db-case-suggestions.test.ts`

Cases: suggestion never performs external side effect automatically, apply/dismiss idempotent, actor audit, stale suggestion rejected.

## Task 6.4: Communication Channels

**Tests:** Telegram draft approval, manual email queue, WhatsApp disabled unless provider exists, retry and duplicate protection.

## Task 6.5: Resolution Library und Insights

Tests for query correctness, empty state, date ranges, agent aggregation and no customer PII leakage.

---

# Phase 7: Security, Privacy und Observability

## Task 7.1: Auth-/Route-Matrix

Create `docs/ROUTE_SECURITY_MATRIX.md` by scanning all pages/routes.

Classify: public, customer, affiliate, admin, webhook-secret, cron-secret.

Add tests for any route whose protection is only inferred.

## Task 7.2: Input Validation

Audit all new Server Actions and API routes for Zod validation, parameterized SQL, UUID/enum/amount bounds and safe error responses.

## Task 7.3: Commerce Event Redaction

Tests ensure no raw IP, raw user agent, secrets, payment payloads or unrestricted free-form PII enter analytics/events.

## Task 7.4: Provider and Webhook Idempotency

Test Stripe, Kaspi, Telegram and future provider event deduplication.

## Task 7.5: Monitoring

Verify Sentry server/client config, health endpoints, log severity, provider failure views and a controlled synthetic error in non-production.

---

# Phase 8: UI- und Route-Abnahme

## Task 8.1: Automated Route Smoke Suite

Create Playwright or equivalent smoke tests for:

- public core routes
- customer routes
- affiliate routes
- `/admin` core routes
- `/app` core routes
- new commerce/case routes
- Telegram Mini App routes with mocked initData

## Task 8.2: Responsive Matrix

Viewports: 375×812, 430×932, 768×1024, 1024×768, 1440×900.

Check overflow, dialogs, tables/cards, sticky controls, safe areas and touch targets.

## Task 8.3: Accessibility

Keyboard navigation, focus traps, labels, modal roles, contrast, reduced motion and error announcements.

## Task 8.4: Admin-/App-Parität entscheiden

Nested Commerce/Case-Flächen entweder bewusst nur unter `/admin` dokumentieren oder als echte `/app`-Routen spiegeln. Keine zufällige Mischform.

---

# Phase 9: Inhalte und operative Produktreife

## Task 9.1: Entwürfe vollständig auditieren

For each draft: image, name, category, price, currency, stock, condition, description, visibility, tax, sourcing/profit data and readiness.

No mass publishing without owner review of product facts.

## Task 9.2: Pflicht-Stammdaten

Verify firm, contact, legal pages, tax settings, shipping, return rules, payment labels, email sender and Telegram contact.

## Task 9.3: Journal/Landing/Brand Content

Remove placeholders, dead links, non-owned imagery and unpublished empty surfaces.

## Task 9.4: Feature Flags und Module

Disable unused modules until they have a real operational owner and weekly decision rule.

---

# Phase 10: Infrastruktur und Go-live

## Task 10.1: Upload Persistence

Verify Coolify mount, effective upload path, write/read across controlled redeploy and backup inclusion. Do not redeploy without Go.

## Task 10.2: Backup und Restore

Create current DB backup, verify encryption/location/retention, restore into isolated DB and run health checks.

## Task 10.3: Domain und TLS

Fix DNS for `galeriedutemps.kz`, configure canonical domain, TLS, `NEXTAUTH_URL`, `NEXT_PUBLIC_SITE_URL`, redirect and sitemap/robots. Requires explicit DNS/deploy Go.

## Task 10.4: Production Environment Matrix

Document required/optional variables by feature without values. Fail startup or disable feature for missing critical config.

## Task 10.5: Coolify Deploy Runbook

Backup → migration dry-run → migration → build → deploy → health → smoke → rollback decision.

---

# Phase 11: Produktions-Abnahme

## Task 11.1: Staging End-to-End

Execute product → cart → checkout → payment sandbox → order → fulfillment → return/refund/restock → case lifecycle on isolated data.

## Task 11.2: Production Smoke

Non-destructive checks only until explicit transactional approval.

## Task 11.3: Controlled Production Transaction

With explicit Go, perform one low-risk real order and document IDs/results internally without placing stale IDs in persistent memory.

## Task 11.4: Final Quality Gate

```bash
npm run commerce:case-readiness
npm run db:check
npx tsc --noEmit
npm test
npm run test:coverage
npm run lint -- --quiet
npm run build
git diff --check
```

Independent security and code review required.

## Task 11.5: Merge/Deploy Gate

Only after all P0/P1 items green:

- create/update rollback tag
- update `PROJECT_STATE.md`
- update `SESSION_LOG.md`
- merge feature branch
- push/deploy only after explicit user Go
- verify container image SHA, health, logs, routes and DB check

---

## Prioritäten

### P0: Blockiert „fertig“

1. DB-Checker reparieren
2. Migration-Orphans/Drifts baselinen
3. Tests für Inventory, Checkout, Order Lifecycle und Cases
4. unfertige Payment-Anbieter deaktivieren oder real abschließen
5. Upload-Persistenz und Backups verifizieren
6. Domain/DNS
7. Projekt- und Betriebsdokumentation aktualisieren

### P1: Produktionsreife

1. Route Security Matrix
2. E2E-Smoke-Suite
3. Customer-Service-Tests
4. Responsive/a11y-Abnahme
5. Produktentwürfe und Stammdaten
6. Staging-End-to-End

### P2: Danach

1. optionale Medusa-API-Fassade
2. Crypto, falls geschäftlich erforderlich
3. zusätzliche Automatisierungen
4. weitere Marketing-/Content-Funktionen

---

## Offene Entscheidungen mit Default-Empfehlung

| Entscheidung | Empfehlung |
|---|---|
| Echte Medusa-App einführen? | Nein, bestehenden nativen Kern stabilisieren |
| PayPal jetzt fertigstellen? | Nur mit Sandbox-Zugang; sonst deaktivieren |
| Crypto jetzt fertigstellen? | Nein, zunächst deaktivieren |
| Stripe Connect/Affiliate? | Fertigstellen, wenn Affiliate-Auszahlungen real genutzt werden |
| `/app`-Parität für alle Case-Seiten? | Ja, wenn `/app` primäre Operator-Oberfläche bleibt |
| 81+ Entwürfe automatisiert veröffentlichen? | Nein, nur Readiness-Audit + fachliche Freigabe |
| Direkt auf `main` arbeiten? | Nein, Stabilization-Branch |

---

## Erwartete Ausführungsreihenfolge

1. Phase 0–2 als Stabilitätsfundament
2. Phase 3–4 kritischer Commerce-Kern
3. Phase 5 Payment-Entscheidungen
4. Phase 6–7 Cases/Security
5. Phase 8 UI-Abnahme
6. Phase 9 Inhalte
7. Phase 10 Infrastruktur
8. Phase 11 Go-live-Abnahme

Die Arbeit wird in kleinen, separat überprüfbaren Commits durchgeführt. Ein Paket gilt nur als abgeschlossen, wenn Code, Tests, Dokumentation und Verifikation gemeinsam fertig sind.
