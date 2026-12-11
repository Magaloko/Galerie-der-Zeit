# Phase 22 — Case Knowledge Base / Resolution Library

## Ziel

Customer Service erhält eine Resolution Library: wiederverwendbare Lösungsbausteine, Resolution Codes, Root-Cause-Erfassung und eine Übersicht, welche Case-Typen sich wiederholen.

## Prinzipien

- Additiv und intern.
- Keine Kundenkommunikation.
- Keine Provider-Aktion.
- Case-Abschluss bleibt manuell.
- Wissen wird strukturiert erfasst und in Detail/Übersicht nutzbar.

## Datenmodell

Neue Tabellen:

- `sebo.support_case_resolution_codes`
- `sebo.support_case_knowledge_articles`

Erweiterung:

- `sebo.support_cases.resolution_code_id`
- `sebo.support_cases.root_cause`
- `sebo.support_cases.resolution_summary`
- `sebo.support_cases.resolution_recorded_at`
- `sebo.support_cases.resolution_recorded_by`

Neue View:

- `sebo.support_case_resolution_library_stats`

## Runtime

Neue Funktionen:

- `supportCaseResolutionCodesListe()`
- `supportCaseKnowledgeArticlesListe()`
- `supportCaseResolutionStats()`
- `supportCaseRecordResolution()`

## UI

Neue Route:

- `/admin/commerce/cases/resolutions`

Detailseite:

- Resolution Panel im Case
- Code wählen
- Root Cause erfassen
- Resolution Summary erfassen
- optional Status auf resolved setzen

## Verifikation

- `npx tsc --noEmit`
- `git diff --check`
- `npm test`
- `npm run build`
