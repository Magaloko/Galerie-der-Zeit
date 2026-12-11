# Admin- und Produktrelease — 10. November 2026

Nach ausdrücklichem Nutzer-Go „Jetzt live schalten“ wurde [PR29](https://github.com/Magaloko/GalerieDuTemps/pull/29) regulär nach main gemergt. Produktiv läuft `308d39ae7edb9154258ac5dedc4d278c76c4c321`; dessen Dateibaum entspricht exakt dem geprüften PR-Head `e87944673959263dd258c64c8bb8b7c491a20bdd`.

## Ausgelieferter Umfang

Adminfehlerkorrekturen aus `docs/admin-bughunt-2026-11-09.md` sowie Produktaufnahme und Kanalsynchronisierung aus `docs/product-publish-sync-2026-11-09.md` sind live: serielle Mehrfachuploads mit 25MB-Actionlimit, leerer Pflichtname, direkte Veröffentlichung, anschließende Preis-/Text-/Hauptbild-/Sichtbarkeitssynchronisierung vorhandener Bot-Kanalbeiträge und persistenter Fehlerstatus mit sicherer Wiederholung. Die Kanalansicht verwendet weiterhin eine Hauptbildkarte; die vollständige Galerie liegt in der Mini-App.

## Freigabe und Sicherung

- Identität Magaloko/GalerieDuTemps und Paket galeriedutemps bestätigt, Arbeitsbaum vor Release sauber.
- Exakter PR-Head: Build, DB-Migrationsprüfung und vollständige Tests einschließlich Coverage erfolgreich; 1143 Tests in 163 Dateien ohne Skips. Frühere Browserprüfung: 9/9 Produktabläufe einschließlich drittem Bild über 1MB. Unabhängiger Review abgeschlossen.
- Frische private Sicherung `/root/backups/galeriedutemps/admin-20261110/sebo.dump`; SHA256 `cc7b7c0e250b15179631dad9a0e4d23e90386c486bdd8e55ef10cef9845ba35d`.
- Wiederherstellung in wegwerfbarer PostgreSQL17-Instanz erfolgreich: 89 Produkte, 3 Kunden, 4 Bestellungen; Browser-Proof-RLS erhalten. Migrationen122–125 anschließend einzeln erfolgreich auf den wiederhergestellten realen Daten geprüft. Testcontainer und temporäre DB-Zugangsdaten durch Cleanup entfernt.
- Rückfallimage `rollback/galeriedutemps:admin-before-20261110` bewahrt vorherigen produktiven Stand3393647. Frühere Sicherungen bleiben erhalten. Kein Restore auf Produktion ausgeführt.

## Tatsächlicher Rollout und Abschlussprüfung

Merge am10.November11:26:22UTC; Coolify-App13/`ifw5pynmog6mou09fo57wsk6`, Deployment4071/`zzbgpsfanb1wsldpd12nllbw`, automatisch per Webhook gestartet11:26:24UTC und erfolgreich beendet11:31:58UTC. Container `3740ffc09cd6` mit exakt dem Merge-Image um11:42UTC weiterhin healthy.

- Migrationen122,123,124,125 produktiv angewendet; jeweils Datei- und Ledger-SHA identisch. Migration120 unverändert,121 ebenfalls mit ursprünglichem SHA. Social-Provider-Constraint und Browser-Proof-RLS bestätigt.
- Kanalsyncspalten, aktivierter Kategorienhierarchietrigger, gültiger Loyalty-Index sowie tatsächliches25MB-Actionlimit aus dem gebauten Next-Manifest bestätigt.
- Vorher/nachher-Vergleich der Login-/Session-/DB-/URL-/Upload-Konfiguration und persistenten Mounts identisch; private Vergleichsdatei nach Prüfung gelöscht. Keine Secrets ausgegeben oder verändert.
- Öffentliche Admin-/Kundenlogin- und beide Recoveryseiten sowie Healthcheck HTTP200; Loginstyles geladen. Google und Telegram als Provider vorhanden, ebenso Passwort/social-complete. OAuth-Start für beide Provider mit korrektem Ziel, Callback, PKCE-S256, State und Nonce bestätigt; externe Zustimmung nicht durchlaufen.
- Live-Browser: Google-/Telegrambuttons und Passwort/Recovery sichtbar, Startseite und Katalog mit echten Produkten geladen. Healthcheck meldet Datenbank ok. Coolify meldet erfolgreichen Rollout; Startprotokoll bestätigt4 neue Migrationen.13 historische SHA-Abweichungen wurden wie bisher übersprungen, kein --force und keine historische Migration erneut ausgeführt.
- Ein zunächst fehlgeschlagener HTTP-Smoke beruhte auf dem Testskript: Es sendete zwei gleichnamige CSRF-Cookies statt wie ein Browser den letzten Wert zu übernehmen. Nach Korrektur der Cookie-Verarbeitung bestanden beide OAuth-Starts. Kein Anwendungspatch erforderlich.
- Lokaler Shellzugang zeitweise verzögert; read-only Abschlussprüfung vorübergehend über Coolify-Browserterminal, anschließend vollständige SSH-Prüfung erfolgreich. Keine Wiederholung des Deployments ausgelöst.

## Prüfgrenzen und Dokumentation

Keine echten Testnachrichten, Testnewsletter, Zahlungen oder Refunds und keine synthetischen Produkt-/Kontodatensätze auf Produktion angelegt. Telegramrechte waren zuvor read-only als Kanaladministrator mit Veröffentlichungsrecht bestätigt; Produktveröffentlichung/-änderung mit kontrolliertem Provider in den dokumentierten Browser-/Integrationstests geprüft. Echte Kanalzustellung und persönliche native Telegramabnahme werden damit nicht behauptet. Historische Kunden-/Finanzdaten wurden nicht automatisch korrigiert; verbleibende fachliche Altdatenprüfung und der außerhalb des Adminumfangs bekannte Kundenprofil-Payload-Befund bleiben getrennt offen.

Dieses nachträgliche Releaseprotokoll und PROJECT_STATE werden auf dem bisherigen Featurebranch gesichert; kein zusätzlicher Main-Push oder unnötiger zweiter Rollout. Lokale Prüfhelfer liegen unter `output/admin-release-20261110/`.
