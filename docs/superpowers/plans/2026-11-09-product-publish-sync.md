# Produktaufnahme und Veröffentlichung

> **For agentic workers:** Execute inline with systematic-debugging and test-driven-development. User requests implementation and has delegated routine implementation decisions.

**Goal:** Drei und mehr Bilder zuverlässig hochladen, leeren Pflichtnamen eingeben und ohne vorherigen manuellen Entwurf-Speicherschritt in Katalog und Kanal veröffentlichen.

**Architecture:** Gemeinsamer Produktdatensatz bleibt Quelle für Website/Mini-App. Temporäre versteckte Datensätze ermöglichen Fotos vor Veröffentlichung. Bestehendes Telegram-Postregister schützt vor doppeltem Versand; Fehler dürfen nicht als erfolgreiche Synchronisierung erscheinen.

**Tech Stack:** Next16/React19, PostgreSQL, Telegram Bot API, Vitest/Chrome.

**Spec:** Nutzerauftrag dieser Unterhaltung. App als zentrale Quelle; spätere Änderungen an bestehenden Kanalbeiträgen einschließlich Ausblenden vom Nutzer ausdrücklich bestätigt.

## Constraints

- Bestehender isolierter Checkout und Fixbranch; kein Main-Push/Deploy ohne Go.
- Keine echten Kanalnachrichten während automatischer Tests. Kontrollierter Provider für Versandtests.
- Produktberechtigungen, Bildvalidierung, Galerievergleich und Pending-Fotoschutz erhalten.

## Tasks

- [x] Uploadgrenze und Anzeige mit drei Bildern reproduzieren; Uploads bis bestehendem20MB-Bildlimit ermöglichen, einzelne Fehler verständlich anzeigen; Web-App-Queue wirklich serialisieren.
- [x] Platzhaltername bei manueller Neuerstellung nicht als eingegebener Titel behandeln; UI und Server verhindern Veröffentlichung ohne echten Namen.
- [x] Direktveröffentlichung ohne vorheriges Speichern mit aktuellen Formular-/Bildwerten prüfen; Katalogcache und Kanalübertragung verbinden, Teilfehler eindeutig melden und Duplikate vermeiden.
- [x] Gewünschten Umfang späterer Änderungen in gemeinsamen Synchronisierungsvertrag aufnehmen.
- [x] Gezielte Tests, Gesamt-DB-Tests, TypeScript/Lint/Build und Browserablauf ausführen, Review und Dokumentation, Branch sichern und Testressourcen entfernen.
