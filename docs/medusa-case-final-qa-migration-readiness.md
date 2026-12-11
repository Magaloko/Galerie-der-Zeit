# Phase 24 — Final QA / Migration Readiness

## Ziel

Der Commerce-/Customer-Service-Block aus den Phasen 18–23 wird deploybereit gemacht: Migrationsreihenfolge, Admin-Routen, Navigation, Sicherheitsgrenzen und Verifikationsbefehle werden nachvollziehbar dokumentiert und automatisiert geprüft.

## Scope

Diese Phase fügt keine neue operative Feature-Fläche hinzu. Sie stabilisiert den bestehenden Block.

## Geprüfte Feature-Flächen

- Case Inbox: `/admin/commerce/cases`
- Case Detail: `/admin/commerce/cases/[id]`
- SLA / Workload: `/admin/commerce/cases/workload`
- Safe Suggestions: `/admin/commerce/cases/suggestions`
- Resolution Library: `/admin/commerce/cases/resolutions`
- Case Insights: `/admin/commerce/cases/insights`
- Operations: `/admin/commerce/operations`
- Playbooks: `/admin/commerce/playbooks`
- Events: `/admin/commerce/events`
- Commerce Layer: `/admin/commerce`

## Migration Readiness

Für den aktuellen Commerce-/Case-Block müssen diese Migrationen in Reihenfolge vorhanden und auf Ziel-DB angewendet sein:

```text
087_medusa_telegram_checkout_sessions.sql
088_medusa_fulfillment_returns.sql
089_medusa_refund_restock_lifecycle.sql
090_medusa_exchange_claims_ux.sql
091_medusa_promotion_adjustments.sql
092_medusa_payment_provider_records.sql
093_medusa_shipping_delivery_profiles.sql
094_medusa_tax_regions_lines.sql
095_medusa_commerce_foundation_settings.sql
096_medusa_commerce_event_observability.sql
097_medusa_order_operations_cockpit.sql
098_medusa_provider_failure_playbooks.sql
099_medusa_customer_service_case_layer.sql
100_medusa_case_detail_communication_timeline.sql
101_medusa_case_communication_channels.sql
102_medusa_case_sla_workload_dashboard.sql
103_medusa_case_automation_safe_suggestions.sql
104_medusa_case_knowledge_resolution_library.sql
105_medusa_case_reporting_insights.sql
106_fix_variant_price_list_updated_at.sql
```

## Deploy-Reihenfolge

1. Backup/Branch prüfen.
2. Ziel-DB-Migrationen anwenden:
   ```bash
   npm run db:migrate
   ```
3. App builden:
   ```bash
   npm run build
   ```
4. Deploy ausführen.
5. Health prüfen:
   - `/api/health`
   - Admin Login
   - `/admin/commerce`
   - `/admin/commerce/cases`
   - `/admin/commerce/cases/workload`
   - `/admin/commerce/cases/suggestions`
   - `/admin/commerce/cases/resolutions`
   - `/admin/commerce/cases/insights`
6. Im Admin stichprobenartig prüfen:
   - Case Inbox lädt
   - Persistenter Case öffnet Detailseite
   - Workload/Insights laden ohne DB-Fehler
   - Suggestions lassen sich nur manuell anwenden/ausblenden
   - Resolution speichern erzeugt nur interne Dokumentation
   - Telegram sendet nur nach expliziter Freigabe eines Drafts
   - E-Mail bleibt Manual Queue, solange kein Mail-Sender bewusst integriert wird

## Sicherheitsgrenzen

Keine automatische externe Aktion:

- kein Refund
- kein Capture
- kein Provider-Retry
- kein E-Mail-Versand ohne Provider
- kein WhatsApp-Versand
- keine automatische Kundenkommunikation

Explizite Ausnahmen aus bestehendem Verhalten:

- Telegram-Drafts können nach Admin-Freigabe über den vorhandenen Telegram-Bot gesendet werden.
- E-Mail-Drafts werden nur in die manuelle Queue gestellt.

## Automatischer Readiness Check

Neu:

```bash
npm run commerce:case-readiness
```

Der Check prüft lokal ohne DB-Verbindung:

- Pflichtmigrationen 087–105 vorhanden
- Pflicht-Admin-Routen vorhanden
- zentrale Navigation verweist auf Case/Workload/Suggestions/Resolutions/Insights
- SQL-Dateien enthalten erwartete Views/Tabellen

## Verifikation für Phase 24

```bash
npm run commerce:case-readiness
npx tsc --noEmit
git diff --check
npm test
npm run build
```
