# GalerieDuTemps Operations

Stand: 13. Juli 2026
Baseline-Commit: `2fed7248dbe3ca5d40e6fbb51d1be5bc67c38e28`

## Produktionsarchitektur

```text
GitHub main
  → Coolify Build
  → Next.js Standalone Container :3000
      → Supabase Transaction Pooler :6543 / Schema sebo
      → Supabase Storage / Bucket produktbilder
      → persistentes /app/public/uploads als Legacy-/Filesystem-Fallback
      → Redis, Telegram, Brevo/Resend und optionale Payment-Provider
  → Coolify/Traefik TLS Routing
  → https://galerie.apps.dadakaev.tech
```

`galeriedutemps.kz` ist eine Ziel-Domain, nicht die aktuell verifizierte Produktionsdomain.

## Deployment-Regeln

1. Nicht direkt auf `main` entwickeln.
2. Vor jedem Produktionsmerge Backup-/Rollback-Punkt und DB-Dry-Run dokumentieren.
3. Keine bereits angewendete Migration ändern oder mit `--force` re-applizieren, um einen Hash kosmetisch anzugleichen.
4. Kein paralleler Migrationslauf aus mehreren Containern/Terminals.
5. Push/Merge nach `main` nur mit ausdrücklichem Nutzer-Go, weil Coolify automatisch deployt.

## Pre-Deploy-Gate

```bash
git status --short --branch
git diff --check
npm run db:migrate:dry
npm run commerce:case-readiness
npx tsc --noEmit
npm run test:db
npm run lint -- --quiet
npm run build
```

Zusätzlich müssen DB-Integrationstests mit gesetztem `TEST_DATABASE_URL` grün sein.
Verifizierte Baseline 2026-07-13: 371/371 Tests, 0 übersprungen, gegen einen
wegwerfbaren PostgreSQL-16-Container. Übersprungene DB-Suites gelten nicht als Freigabe.
Das Skript bindet nur einen dynamischen localhost-Port und entfernt seinen Container
per Trap auch bei Testfehlern.

## Deployment

1. Freigegebenen Stabilization-/Feature-Branch reviewen.
2. `PROJECT_STATE.md` und `SESSION_LOG.md` aktualisieren.
3. Merge nach `main` erst nach Go.
4. Coolify-Build und Containerstart verfolgen.
5. Bei `RUN_MIGRATIONS_ON_BOOT=true` Migrationslogs prüfen und nicht zusätzlich manuell migrieren.
6. Image-/Commit-SHA des neuen Containers bestätigen.

## Post-Deploy-Gate

```bash
curl -fsS https://galerie.apps.dadakaev.tech/api/health
curl -fsS https://galerie.apps.dadakaev.tech/api/health/infra
curl -fsS https://galerie.apps.dadakaev.tech/sitemap.xml >/dev/null
curl -fsS https://galerie.apps.dadakaev.tech/katalog >/dev/null
```

Wichtig: `/api/health` kann HTTP 200 liefern, obwohl die Datenbank gestört ist. Monitoring muss zusätzlich `services.database.ok` prüfen. `/api/health/infra` ist der statuscode-basierte Infrastrukturcheck; Detailinformationen sind geschützt.

Danach:

- Containerzustand, Neustarts und Logs prüfen
- `npm run db:check` mit der Produktions-`DATABASE_URL` ausführen
- Login-Redirects für geschützte Commerce-Routen prüfen
- keine unerwarteten Sentry-/Provider-/Webhook-Fehler
- bei einem transaktionalen Release den freigegebenen End-to-End-Fall durchführen

## Migrationen

Produktionsstand: 106 trackbare Migrationen bis `106`, plus Bootstrap `000`.
Migration `107_telegram_checkout_session_claim.sql` ist lokal/Fresh-DB verifiziert und
wird im Produktions-Dry-Run als genau eine ausstehende Migration angezeigt. Sie wurde
noch nicht angewendet und benötigt das ausdrückliche Deploy-/Migrations-Go.

```bash
npm run db:migrate:dry
npm run db:check
```

Bekannte historische Abweichungen stehen in `scripts/migration-baseline.json` und sind in `docs/MIGRATION_BASELINE_2026-07.md` begründet. Nur exakte Datei-/DB-/Repository-Hash-Matches werden als Hinweis akzeptiert. Jede neue Abweichung bleibt Fehler.

## Storage

Neue Produktbilder nutzen bei aktiver Supabase-Konfiguration den Bucket `produktbilder`. Das persistente Volume `/app/public/uploads` bleibt für Legacy-Dateien, Nicht-Bild-Dateien und den Filesystem-Fallback erforderlich.

`GET /api/health/uploads` ist admin-only und diagnostiziert ausschließlich Filesystem/Volume, nicht Supabase Storage. Vor einem produktionsrelevanten Storage-Change sind beide Pfade separat zu prüfen.

## Backup und Restore

Die Compose-Skripte für `vintage_db` sind kein Produktionsbackup. Der noch abzunehmende Produktionsprozess lautet:

1. Supabase-kompatiblen Dump mit Zeitstempel erzeugen.
2. Verschlüsselten Speicherort und Retention dokumentieren.
3. Dump in eine isolierte PostgreSQL-Testdatenbank wiederherstellen.
4. Migration-Tracking, Schema und Daten mit `npm run db:check` prüfen.
5. App-Build beziehungsweise E2E-Smokes gegen die Restore-DB ausführen.
6. Ergebnis, Dauer und verantwortliche Person protokollieren.

Ohne erfolgreichen Restore-Test gilt Backup/Restore als blockiert.

## Rollback

Code-Rollback:

- vor dem Stabilisierungslauf: `backup/before-completion-20260713`
- vor jedem späteren Produktionsrelease einen neuen annotierten Backup-Tag setzen
- bei App-Regression vorheriges Coolify-Image/Commit wiederherstellen

DB-Rollback:

- additive Migrationen bevorzugen
- keine automatische destructive rollback chain
- bei Schemafehler App auf kompatiblen Commit zurücksetzen und Korrektur als neue Migration ausrollen
- Datenwiederherstellung nur aus verifiziertem Backup

## Provider- und Payment-Regel

Ein Provider gilt nur als aktiv, wenn Credentials, Signaturprüfung, Idempotenz, Sandbox-Smoke und operativer Runbook nachgewiesen sind. Nicht konfigurierte oder unvollständige Provider müssen fail-closed sein und dürfen nicht als „live“ angezeigt werden.

## Monitoring

- App: `/api/health`
- Infrastruktur: `/api/health/infra`
- Storage-Fallback: `/api/health/uploads`, admin-only
- DB: `npm run db:check`
- Logs: Coolify-Containerlogs
- Sentry: fail-closed; nur mit expliziten Server- und Client-Schaltern als aktiv betrachten

## Aktuelle Blocker

- produktiver Supabase-Backup-/Restore-Lauf noch nicht abgenommen
- `galeriedutemps.kz` DNS/TLS noch nicht aktiv
- die isolierte Test-DB ist lokal nachgewiesen; sie muss als reproduzierbarer CI-/Entwicklungsworkflow verstetigt werden
- echte Payment-/Fulfillment-/Return-/Refund-End-to-End-Abnahme noch offen
