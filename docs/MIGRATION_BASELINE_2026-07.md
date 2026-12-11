# Produktions-Migrationsbaseline vom 13. Juli 2026

## Zweck

Diese Baseline trennt drei historisch bekannte Migration-Abweichungen von neuen Fehlern:

1. alte Tracking-Namen nach einer späteren Dateiumbenennung
2. bereits vor Einführung einer strengen Hash-Policy geänderte SQL-Dateien
3. historisch manuell angewendete Migrationen

Die maschinenlesbare Quelle ist `scripts/migration-baseline.json`. Der Health-Check akzeptiert eine Abweichung nur, wenn Dateiname, Produktions-Hash und aktueller Repository-Hash exakt passen. Jede neue Datei, jeder neue DB-Hash und jede spätere Änderung am Repository-Hash bleibt ein Fehler mit Exit-Code `1`.

## Verifizierter Stand

- Produktions-Commit: `2fed7248dbe3ca5d40e6fbb51d1be5bc67c38e28`
- geprüfte Produktionsdatenbank: Supabase-PostgreSQL, Schema `sebo`
- angewendete aktuelle Migrationen: 106, bis einschließlich `106`
- FK-Constraints: 171 ohne Orphan-Datensätze
- Sequenzen: 20 erfolgreich geprüft
- Datenbankgröße am Prüfzeitpunkt: 20 MB
- Ergebnis nach Baseline: Schema, Daten und Statistiken grün, Exit-Code `0`

## Historische Loyalty-Namen

Die Loyalty-Migrationen wurden in Commit `1a164763` zunächst unter `071`, `072` und `073` eingeführt und in Commit `a30563c3` wegen der parallel belegten Nummer `071` auf `072`, `073` und `074` verschoben. Die alten Versionen waren zu diesem Zeitpunkt bereits in Produktion angewendet.

| Historischer Tracking-Name | Aktueller Name | Nachweis |
|---|---|---|
| `071_loyalty_system.sql` | `072_loyalty_system.sql` | DB-Hash entspricht exakt dem File aus `1a164763` |
| `072_loyalty_pending.sql` | `073_loyalty_pending.sql` | DB-Hash entspricht exakt dem File aus `1a164763` |
| `073_loyalty_settings_extra.sql` | `074_loyalty_settings_extra.sql` | DB-Hash entspricht exakt dem File aus `1a164763` |

Die aktuellen Dateinamen sind ebenfalls in `sebo.schema_migrations` getrackt. Die historischen Einträge werden nicht gelöscht, weil das Tracking eine unveränderliche Ausführungshistorie bleiben soll.

## Historische SHA-Drifts

13 ältere Migrationen besitzen einen Produktions-Hash, der nicht dem aktuellen Repository-File entspricht. Für fünf davon wurde der exakte Produktionsinhalt in der Git-Historie gefunden:

| Migration | Historischer Git-Nachweis |
|---|---|
| `008_crm.sql` | `9cf8c1240e19` |
| `009_newsletter_journal.sql` | `9cf8c1240e19` |
| `065_heros.sql` | `381e81d88150` |
| `069_kategorie_attribute_rls.sql` | `51e44ca99217` |
| `070_kz_privacy_consents.sql` | `626e33dd20df` |

Drei weitere Migrationen wurden im Tracking ausdrücklich als `manual` beziehungsweise `manual-applied` markiert. Die restlichen älteren Hashes wurden als bereits vorhandener Produktionszustand aufgenommen, nachdem Schema-, FK-, Sequence- und aktuelle Migrationschecks bestanden waren.

Die vollständigen Hashwerte stehen ausschließlich in `scripts/migration-baseline.json`, damit der Health-Check sie maschinell und ohne Präfixvergleich validieren kann.

## Sicherheitsregeln

- Bestehende Zeilen in `sebo.schema_migrations` nicht löschen oder umschreiben.
- Alte Migrationen nicht mit `--force` gegen Produktion ausführen, nur um einen Hash anzugleichen.
- Bereits angewendete SQL-Dateien nicht verändern. Korrekturen erhalten immer eine neue fortlaufende Migration.
- Änderungen an `scripts/migration-baseline.json` benötigen Produktionsnachweis, Begründung und Review.
- Ein neuer Drift ist ein echter Fehler und darf nicht pauschal in die Baseline übernommen werden.

## Verifikation

```bash
npm run db:check
```

Erwartetes Ergebnis:

```text
◇ tracking_orphan_db: 3 bekannte historische Einträge exakt durch migration-baseline.json abgedeckt
✓ tracking_pending_files: alle 106 Migrationen sind angewendet
◇ migration_sha_drift: 13 bekannte historische Drifts exakt durch migration-baseline.json abgedeckt
✓ fk_orphans: 171 FK-Constraints sauber
✓ sequence_drift: 20 Sequenzen OK
✓ ALLE CHECKS BESTANDEN
```
