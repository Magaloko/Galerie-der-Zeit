# Admin-Bughunting und Bugfixes

> **For agentic workers:** Execute inline with systematic-debugging and test-driven-development. User explicitly requested investigation followed by implementation; no additional design approval is needed for restoring existing documented behavior.

**Goal:** Adminseiten und dazugehörige Aktionen breit prüfen, bestätigte Fehler beheben und mit Regressionstests sowie Browser-/DB-Nachweisen absichern.

**Architecture:** Bestehende Admin-/App-Routen und gemeinsame DB-Funktionen erhalten. Fehler an ihrer Ursache beheben, keine neue Oberfläche oder Funktionsausweitung. Private leere Testdatenbank und synthetische Daten; Live unverändert.

**Tech Stack:** Next.js16.2.6, React19.2.4, Auth.js5, PostgreSQL17, Vitest4, Chrome/Playwright.

**Spec:** Nutzerauftrag „Adminseite komplett überprüfen und bughunting machen danach bugfixing“; Ausgangsbefunde in `docs/senior-functional-audit-2026-11-09.md`.

## Global Constraints

- Kein Main-Push/Deploy ohne neues ausdrückliches Go; Arbeit im vorhandenen dedizierten Checkout/Featurebranch.
- Keine echten Zahlungen, Refunds, Mails, Bot-Nachrichten oder Produktionsdatenwrites.
- Migrationen additiv; historische Migrationen/Checksummen unverändert.
- Fehlgeschlagene Regression vor Implementierung nachweisen; Gesamtprüfung nach Änderungen.

## Review Focus

- Deaktivierung und Rollenänderung müssen bestehende Admin-Sitzungen einschränken.
- Gleichzeitige/wiederholte Buchungen dürfen Guthaben und Zahlung nicht verfälschen.
- Fehler von Schnellaktionen müssen sichtbar sein statt als Erfolg zu erscheinen.
- Manipulierte Formulare dürfen weder Berechtigungen noch Terminalzustände umgehen.
- Admin und mobile App müssen dieselben korrigierten gemeinsamen Funktionen verwenden.

### Task 1: Admin-Inventar und vertiefter Review

- [x] Bestehende 76 Adminseiten und gemeinsame App-Flächen dem vorigen Crawl zuordnen; Actions/API-Grenzen zusätzlich prüfen, unabhängigen Review einholen.
- [x] Zusätzliche konkrete Befunde und nicht ausführbare externe Abläufe dokumentieren.

### Task 2: Admin-Zugriffsschutz

Files: `src/lib/auth/config.ts`, `src/proxy.ts`, Admin-Benutzer-Actions; Tests neben vorhandenen Auth-Tests.

- [x] Regressionen für deaktivierte/geänderte Adminrollen, Login-API-Limit und Kunden-Redirects rot ausführen.
- [x] Bestehende Sessions gegen aktuellen Adminstatus prüfen, Matcher/Redirects korrigieren, Eingaben der Benutzerverwaltung prüfen.
- [x] Betroffene Tests grün ausführen.

### Task 3: Commerce und Buchungen

Files: Operations-Schnellaktionen, `src/lib/db/orders.ts`, `src/lib/db/loyalty.ts`, Checkout-Loyalty-Action, additive Migration122; echte DB-Tests.

- [x] Regressionen für Formaktionen/Fehleranzeige, konsistenten Paid-Status, Punkte-Einlösung/Gutschrift/wiederholte manuelle Buchung und konkurrierende Punkterabatte rot nachweisen.
- [x] Ursachen minimal korrigieren; Pending-Punktverpflichtungen bei Rabattvergabe berücksichtigen, bestehende Zahlungssperren erhalten.
- [x] Echte DB-/UI-Tests grün ausführen, Admin-Speicheraktionen erneut prüfen.

### Task 4: Weitere bestätigte Adminfehler

- [x] Befunde aus Task1 reproduzieren und mit fehlgeschlagenen Regressionen absichern.
- [x] Bestätigte Ursachen korrigieren und betroffene Komponenten/Actions testen; externe Versand-/Mailaktionen nur mit kontrollierten Providern.

### Task 5: Gesamtverifikation und Übergabe

- [x] Vollständige Tests mit frischer DB, TypeScript, Bereichslint, Build und Browser-Smoke ausführen.
- [x] Unabhängiges Diff-Review, wichtige Befunde mit Regression beheben.
- [x] Prüfbericht und PROJECT_STATE aktualisieren, Featurebranch sichern, Testressourcen/Secrets entfernen.

Progress is recorded in `docs/admin-bughunt-2026-11-09.md`; historical audit evidence is reused rather than counted as a new run.
