# SESSION_LOG.md — GalerieDuTemps

## Aufgaben im Admin-Bot zur Veröffentlichung — 2026-12-01 17:15 UTC

Nutzer-Go fuer Push und Live-Deploy. `/task` (Prioritaet `!…`, Frist `@…`, `|` fuer den naechsten Schritt) und `/tasks` (eine Nachricht, `✓`/`▶` je Zeile, `🔥 Приоритет`) im Admin-Bot; Menuepunkt `🗂 Задачи`. Gleiche Tabelle `sebo.tasks`; Migration 134 rein additiv, `taskErstellen` um `quelle`/`telegram_chat_id` erweitert, Mini-App schreibt `quelle = 'mini-app'`. VIP-Sperre und Uebernahme-Schutz unveraendert; Fristen in Almaty-Zeit 18:00. Syntax-/Nachrichtensuite, 7 DB-Tests (PostgreSQL 16 wegwerfbar), TypeScript, scoped ESLint und `next build` gruen; voller Lauf 1466/1909 gruen mit 441 uebersprungenen DB-abhaengigen Tests. Basis `73f0f6d`, Backup-Tag `backup/pre-telegram-bot-tasks-20261201`. Deploy ueber Coolify, Migrationslog und Health-/DB-Pruefung nach dem Rollout. Keine Bestandsdaten geaendert.

## Classic dashboard cleanup published — 2026-11-22 21:11 UTC

Owner authorized publication after disclosure of blocked visual acceptance. PR62 merged857841cd323b67f0959038cd9432a4f17d1806ee, identical tree to tested5f182f3. Coolify4265 finished21:09:42UTC, container1262f97c6028/app healthy. PR1799 tests twice/250 files, build/schema/coverage green; main build green, repeated main tests still running. Read-only active-admin Auth.js JWT verification confirms `/admin`200, compact header/toolbar/actions,3 CSS assets and removed stock notices. Standard Auth.js JWT library bundled from installed dependencies for helper only; no auth code/config changes, JWT/secret not output. Temporary verifier removed. Public catalog/TG200 without Classic shell.13 business-table fingerprints, critical ENV and mounts unchanged; fresh backup restored/verified, rollback retained. No production mutations/migrations/sends. Local main synchronized; user attachments untouched/untracked. Final docs feature-only, no second rollout; no screenshot/native/browser layout acceptance claimed. See docs/classic-admin-release-2026-11-22.md.

## Native task workflow published — 2026-11-22 19:07 UTC

Owner authorized publication. PR61 merged455c3ece0090a4520d197e4eb4516ed29f2cd8eb, identical tree to tested d640ac3. Coolify4264 finished19:05:48UTC, containeraf3400416605/app healthy. PR1787 tests twice/248 files, build/schema/coverage green. Main build green, repeated main tests still running. Read-only authenticated task list, mine/unassigned/completed filters and new-task route200;3 CSS/15 JS assets and form component verified, simulator404. All13 business-table fingerprints including tasks, critical ENV and mounts unchanged. No production task created, mutations, migrations or sends. Fresh backup restored into disposable PostgreSQL17 with matching hashes; rollback retained. Local main synchronized. Browser visual acceptance blocked by saved policy, not claimed. Final documentation feature-only, no second rollout; user attachment left untracked. See docs/task-workflow-release-2026-11-22.md.

## Compact mini-app overview published — 2026-11-22 18:23 UTC

User authorized all prepared changes. PR60 merged as f931a5f797b5d7f7e0d4b9e16047143b9bb93d0a, identical tree to tested e9795af. Coolify4263 finished18:22:10UTC; container1487c9fbb343 and app healthy. PR1764 tests twice/247 files, build/schema/coverage green; main build green, repeated main tests still running. Read-only live admin GET200 and3 CSS assets verify compact classes/bars/touch targets and removed stock note; simulator404. All12 business-table fingerprints, critical ENV and mounts unchanged. Backup restored into disposable PostgreSQL17 with matching hashes. No production mutations, migrations or sends. Local main synchronized; browser/screenshot acceptance remains unavailable due saved origin denial. Final docs-only feature push, no second rollout. See docs/compact-miniapp-release-2026-11-22.md.

## Inbox published — 2026-11-22 16:44 UTC

PR59 merged as ec665f0dd98220ae235251b55e343b8e1ae68266, identical tree to tested7e51bad. Coolify4261 finished16:39:57UTC, container759b97becba0 healthy. PR1759 tests twice/247 files, build/schema/coverage green; main build green, repeated main tests still running. Read-only live health/DB/inbox and15 JS assets verified; simulator404. All12 business-table fingerprints and critical ENV/mounts unchanged. No messages deleted or external sends. Verified private backup/rollback retained. Local main synchronized, isolated preview restarted3010. Final docs on feature branch only, no second rollout. See docs/inbox-release-2026-11-22.md.

## Inbox release authorized — 2026-11-22 16:21 UTC

Owner explicitly authorized publication. Branch `feat/inbox-bulk-actions` includes isolated local preview plus single/bulk deletion and archive/restore. 59 focused inbox tests and local mobile browser passed earlier. Full local suite/build and PR CI gates are in progress. One Auth.js test exposed preview port3010 leaking into test expectations; test launcher corrected to port3000. No migrations, no local demo/secret transfer. Live baseline0b57514 healthy; production schema check green. Private dump plus restore fingerprint verification on separate PostgreSQL17 succeeded at `/root/backups/galeriedutemps/inbox-release-20261122T161702Z`, rollback image `rollback/galeriedutemps:before-inbox-20261122t161702z`. Counts61 products/3 customers/4 orders/6 leads/134 ledger rows. No production messages removed and no external sends. Merge/deploy only after successful release gates; verify exact image and business-data fingerprints after rollout.

**Zweck:** Persistenter Übergabezettel zwischen Agent-Sessions und Model-Wechseln.
**Wann updaten:** Nach jedem abgeschlossenen Arbeitspaket, Commit, Push, Deploy oder geänderter Entscheidung.

---

## Compact web catalogue cards published — 2026-11-20 02:08 UTC

User authorized publication. PR53 merged8fedb3a3 (identical tree to reviewedc39c5a8e); Coolify4224 finished02:03:17UTC; exact image/container82a1498a6983 and app healthy. Six read-only HTTP checks passed;18 cards have compact markup and loaded CSS. Ledger/business data108 products/3 customers/4 orders plus lead/message/order IDs, critical ENV/mounts unchanged. No migrations pending; rollback2e674355/private baseline saved under /root/backups/galeriedutemps/compact-catalog-release-20261120. PR1502 tests twice/218 files, build/schema green. Main Build44657562240/Test44657562299 green:1502/1502 twice in218 files,0 failures/skips; coverage completed02:09:29UTC.. Visual/browser/physical Instagram verification unavailable; no screenshot or pixel-layout pass claimed. Final docs-only [skip ci]. Report docs/compact-catalog-cards-2026-11-20.md.

## Compact web catalogue cards prepared — 2026-11-20 00:52 UTC

fix/compact-catalog-cards-20261120 froma0c0d627: remove global equal-height rows, expanding card/info and bottom-pinned condition; remove price min-height/top padding, reduce gaps. Two utility-class-only component changes; no business logic/schema. Lint0 errors/1 unchanged Date.now warning, diff-check green. Browser visual verification incomplete: connector unavailable, native CUA URL-confidence guard stopped interaction. Fixture private route __catalog-preview returned404; use public fixture name on resume. Scratch preview/tunnel stopped. No production deployment. See docs/compact-catalog-cards-2026-11-20.md.

## Instagram link page published — 2026-11-20 00:15 UTC

User explicitly authorized publication; PR52 ready+merged2e674355, identical source to reviewedb28f1385. /links live with6 buttons including both supplied WhatsApp contacts. Coolify4223 finished00:08:21UTC, exact image/containere366c6d47a42 healthy, app running:healthy. PR1502 tests twice/218 files, build/schema green; no migrations (dry-run0 pending). Baseline+rollbackc5be35ff saved, business data/ledger/env/mounts unchanged. Seven live HTTP checks and real public-page browser390/320 passed, no overflow/console errors. Main Build44642452396/Test44642452405 green:1502/1502 twice,218 files,0 failed/skipped; coverage finished00:13:30UTC. No real mail/messages; native Instagram phone test not performed. Final docs-only [skip ci]; guide docs/link-in-bio.md and release proof docs/verification/links-20261120/.

## WhatsApp links configured — 2026-11-19 23:46 UTC

User screenshot supplied Austria436781228875 and Almaty/Camilla local7051785535. Enabled two WhatsApp cards in src/config/links.ts; normalized Kazakhstan to77051785535. Four targeted tests passed; direct config read confirms both active HTTPS wa.me destinations. Updated guide and initial-proof provenance. No actual WhatsApp interaction/messages; no deployment. Same feature branch/PR52.

## Instagram bio page prepared — 2026-11-19 23:37 UTC

feat/instagram-links-20261120 froma67b0404: /links route outside public/TG shells, inherited root brand tokens/fonts, reused hourglass/wordmark, editable src/config/links.ts. Public channel/email reused, confirmed bot; WhatsApp empty/hidden, future slots disabled. Safe HTTPS/native handlers, OG/canonical/Twitter+sitemap, no new dependencies/client components.4 tests/TSC/ESLint/build green; built-browser320/390/1280 and HTTP/share-image passed; no overflow/browser errors, keyboard focus works. Proof docs/verification/links-20261120; guide docs/link-in-bio.md. No deployment/production changes; preview/tunnel stopped. Actual Instagram phone test not performed.

## Product header published — 2026-11-19 20:14 UTC

User “Опубликовать” authorized rollout. PR51 mergedc5be35ff, identical source tree to383f515f; Coolify4222 finished20:06:33UTC, exact image/containerb92bf6364d8f healthy. PR1498/1498 twice plus build/schema green, no new migrations (read-only dry-run0 pending). Private baseline and rollback09b5347f saved. Business data/ledger/ENV/mounts unchanged. Five live HTTP checks and actual production UI390light/320dark through read-only guest fixture passed, next product+catalogue return work. No production mutation from tests. Main build/schema green, repeated test44604467943 passed1498/1498 twice,0 skipped/failed; coverage finished20:13:35UTC. Final docs-only [skip ci], no second rollout; preview resources stopped. See docs/telegram-product-header-2026-11-19.md.

## Product header prepared — 2026-11-19 19:48 UTC

feat/telegram-product-header-20261119 from0fc40194: prominent sticky catalogue/next navigation, safe public query with wrap, no migration.21 targeted tests with real isolated PG passed, TSC/lint/build green, built UI390 light/320 dark checked. Screenshot/report docs/telegram-product-header-2026-11-19.md. No main/Coolify change yet (live09b5347f); explicit rollout Go remains required for this change. Temporary test resources stopped at completion.

## Customer-security live — 2026-11-19 17:26 UTC

PR50 merged09b5347f, Coolify4215 finished17:07:41UTC, exact image healthy. Additive130 applied, ledger/history preserved. Backup+restore and rollback image retained. Eleven live HTTP checks passed; product/customer digests, request/message/order IDs, env and mounts unchanged; Telegram API/menu/webhook healthy. PR tests1494/1494 twice, build and migration checks green. Main build44572799429 and test44572799469 green: initial unchanged checkout-suite beforeAll test-schema setup exceeded10s, coverage immediately passed1494; retry without any source/timeout modification passed1494/1494 twice,216 files,0 skips/failures, migrations/schema green. Final docs-only [skip ci] records rollout on synced main without changing application. Native-client+actual mail acceptance still open. No real messages/payments/mail sent.

## Customer-security release preparation — 2026-11-19 16:48 UTC

User authorized installation with “W weiter”. Audited8d56c0e7; main unchanged7e198a13, livec22eeda. Private backup restored successfully (108 products,3 customers,4 orders) under /root/backups/galeriedutemps/customer-security-release-20261119; rollback image retained. PR CI, additive130 migration, merge and live checks next. No real messages/mail/payments. See docs/customer-security-release-2026-11-19.md.

## Release-Handover — Telegram-Gesamtworkflow, 2026-09-24 17:12 UTC

PR #14 / f1892e6 vollständig geprüft (880 Tests, Coverage, Build, Migrationen). Nutzer-Go und SSH-Zugang vorhanden. Live vor Rollout: 28de42c / d3863c0215d5 / Coolify-App 13. Verschlüsseltes Backup mit erfolgreicher Entschlüsselung, isoliertem Restore und Anwendung von 115–118: /opt/backups/galeriedutemps-telegram-20260924. Image-Rollback: rollback/galeriedutemps:telegram-20260924. Automatische Boot-Migration aktiv; kein paralleler manueller Produktionslauf. Nach Merge Image, Migrationen, Health/DB und geschützte Telegram-Routen kontrollieren. Geräteabnahme offen; keine Kunden-/Kanal-Testnachrichten versendet.

## Live-Verifikation — 2026-09-24 17:21 UTC

38facd5 erfolgreich live (Coolify 3501, 58db44996956). 118 Migrationen und Datenintegrität grün, alle HTTP-Smokes erfolgreich, Kunden-Befehlsmenü synchronisiert. Gruppenbeitritt durch Nutzer ausstehend. Preisrange-SQL-Fehler im Live-Smoke reproduziert und Alias korrigiert; PostgreSQL-Regression zuerst rot, danach 14/14 grün. Folgerelease ohne DB-Migration; Rollback auf Image 38facd5. Authentifizierte Geräteabnahme weiterhin offen.

## Dashboard-Korrektur — 2026-09-24 18:59 UTC

Nutzer-Screenshot belegt unvollständige bisherige Lesbarkeitsumstellung im TodayFeed. Feed und Admin-Farbpalette korrigiert, sichtbarer Produkt-anlegen-Einstieg ergänzt. 14 Tests, TypeScript und Bereichslint grün; echte gerenderte Komponenten mit Testdaten in sechs Viewport-/Theme-Kombinationen geprüft. Rollout ohne Migration; Rollback d95f644. Gruppenmitgliedschaft inzwischen vorhanden. Nach Deployment exakte CSS-Dateien, Container und Health prüfen; native Geräteabnahme bleibt offen.

## Grafisches Telegram-Dashboard — 2026-09-24 19:19 UTC

Auf expliziten Nutzerwunsch jetzt Diagramm, Symbolkacheln und illustrierter Produkteinstieg. Echte Bestandszähler, gemeinsame Balkenskala, keine Scheindaten bei DB-Fehler. 11 gezielte Tests, TypeScript/Lint sowie sechs gerenderte Browser-Varianten bestanden. Rollout ohne Migration, Rückfall auf 1a14b4e. Nach Deployment neue CSS-Marker und Health kontrollieren; keine native Geräteabnahme behaupten.

## Today-/Activity-Karten — 2026-09-24 19:41 UTC

Konkret auf zweiten Nutzer-Screenshot reagiert: Aktionen statt Bestandswarnliste, Einzelstücke neutral, Produktaktivität ohne Preis/Kategorie-ID und mit Bearbeitungslink. Globale Serifenschrift/Überschriftenfarbe im Admin-Bereich explizit übersteuert. Gerenderte Screenshot-Daten in sechs mobilen Varianten geprüft; Regression/Typprüfung/Lint grün. Keine DB-Migration, Rollback8f6b9d9; nach Deployment CSS und Health prüfen.

## TL;DR für den nächsten Agent

**Projekt:** Galerie du Temps, Vintage-/Antiquitäten-Commerce für Almaty/Kasachstan.
**Stack:** Next.js 16.2.6, React 19, TypeScript, PostgreSQL/Supabase Schema `sebo`, NextAuth v5, Telegram Bot/Mini App, Coolify.
**Production-Branch:** `main` (`cff6149`, aktuell laufender Coolify-Container vor dem Editor-Rollout).
**Aktive Entwicklung:** `feature/telegram-product-editor-redesign`; Nutzer-Go für Integration und Deployment liegt vor.
**Geplanter Rollback-Tag:** `backup/before-telegram-editor-20260924` auf `cff6149`.
**Masterplan:** `.hermes/plans/2026-07-13_073809-galeriedutemps-completion-masterplan.md`.

**HARTE REGELN:**

1. Kein Push/Merge nach `main`, kein Coolify-Deploy und keine DNS-Änderung ohne ausdrückliches User-Go.
2. Keine destruktive Produktionsmigration ohne Backup, Dry-Run und dokumentierten Rollback.
3. Jede Verhaltensänderung test-first; vor Abschluss TSC, Tests, Lint, Build und unabhängiges Review.
4. `PROJECT_STATE.md` bei jedem späteren Push aktualisieren; `.githooks` ist als Hooks-Pfad aktiviert.

---

## Release-Handover — Telegram-Produkteditor, 2026-09-24

- Release-Kandidat vor dem State-Commit: `82f8223`; er baut ohne Divergenz auf dem aktuellen VPS-`main` `cff6149` auf.
- Enthalten: mobiler Karteneditor, semantisches Light/Dark-Theme, vollständige Save-/Publish-Daten, Dirty-Exit-Schutz, separater Instagram-Flow und direkte Rücknahme für Visible/Teaser.
- Geprüft: 43/43 fokussierte Tests, TypeScript, Produktions-Build und scoped ESLint ohne Fehler; eine bestehende Hooks-Warnung. Gesamtsuite: 503 bestanden, drei Windows-only Snapshot-Harness-Fehler wegen `/bin/bash`-Pfadübergabe. 8/8 lokale mobile Chromium-Ansichten ohne Überlauf.
- Nach Deployment: Coolify-Image/Commit und Containerzustand prüfen; `/api/health`, `/api/health/infra`, `/sitemap.xml` und `/katalog` smoken; anschließend echte Telegram-Admin-Sitzung auf dem Gerät visuell abnehmen.

## Aktueller Stand

<!-- AUTO-SNAPSHOT-START -->
_Aktualisiert: 2026-07-13 13:54 UTC_

### Production (`main` / `origin/main`)

**HEAD:** `2fed7248`

**Letzte Commits auf main:**
```text
2fed7248 fix(db): add variant price updated timestamp
834d28a5 fix(db): qualify case knowledge article seed
4640472b chore(admin): add case readiness checks
c91c8d2c feat(admin): add case insights reporting
a7ff0589 feat(admin): add case resolution library
```

**Backup-Tags:**
```text
backup/before-completion-20260713
```

**Working Tree:**

`SESSION_LOG.md` wird als selbstreferenzielle Snapshot-Datei nicht aufgeführt.

```text
 M PROJECT_STATE.md
```

**Lokale Branches:**
```text
main 2fed7248
stabilization/complete-galeriedutemps 27bd111c
```

**Aktueller Branch:** `stabilization/complete-galeriedutemps`
<!-- AUTO-SNAPSHOT-END -->

### Production

| Commit | Datum | Was |
|---|---|---|
| `2fed724` | 2026-07-06 | Variant-Preis-Timestamp korrigiert; aktuelles Live-Image |
| `834d28a` | 2026-07-06 | Case-Knowledge-Seed qualifiziert |
| `4640472` | 2026-07-06 | Commerce-Case-Readiness-Check ergänzt |

**Live URL:** https://galerie.apps.dadakaev.tech
**Ziel-Domain:** https://galeriedutemps.kz, DNS zum Analysezeitpunkt nicht auflösbar.
**Deploy:** Coolify-App `ifw5pynmog6mou09fo57wsk6`, Push auf `main` löst Deployment aus.

### Aktive Arbeit

#### `stabilization/complete-galeriedutemps`

**Ziel:** Gesamtsystem dokumentieren, DB-/Migrationshygiene reparieren, neuen Commerce-Kern vollständig testen, Payments/Cases/Security abschließen und anschließend kontrolliert abnehmen.

**Status:** Phasen 0–2 committed; Phase 3 testgetrieben aktiv. Dokumentationswahrheit,
DB-Baseline, Cancel-Exactly-once und Telegram-Session-Idempotenz sind geschlossen
(`a4141e37`). Draft→Order ist atomar/Exactly-once geschlossen (`dc3d669c`), mit
6 realen PostgreSQL-Tests plus Action-Contract-Test grün. Return-/Refund-Mengen,
Budgets, explizite Teilmengen, Cancel-/Reject-Freigabe, globale Provider-Referenzen,
referenzlose Replay-Recovery und Deferred-Restock sind mit 12 weiteren PostgreSQL-Tests
geschlossen (`27bd111c`); 371/371 Gesamttests und unabhängige Reviews grün.
Migrationen `107` bis `109` sind nur lokal/Fresh-DB verifiziert und nicht produktiv angewendet.
Kein Push und kein Deploy.

**Als Nächstes:**

1. Migrationen `107`–`109` nur nach explizitem Go anwenden und danach kontrollierten Provider-Smoke durchführen
2. Fulfillment Exactly-once und Teilmengen testgetrieben schließen
3. Restock-Varianten-/Location-E2E und Case-Autorisierung schließen

---

## Was wurde in den letzten Sessions gemacht

### 2026-07-13 — Analyse und Fertigstellungsstart

- Aktuellen privaten `main` bis `2fed724` geladen und mit Live-Container verglichen.
- Live-Image, Health, Datenbankverbindung und geschützte neue Commerce-Routen verifiziert.
- TSC, 272 Tests, Lint und Next-Build erfolgreich ausgeführt.
- Produktions-DB geprüft: alle Migrationen bis `106` angewendet, aber vier Tracking-Orphans, 13 SHA-Drifts und ein Crash im DB-Checker festgestellt.
- Masterplan für die vollständige Fertigstellung erstellt und vom Nutzer bestätigt.

- ✅ 2026-07-13 07:53 UTC — Phase 0 gestartet: Backup-Tag, Stabilization-Branch und Git-Hooks eingerichtet
---

## Offene TODOs

| # | Thema | Priorität | Blockiert durch |
|---|---|---|---|
| 1 | Dokumentationswahrheit | erledigt | Commit `e14285b4` |
| 2 | DB-Checker/Migrationsbaseline | erledigt | Commit `ee66a1cb` |
| 3 | Commerce-/Inventory-/Checkout-Tests | P0 | Telegram/Draft/Return/Refund grün; Fulfillment offen |
| 4 | Payment-Anbieter fertigstellen oder deaktivieren | P0 | Provider-Entscheidung/Credentials |
| 5 | Customer-Service-/Security-Tests | P1 | Commerce-Testfundament |
| 6 | E2E, Inhalte, Domain, Backup/Restore und Go-live | P1 | User-Go für externe/Produktionsaktionen |

---

## Wichtige Constraints und Entscheidungen

1. GalerieDuTemps bleibt Host-Produkt; keine separate Medusa-App und kein fremdes Admin-UI.
2. Der Medusa-/BorzSport-inspirierte Commerce-Kern wird nativ stabilisiert.
3. Kein weiteres Feature-Broadening vor Stabilitäts-, Test- und Betriebsabnahme.
4. Primäre UI-Sprache bleibt Russisch; technische Dokumentation darf Deutsch sein.
5. `main` ist Produktion und löst Coolify-Deployment aus.
6. Produktbilder benötigen ein persistentes Coolify-Volume.
7. Alte Spalten bleiben erhalten, bis der neue Runtime-Lifecycle mindestens einen stabilen Release durchlaufen hat.

---

## Verwendung

**Beim Start:**

1. `AGENTS.md`, `PROJECT_STATE.md`, diesen Log und den Masterplan lesen.
2. Projektidentität prüfen.
3. `git status`, Branch, Backup-Tag und letzten Commit verifizieren.
4. Nächstes offenes Arbeitspaket aufnehmen.

**Vor Session-Ende oder Wechsel:**

```bash
bash scripts/session-snapshot.sh done "<abgeschlossenes Paket>"
bash scripts/session-snapshot.sh
git add SESSION_LOG.md
```

Für den Commit, der den Session-Log selbst enthält, in diesem Dokument nur `HEAD` als Selbstreferenz verwenden.

---

### 2026-09-24 — Telegram-Produktliste lesbar und touchfreundlich

- Alte 9–11-px-Listenansicht und dekorative Produktnamenschrift durch semantische App-Typografie, kontrastreiche Metadaten, ausgeschriebene Status-Badges und gerundete Karten ersetzt.
- Suche, Filter und aufgeklappte Schnellaktionen auf 44-px-Touchziele und die bestehenden Hell-/Dunkel-Tokens umgestellt; Produkt- und Filterlogik unverändert belassen.
- Regressionstests für Typografie, Statusnamen, Suche und Filter ergänzt. 5/5 fokussierte Tests, TypeScript, scoped ESLint und Produktions-Build grün.


### 2026-09-24 — Produkt direkt aus Telegram löschen

- HEAD: bestätigtes Löschen im Produkteditor; aktive Admin-Prüfung und atomare Schutzprüfungen für verknüpfte Daten. Produkte mit Kanal-/VIP-/Bestellbezug bleiben erhalten; Ausblenden als Alternative. Keine automatische Änderung von Kanalnachrichten oder gemeinsam genutzten Storage-Dateien.
- 52 gezielte Tests und 4 echte PostgreSQL-Tests grün; TypeScript, Bereichslint und sechs mobile Browseransichten geprüft. Review ohne Blocker. Restgrenze: unmittelbar nach dem Pending-Check eintreffende Fotos können fehlschlagen, der Tombstone verhindert Wiederanlage.


### 2026-09-24 — CRM-Inbox für Telegram

- HEAD: Kartenstapel durch kompakte Gesprächsliste, Suche, Kanalfilter und sechs serverseitige Ansichten ersetzt. Vergleich: https://www.intercom.com/help/en/articles/6258745-the-inbox-explained und https://help.front.com/en/articles/2159 . Übernommen: klare Gesprächshierarchie, Status-/Zuständigkeitsansichten; eigene mobile Umsetzung ohne neue Bibliothek.
- Ursächliche Probleme: mehrere Blockabstände pro Eintrag, interne Quellenwerte, rohe Bot-Steuerdaten, Limit20 ohne Folgeseiten. Originaldaten unverändert; technische Inhalte in Details aufklappbar.
- 21 fokussierte Tests, 6 PostgreSQL-Integrationstests, TypeScript und Bereichslint grün; zwölf mobile Ansichten (Liste+Detail, 320/390/430 hell/dunkel) geprüft. Review mit anschließender Korrektur und Nachprüfung. Build/CI und Live-Smoke folgen im freigegebenen Release.
