# Sourcing-Candidates — Implementierungsplan

**Spec:** `docs/superpowers/specs/2026-06-19-sourcing-candidates-design.md`
**Status:** Approved for implementation

## Task 1 — Tests zuerst

- Pure Schema-/Plattform-/Margen-Tests aus AC-2, AC-3, AC-5 und EC-1–EC-5/EC-7–EC-9.
- DB-Layer-Test mit Query-Mock: ein SELECT ohne N+1, parametrisierter INSERT/UPDATE.

## Task 2 — Datenmodell

- Migration `071_sourcing_candidates.sql` mit Tabelle, Constraints, Trigger, Indizes.
- Kein bestehendes Schema ändern; Migration idempotent und transaktionsfähig.

## Task 3 — Domain + DB-Layer

- `src/lib/sourcing.ts`: Typen, Zod-Schema, Plattform-Erkennung, Kennzahlen.
- `src/lib/db/sourcing.ts`: Liste, Anlegen mit Kurs-Snapshots, Status-Update.
- Bestehende `alleWechselkurse()`/`Waehrung` wiederverwenden.

## Task 4 — Operator-UI

- `preisanalyse/actions.ts`: Admin-Guard, Validierung, generische Fehler, Revalidation.
- `preisanalyse/sourcing-form.tsx`: `useActionState`, sichtbare Labels, Pending/aria-live.
- `preisanalyse/sourcing-board.tsx`: Cards/Tabelle, externe Quell-Links, Status-Aktionen,
  KZT-Kennzahlen.
- Bestehende Preisstatistik darunter unverändert lassen; DB-Ladefehler fail-soft.

## Task 5 — Verifikation und Rollout

- `node --check` für Migration-Tools falls berührt (voraussichtlich nicht).
- `npm run lint -- --quiet`, `npx tsc --noEmit`, `npx vitest run`, `npm run build`.
- Migration gegen Prod anwenden, dann `/app/preisanalyse` mobil + Desktop prüfen.
- `PROJECT_STATE.md` aktualisieren, gezielt committen, nach `main` pushen.
