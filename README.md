# Galerie du Temps

Vintage- und Antiquitäten-Commerce-Plattform für Galerie du Temps in Almaty: öffentlicher Shop, Operator/Admin, Kundenportal, Telegram Mini App, CRM und ein nativer Medusa-inspirierter Commerce-Kern.

## Verifizierter Produktionsstand

- **Live:** https://galerie.apps.dadakaev.tech
- **Produktion:** Coolify-Deployment aus `main`, Stand `2fed7248`
- **Datenbank:** Supabase PostgreSQL über den Transaction Pooler auf Port `6543`, Schema `sebo`
- **Storage:** Supabase Storage für Produktbilder; persistentes Coolify-Volume als Legacy-/Filesystem-Fallback
- **Ziel-Domain:** `galeriedutemps.kz` ist noch nicht live und darf erst nach DNS-/TLS-Abnahme als kanonische Domain verwendet werden

Der detaillierte Entwicklungsstand steht in [`PROJECT_STATE.md`](./PROJECT_STATE.md). Commerce-Reife und offene Abnahmen werden in [`docs/COMMERCE_IMPLEMENTATION_MATRIX.md`](./docs/COMMERCE_IMPLEMENTATION_MATRIX.md) geführt. Der aktuelle Betriebsablauf steht in [`docs/OPERATIONS.md`](./docs/OPERATIONS.md).

## Stack

- Next.js **16.2.6**, React **19.2.4**, TypeScript, Tailwind CSS 4
- PostgreSQL/Supabase, Schema `sebo`
- NextAuth v5 mit Credentials, bcrypt und JWT-Sessions
- Supabase Storage plus Filesystem-Fallback
- Redis für Cache und verteiltes Rate-Limiting, wenn `REDIS_URL` gesetzt ist
- DeepSeek/OpenAI-kompatibler KI-Assistent
- Brevo oder Resend über `EMAIL_PROVIDER`; ohne expliziten Wert ist Brevo der Kompatibilitäts-Default
- Telegram Bot, Native Payments und Mini App
- Coolify mit dem Standalone-Dockerfile

## Oberflächen

| Bereich | Routen |
|---|---|
| Öffentlicher Shop | `/`, `/katalog`, `/warenkorb`, `/checkout/*`, `/journal`, `/brand/*` |
| Operator-Oberfläche | `/app/*` |
| Klassischer Admin | `/admin/*` |
| Kundenportal | `/kunde/*` |
| Telegram Mini App | `/tg/*` |
| Affiliate-Portal | `/affiliate/*` |
| API | `src/app/api/` |

Der Commerce-/Customer-Service-Bereich liegt unter `/admin/commerce/*`; `/app/commerce` ist als Operator-Einstieg vorhanden.

## Schnellstart

```bash
npm install
cp .env.example .env.local
npm run dev
```

Isolierte Mini-App: http://localhost:3010/tg. Der Entwicklungsbefehl startet eine
eigene PostgreSQL-Datenbank und synthetische Kunden-/Adminidentitaeten, blendet
vorhandene Provider-Secrets aus und blockiert externe Serververbindungen.
Kein Docker erforderlich. Details und Rollenlinks: [`docs/LOCAL_DEVELOPMENT.md`](./docs/LOCAL_DEVELOPMENT.md).
Stopp: `npm run dev:local:stop`. Die vorhandene `.env.local` wird nicht veraendert.

> `docker-compose.yml` ist nur eine lokale beziehungsweise selbst gehostete Referenzkonfiguration. Die aktuelle Produktion läuft nicht mit diesem Compose-Stack, sondern als Coolify-App gegen Supabase.

Für eine lokale Compose-Datenbank:

```bash
docker compose up db -d
npm run db:admin
```

## Erforderliche Konfiguration

Mindestens:

- `DATABASE_URL`, in Produktion Transaction Pooler auf Port `6543`
- `NEXTAUTH_SECRET`
- `NEXTAUTH_URL`
- `NEXT_PUBLIC_SITE_URL`
- Supabase Storage Variablen für das produktive Bild-Backend

Provider-spezifische Funktionen werden nur als produktionsbereit betrachtet, wenn Konfiguration und echter Smoke-Test in der Commerce-Matrix nachgewiesen sind. Secrets gehören nie in Git oder Dokumentation.

## Datenbank und Migrationen

```bash
# Nur anzeigen
npm run db:migrate:dry

# Ausstehende Migrationen anwenden
npm run db:migrate

# Schema-, Daten- und Statistikchecks
npm run db:check

# JSON für CI/Monitoring
npm run db:check:json
```

Die Produktion verwendet derzeit `RUN_MIGRATIONS_ON_BOOT=true`. Migrationen niemals parallel aus mehreren Terminals oder Containern starten. Bereits angewendete SQL-Dateien nicht ändern; Korrekturen erhalten eine neue Migration. Historische Hash-Abweichungen sind exakt in [`docs/MIGRATION_BASELINE_2026-07.md`](./docs/MIGRATION_BASELINE_2026-07.md) dokumentiert.

## Qualitätsgates

```bash
npm run db:migrate:dry
npm run commerce:case-readiness
npx tsc --noEmit
npm run test:db
npm run lint -- --quiet
npm run build
npm run db:check
```

`npm run test:db` startet automatisch eine wegwerfbare PostgreSQL-16-Instanz auf
einem dynamischen localhost-Port, setzt `TEST_DATABASE_URL` nur für den Testprozess
und entfernt den Container danach. `npm test` ohne diese Variable kann DB-Suites
überspringen und ist allein kein vollständiger Commerce-Nachweis.

## Wichtige NPM-Skripte

| Script | Zweck |
|---|---|
| `npm run dev` | Entwicklungsserver |
| `npm run build` | Production Build |
| `npm run start` | Server auf Port 3000 |
| `npm test` | Vitest-Suite |
| `npm run test:db` | vollständige Suite mit wegwerfbarer PostgreSQL-16-Test-DB |
| `npm run test:coverage` | Coverage-Lauf |
| `npm run lint` | ESLint |
| `npm run db:migrate:dry` | Migrations-Dry-Run |
| `npm run db:migrate` | Migrationen anwenden |
| `npm run db:check` | Datenbank-Health-Check |
| `npm run commerce:case-readiness` | statischer Commerce-/Case-Readiness-Check |
| `npm run db:admin` | Admin-User anlegen |

## Backups

`scripts/backup-db.sh` und `scripts/restore-db.sh` sind nur für den lokalen beziehungsweise selbst gehosteten Compose-Postgres-Container `vintage_db` geeignet. Sie sichern nicht automatisch die aktuelle Supabase-Produktion.

Ein produktiver Backup-/Restore-Prozess gilt erst als fertig, wenn ein Supabase-Backup in eine isolierte Datenbank wiederhergestellt und mit DB- sowie App-Checks verifiziert wurde. Bis dahin darf kein täglicher Produktions-Cron als eingerichtet behauptet werden.

## Deployment

Push/Merge nach `main` löst Coolify-Build und Deployment aus. Deshalb gilt im aktiven Stabilisierungslauf:

- Entwicklung auf `stabilization/complete-galeriedutemps`
- kein Push/Merge nach `main` ohne ausdrückliches Go
- vor Deploy Migrations-Dry-Run, Backup-/Rollback-Nachweis und alle Qualitätsgates
- danach Container-SHA, Logs, `/api/health`, `/api/health/infra`, DB-Check und Smoke-Routen verifizieren

Siehe [`docs/OPERATIONS.md`](./docs/OPERATIONS.md).
