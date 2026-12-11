# Sheet → Shop Produkt-Import — Implementierungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (inline; DB-Writes via mcp__supabase + menschliche Review-Checkpoints — nicht subagent-fähig). Steps mit Checkbox-Syntax.

**Goal:** ~85 Inventar-Artikel aus dem Google-Sheet als versteckte Entwurfs-Produkte (`aktiv=false`) in `sebo.produkte` importieren, nach geprüfter Mapping-Tabelle, vollständig reversibel.

**Architecture:** Kein App-Code. Pipeline: Sheet frisch ziehen → gemappte/bereinigte Review-Tabelle (Repo-Doc) → Nutzer-Review → Slugs + batched `INSERT` via `mcp__supabase` (schreibfähig) mit `aktiv=false` + `meta.import`-Marker → Verifikation. Spec: `docs/superpowers/specs/2026-05-31-sheet-produkt-import-design.md`.

**Tech Stack:** Google-Drive-MCP (Sheet lesen), `mcp__supabase__execute_sql` (Prod-DB-Write), `src/lib/utils/slug.ts` (`generateSlug`/`uniqueSlug`) für Slug-Erzeugung.

**Mapping-Regeln (verbindlich, aus Spec):** name←Товар · preis←WishPrice(₸)→Fallback FactSold→sonst FLAG · waehrung=KZT · era←Год · verkauft←Status=="Verkauft" · aktiv=false · lagerbestand=1 (Lot→FLAG) · meta.einkauf={wert,waehrung} aus Закуп · meta.import="sheet-2026-05-31" · kategorie: Uhren→11, Schmuck→10, Tableware→{приборы→9, посеребр/подносы→13, sonst Посуда 12}, Dienste→AUSSCHLUSS, ohne Kat→aus Name (Vermutung-Flag).

---

## Task 1: Review-Tabelle erzeugen

**Files:** Create `docs/superpowers/plans/2026-05-31-sheet-import-review.md`

- [ ] **Step 1: Sheet frisch ziehen** — `mcp__claude_ai_Google_Drive__read_file_content({fileId:"10i4PtS40wzvs8aCck3yQsKxup0TEv0bbHgAaTGYa6AM"})` (Stand kann sich geändert haben).
- [ ] **Step 2: Jede Zeile mappen** nach den Regeln oben. Pro Zeile eine Tabellenzeile mit Spalten:
  `Sheet# | name | EXCLUDE? | kategorie_id (+name) [GUESS?] | preis_kzt | meta.einkauf | era | verkauft | lagerbestand | FLAGS`.
  - Service/Kosten-Zeilen (Почта, Перевод денег, Чемодан, Гравировщик, Отправка*, „Доп вилки … расходник") + leere Zeilen → `EXCLUDE=ja` mit Grund.
  - FLAGS für: Preis fehlt/Range/Formelfehler; Kategorie geraten; Lot-Stückzahl; Закуп-Währung unklar.
  - Bei Kategorie-Vermutung (Zeilen ohne Sheet-Kategorie) `[GUESS]` markieren.
- [ ] **Step 3: Kopfzeile mit Zusammenfassung** — Anzahl Import-Kandidaten je Kategorie, Anzahl EXCLUDE, Anzahl FLAGS (Preis fehlt etc.).
- [ ] **Step 4: Schreiben + committen (lokal).**
  ```bash
  git add docs/superpowers/plans/2026-05-31-sheet-import-review.md
  git commit -m "docs(import): Review-Tabelle Sheet->Shop (Mapping aller ~85 Zeilen)"
  ```
- [ ] **Step 5: Dem Nutzer die Tabelle vorlegen** (Zusammenfassung + Link), explizit auf GUESS/FLAG-Zeilen hinweisen. **STOPP — auf Review warten.**

> Hinweis (Ultracode): Das Mapping der ~85 Zeilen darf via Workflow (parallele Map-Agenten je Block + Synthese) erzeugt werden; Ergebnis ist dieselbe Review-Tabelle.

---

## Task 2: Nutzer-Review (Checkpoint, kein Auto-Step)

- [ ] Mo prüft/korrigiert: Kategorie-Vermutungen, Preis-Flags (fehlend/Range), Ausschlüsse, Lot-Stückzahlen, Artikel ohne Preis (bepreisen oder ausnehmen). Korrekturen in die Tabelle übernehmen + erneut committen. Erst nach OK weiter.

---

## Task 3: INSERT-SQL generieren (zeigen, noch NICHT ausführen)

**Files:** Create `docs/superpowers/plans/2026-05-31-sheet-import-insert.sql` (Referenz)

- [ ] **Step 1: Slugs erzeugen** — für jeden Import-Namen via Projekt-Util. Kleines Skript:
  `npx tsx -e "import {generateSlug,uniqueSlug} from './src/lib/utils/slug'; …"` ODER Transliteration aus `src/lib/utils/slug.ts` nachbilden. Kollisionen → `-<suffix>` (wie `uniqueSlug`). Slug-Spalte in die Review-Tabelle ergänzen.
- [ ] **Step 2: Batched INSERT bauen** (nur Nicht-EXCLUDE-Zeilen, nur mit gültigem Preis). Template je Zeile:
  ```sql
  INSERT INTO sebo.produkte (name, slug, preis, waehrung, kategorie_id, era, verkauft, aktiv, lagerbestand, meta)
  VALUES (
    'Чайный набор Rosenthal Augarten', 'chaynyy-nabor-rosenthal-augarten',
    85000, 'KZT', 12, '1950', true, false, 1,
    jsonb_build_object('einkauf', jsonb_build_object('wert', 137.50, 'waehrung', 'EUR'), 'import', 'sheet-2026-05-31')
  );
  ```
  (Felder ohne Default ausgelassen → DB-Defaults greifen: zustand, name_i18n, instagram_urls, inhalt_blocks etc.)
- [ ] **Step 3: SQL dem Nutzer zeigen** (Anzahl Statements, Stichprobe). **STOPP — OK abwarten.**

---

## Task 4: Import ausführen + verifizieren

- [ ] **Step 1: Pre-Check** — `SELECT count(*) FROM sebo.produkte;` (Baseline merken).
- [ ] **Step 2: Batched INSERT** via `mcp__supabase__execute_sql` (in Blöcken à ~20, jeweils `RETURNING id`). Alle mit `aktiv=false` + Marker.
- [ ] **Step 3: Verifikation (SQL):**
  ```sql
  SELECT count(*) AS importiert,
         count(*) FILTER (WHERE NOT aktiv) AS versteckt,
         count(*) FILTER (WHERE verkauft) AS verkauft
  FROM sebo.produkte WHERE meta->>'import'='sheet-2026-05-31';
  SELECT k.name, count(*) FROM sebo.produkte p JOIN sebo.kategorien k ON k.id=p.kategorie_id
  WHERE p.meta->>'import'='sheet-2026-05-31' GROUP BY k.name ORDER BY 2 DESC;
  ```
  Erwartung: importiert == Import-Kandidaten; versteckt == importiert (alle aktiv=false); Kategorie-Verteilung plausibel.
- [ ] **Step 4: Live-Stichprobe** — `/app/produkte` (Liste, Entwürfe sichtbar) via Chrome-MCP; **öffentlicher Katalog** `/katalog` zeigt sie NICHT (aktiv=false). Curl `/katalog` o.ä. → keine der neuen Namen.

---

## Task 5: PROJECT_STATE dokumentieren

- [ ] Changelog-Eintrag (Datenmilestone; **kein Code-Deploy nötig** — nur DB-Daten). Reversibilität (`meta.import`) notieren. Lokal committen (kein Push/Deploy erforderlich, da kein Code); auf Wunsch pushen.

---

## Rollback
`DELETE FROM sebo.produkte WHERE meta->>'import'='sheet-2026-05-31';` (entfernt exakt den Import, lässt die 5 Bestands-Produkte unberührt).

## Self-Review (Autor)
- **Spec-Abdeckung:** Scope/Ausschlüsse (T1), Feld-/Kategorie-Mapping (T1/T3), Review-Gate (T2), reversibler Insert + aktiv=false (T3/T4), Verifikation public-unsichtbar (T4), Doku (T5). ✓
- **Keine Platzhalter:** konkretes INSERT-Template, Verifikations-SQL, Rollback. Offene Per-Item-Details landen bewusst in der Review-Tabelle (T1/T2) — das ist der vorgesehene Mechanismus, kein Platzhalter.
- **Konsistenz:** Marker `sheet-2026-05-31` identisch in Insert/Verify/Rollback; Mapping-Regeln = Spec.
