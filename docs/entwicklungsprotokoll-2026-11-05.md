# Galerie du Temps: Entwicklungsprotokoll und Projektstand

Dokumentationsstand: **5. November 2026**. Zeitangaben in der Chronik sind ausdrücklich UTC; Berlin liegt im November eine Stunde voraus. Dies ist das Protokoll der Zusammenführung, Veröffentlichung und Bereinigung aus dieser Arbeitssitzung, keine neue vollständige Abnahme sämtlicher Shopfunktionen.

## Aktueller Stand

| Bereich | Bestätigter Stand |
|---|---|
| Projekt | Galerie du Temps, Vintage-/Antiquitäten-E-Commerce, Almaty/Kasachstan |
| Repository | [Magaloko/GalerieDuTemps](https://github.com/Magaloko/GalerieDuTemps), Paket `galeriedutemps` |
| Live-Anwendung | [galerie.apps.dadakaev.tech](https://galerie.apps.dadakaev.tech/) |
| Produktiver Commit | `c2c622ed02cb8af37d00e9ac6e86a743cccbc4dd`, Merge von [PR #21](https://github.com/Magaloko/GalerieDuTemps/pull/21) |
| Feature-Commit | `b23e0e4b2c6284b1caafa49644ca6bb9e00266cf`; sein Quellbaum entspricht dem veröffentlichten Merge |
| Betrieb | Coolify-Deployment `ak4ldlkmau2fbeqamiigco58` erfolgreich; Container gesund |
| Datenbank | Health-Prüfung erfolgreich; Migration119 angewendet und Prüfsumme geprüft |
| Kanalimport | Implementiert und ausgerollt, weiterhin deaktiviert; keine Aktivierung oder Webhook-Neuregistrierung in diesem Vorgang |
| Aktuelle Arbeitskopie | `/opt/workspaces/GalerieDuTemps`; nach Bereinigung genau eine registrierte Arbeitskopie |
| Technik | Next.js16.2.6, React19, TypeScript, PostgreSQL/Schema `sebo`, Telegram Bot/Mini App; optionale Dienste sind nicht allein durch ihre Codeintegration als aktiv bestätigt |

Erneute Live-Prüfung am **2026-11-05**: Container weiterhin auf dem genannten Commit, öffentliche Startseite, Katalog, Login und Telegram-Einstieg HTTP200. Anonyme Importverwaltung leitet zur Anmeldung um (307), Upload-Diagnose verweigert anonymen Zugriff (403). Beide Importtabellen besitzen RLS; Import bleibt ausgeschaltet. Exakter Prüfzeitpunkt und Ergebnisse: `live-verification-20261105.json` im geschützten Nachweisordner.

## Ausgangslage und Vorgehen

Die Entwicklung war auf acht registrierte VPS-Arbeitskopien verteilt. Mehrere enthielten nicht eingecheckte Änderungen; der lokale Hauptordner lag hinter GitHub und Produktion. Zunächst wurden alle HEADs, Branches, Indizes und veränderten/neuen Dateien gesichert und anhand von SHA256-Prüfsummen verifiziert. Zusätzlich wurde ein Git-Bundle mit Sicherungsreferenzen erstellt.

Als gemeinsame Basis diente der frisch abgeglichene produktive GitHub-Stand `7048774deaab06b84dd0cc7c9ea8803fc910111e`. Der Abgleich erfolgte nach Commit-Abstammung und tatsächlichen Dateiinhalten einschließlich normalisierter Zeilenenden. Alte Dateien wurden nicht pauschal über neuere Funktionen kopiert.

Der größte Teil der Admin-, VIP-, Operations-, Rate-Limit- und Release-Entwicklung war bereits integriert. Auch die beiden formal separaten Commits auf `codex/internal-ops-tracking` enthielten keine fehlenden Änderungen. Übernommen wurden nur die noch fehlenden Kanalimport-/Review-Funktionen und ausgewählte Verbesserungen der Kundenführung im Bot. Die [detaillierte Herkunftsmatrix](development-consolidation-20261103.md) hält die Entscheidungen pro Arbeitskopie fest.

## Zusammengeführte Funktionen

- Autorisierte Telegram-Kanalposts und bearbeitete Kanalposts können als dauerhafte Importentwürfe mit Album-/Nachrichtenreferenzen und Versionsstand verarbeitet werden. Exaktes internes Bot-Konto und numerische Kanal-ID bestimmen die Berechtigung.
- Der geschützte Admin-Review verlangt die Prüfung von Original, Fotos, Bildrechten, Preis, Währung, Zustand und Bestand. Erst danach entsteht atomar ein **versteckter, inaktiver Produktentwurf**. Veröffentlichung bleibt eine ausdrückliche Aktion im bestehenden Produkteditor.
- Doppelte Zustellungen und parallele Übernahmen erzeugen keine doppelten Produkte. Spätere Quelländerungen markieren erneuten Prüfbedarf, überschreiben aber keine manuell bearbeiteten Shopdaten. Fehler vor dauerhaftem Speichern liefern einen wiederholbaren Fehlerstatus.
- Produkt- und Bilddatensätze sowie die Quellverknüpfung werden gemeinsam transaktional gespeichert. Fehlgeschlagene Versuche können verwaiste Storageobjekte hinterlassen; deren Existenz ist nicht mit einem veröffentlichten Produkt gleichzusetzen.
- Bot-Antworten erhielten klarere Menü-/Kuratornavigation und direkte Bestellaktionen. Die bestehende Mini-App-Wunschliste `/tg/wunschliste`, der Alias `/favoriten`, Rollenmenüs, Privat-/Gruppengrenzen und Foto-Receipts mit Wiederholungslogik blieben erhalten.
- Vorhandene Adminoberfläche, geschützte Produktlöschung, Checkout- und Zahlungsabläufe wurden als Basis übernommen; daraus folgt keine neue Live-Freigabe zusätzlicher Zahlungsanbieter.

Die frühere Importmigration115 wurde bei der Zusammenführung zu **119** umbenannt, da115–118 bereits belegt waren. Bestehende Migrationen114–118 blieben unverändert. Migration119 legt `sebo.telegram_channel_drafts` und `sebo.telegram_channel_messages` an.

## Review und behobene Befunde

| Befund | Korrektur und Nachweis |
|---|---|
| Alter Importentwurf verwies auf einen nicht vorhandenen `/bearbeiten`-Pfad | Links und Weiterleitung zeigen auf den vorhandenen Produkteditor `/admin/produkte/:id`; exakte Weiterleitungsregression ergänzt |
| Löschen eines konvertierten Importprodukts lieferte einen rohen Fremdschlüsselfehler | Herkunftsschutz/`ON DELETE RESTRICT` bleibt erhalten; nur der konkrete neue Fremdschlüsselfehler wird in einen verständlichen Hinweis auf „Ausblenden“ übersetzt; Datenbank-Rollback erhält Produkt, Bilder und Herkunft |
| Deaktivierte Detailseite las vor der Aktivierungsprüfung neue Tabellen | Konfiguration wird vor dem Datenzugriff geprüft; Regression bestätigt ausbleibenden Tabellenzugriff |

Die neuen Prüfungen wurden vor den Korrekturen fehlschlagen gelassen und danach erneut erfolgreich ausgeführt. Unabhängige Code- und Regressionsreviews meldeten nach den Korrekturen keine blockierenden Befunde.

## Zeitlicher Ablauf

| Zeitpunkt (UTC) | Ereignis |
|---|---|
| 2026-11-03 20:10 | Verifizierte Sicherung der acht ursprünglichen Arbeitsstände und Git-Bundle angelegt |
| 2026-11-03 20:11–20:17 | Unveränderte Ausgangsbasis geprüft:924 Tests in127 Dateien erfolgreich, keine Skips |
| 2026-11-03 20:19–20:25 | Selektive Integration, gezielte Datenbank-/UI-Prüfungen und Review-Korrekturen |
| 2026-11-03 20:25–20:33 | Unabhängige vollständige Prüfung des unveränderten Integrationskandidaten |
| 2026-11-03 20:37 | Feature-Commit `b23e0e4` samt aktualisiertem Projektstand gesichert |
| 2026-11-03 20:39–20:47 | GitHub-Build, Datenbankmigrationen, Tests und Coverage erfolgreich |
| 2026-11-03 20:51:35 | Nach ausdrücklichem Nutzer-Go PR21 nach `main` gemergt: `c2c622e` |
| 2026-11-03 20:57:07 | Migration119 beim Containerstart automatisch angewendet |
| 2026-11-03 20:57:30 | Coolify-Deployment erfolgreich abgeschlossen |
| 2026-11-04 | Live-Revision, HTTP-Verhalten, Datenbank, Migrationshash und RLS read-only geprüft |
| 2026-11-04 00:33 | Nach Nutzerauftrag neun zusätzliche Kopien und alte Builddateien entfernt; Hauptordner auf Live-Commit gebracht |
| 2026-11-05 | Live-Stand erneut geprüft; dieses Protokoll und die aktuellen Statusabschnitte aktualisiert |

## Verifikation und ihre Grenzen

Freigabestand vom3.November2026, keine am5.November erneut ausgeführte Vollsuite:

- Vollständige isolierte PostgreSQL16-Suite: **960/960 Tests in133 Dateien**, ohne übersprungene Tests. Vorherige Basis:924/924 in127 Dateien.
- TypeScript, gezieltes ESLint für alle23 geänderten TS-/TSX-Dateien, Diff-Prüfung und Produktionsbuild jeweils Exit0. Alle29 Kandidatendateien blieben während der unabhängigen Prüfung per SHA256 unverändert.
- [GitHub-Build](https://github.com/Magaloko/GalerieDuTemps/actions/runs/41714559708) erfolgreich. [GitHub-Tests, Coverage und Datenbankmigrationen](https://github.com/Magaloko/GalerieDuTemps/actions/runs/41714559697) erfolgreich; beide Testdurchläufe jeweils960 Tests in133 Dateien.
- Die Coverage-Schwellen beziehen sich auf die explizit konfigurierten Module; die Coverage-Ausgabe ist **keine** Behauptung vollständiger Testabdeckung der Anwendung.
- Bekannte Buildhinweise: dynamische Upload-Dateitraces, fehlender Buildcache und nicht konfigurierter optionaler Sentry-Upload. Der Build lief mit Platzhaltern und ohne Produktionsdatenbank-Zugang.
- Kein authentifizierter nativer Telegram-Gerätetest, kein echter Live-Kanalimport und kein vollständiger neuer Produktivdatenbank-Restore in dieser Konsolidierungsrunde als verifiziert behauptet. Es wurden keine Kundenankündigungen oder Testnachrichten mit Produktionszugang versendet.

## Produktiver Rollout und Migration

Die bestehende Einstellung `RUN_MIGRATIONS_ON_BOOT=true` führte Migration119 beim Start des freigegebenen Containers automatisch aus. Frühere Aussagen „Migration noch nicht produktiv“ beschreiben ausschließlich den Vorbereitungsstand vor der Nutzerfreigabe.

Bestätigte Ledger-Prüfsumme: `537346fa2b1e118d1918d1284f66b209ff16b0b53f87128df5a4c83a792d18ca`. Ausführungszeit: `2026-11-03 20:57:07.521809+00`. Beide neuen Tabellen besitzen RLS. Schema-Bereitschaft bedeutet nicht Import-Aktivierung; `TELEGRAM_CHANNEL_IMPORT_ENABLED` ist weiterhin nicht auf `true` gesetzt.

## Bereinigung und Speicherplatz

Nach erneutem Vergleich von HEAD, Status, Originalindex und sämtlichen aufgezeichneten Quelldateihashes wurden acht zusätzliche registrierte Arbeitskopien entfernt: die sieben ursprünglichen Neben-Worktrees und der anschließend angelegte Integrations-Worktree. Außerdem wurde ein zusätzlicher älterer, nicht mehr funktionsfähig registrierter P0-Dateibaum entfernt. Dessen vollständiger Quellcode wurde vorher separat archiviert und geprüft; abweichende alte P0-Dateien wurden nicht als neue Funktionen in den aktuellen Produktstand übernommen.

Es blieb eine registrierte Arbeitskopie unter `/opt/workspaces/GalerieDuTemps`, nach der Bereinigung sauber auf `main`/`c2c622e`. Installierte Abhängigkeiten im Hauptordner blieben erhalten; alte Builddateien und die Abhängigkeiten der entfernten Kopien wurden gelöscht. Die heute vorgenommene Dokumentation benötigt keine weitere Arbeitskopie und wird auf einem separaten Dokumentationsbranch gesichert.

Gemessene Projektverzeichnisse vor Bereinigung: **5.218.308.096 Bytes**; verbleibender Hauptordner direkt danach: **1.056.292.864 Bytes**. Differenz: **4.162.015.232 Bytes**, rund 4,16 GB beziehungsweise 3,88 GiB. Dies ist die gemessene Verzeichnisbelegung dieser Bereinigung, keine aktuelle Gesamtspeicherbilanz des VPS und keine Löschung von Docker-Images, Datenbanken oder Produktbildern.

## Sicherungen, Belege und Wiederaufnahme

Geschützter Nachweisordner auf dem VPS:
`/opt/backups/GalerieDuTemps/consolidation-20261103-20261103T201029Z`.

| Datei/Gruppe | Zweck |
|---|---|
| `manifest.json`, `SHA256SUMS`, `repository.bundle` | Ursprüngliche HEADs/Branches, verifizierte Sicherungsdateien und Git-Historie; Sicherungsreferenzen unter `refs/backup/gdt-consolidation-20261103/*` |
| Unterordner `00-…` bis `07-…` | Staged-/Unstaged-/Binärpatches, Archive veränderter/neuer Dateien, Originalindizes und vollständige Quelldateimanifeste |
| `final-verification.json`, `final-*.log` | Tatsächliche Befehle, Exitcodes, Laufzeiten und Log-/Dateiprüfsummen der Freigabeprüfung |
| `commit-preservation.json`, `commit-result.json` | Erneuter Sicherungsabgleich und Feature-Commit |
| `live-verification.json`, `live-verification-20261105.json` | Live-Revision, Migration/RLS und HTTP-Zugriffstests |
| `cleanup-20261104T003156Z/cleanup-result.json` | Entfernte Pfade, verbleibender Checkout und Speichervergleich |
| `cleanup-20261104T003156Z/galerie-p0-checkout-source.tar.gz` | Zusätzlich archivierter historischer P0-Quellstand; zugehöriges Dateimanifest liegt daneben |

Sicherungen sind zur Wiederherstellung in einem separaten leeren Verzeichnis bestimmt. Zuerst Prüfsummen und Bundle prüfen, dann den gewählten Sicherungsref samt zugehörigem Patch/Dateiarchiv rekonstruieren. Einen alten Originalindex nicht in den laufenden aktuellen Checkout kopieren. Die vorhandenen Quellen-/Git-Sicherungen sind kein Ersatz für eine unabhängig verifizierte Sicherung und Wiederherstellung von Produktivdatenbank und Storage.

## Offen und nächste fachliche Schritte

1. Falls Kanalimport gewünscht: exakte numerische Quellkanal-ID und aktives internes Webhook-Konto bestätigen; Bildrechte, persistente Bildspeicherung und tatsächlichen Bot-Zugriff prüfen.
2. Vor Aktivierung eine aktuelle Datenbank-/Storage-Sicherung mit Wiederherstellungsnachweis sicherstellen. Migration119 ist bereits angewendet; ihre erneute ungeprüfte Ausführung ist kein Aktivierungsschritt.
3. Nur im gesondert freigegebenen Aktivierungsvorgang die drei Importvariablen gemeinsam korrekt setzen und die Telegram-Subscription auf `channel_post` sowie `edited_channel_post` prüfen/anpassen. Die Subscription wurde in diesem Dokumentationsvorgang nicht neu geprüft oder geändert.
4. Kontrollierten neuen Kanalpost und Edit sowie Admin-/VIP-/Kunden-/Gast-Zugriffe auf einem echten Telegram-Gerät abnehmen. Telegram liefert hier keinen historischen Backfill; während deaktiviertem Import quittierte Nachrichten werden nicht nachträglich automatisch importiert.

Weitere Details: [technischer Konsolidierungsnachweis](development-consolidation-20261103.md) und [Kanalimport-Ablauf und Aktivierung](telegram-channel-ingestion.md). Zugangsdaten, Bot-Tokens und private Kundeninhalte gehören nicht in diese Dokumentation.
