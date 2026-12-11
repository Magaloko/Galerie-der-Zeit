# Galerie du Temps – Umsetzung „Stücke zuerst“

## Entscheidung und Umfang

Nach dem Brainstorming wurden „Verfügbare Stücke entdecken“ und „Stücke zuerst“ gewählt. Der Nutzer bestätigte die mobile, anklickbare Vorschau und anschließend das kurze Design schriftlich mit „Ja so umsetzen“. Die Umsetzung erfolgt auf `feat/stuecke-zuerst-20261105` in der einzigen bestehenden Arbeitskopie `/opt/workspaces/GalerieDuTemps`; es entstand keine zusätzliche vollständige Projektkopie.

Die Startseite zeigt einen kompakten Markenkopf, kurze Einführung, vier verfügbare Stücke mit vollständigem Foto, Name und Preis sowie einen Kataloglink. Mobil stehen zwei Stücke nebeneinander, ab 1200 px vier. Persönlicher Kontakt und rechtliche Links bleiben unmittelbar erreichbar. Die Menünavigation funktioniert auch ohne JavaScript.

Lange Markenabschnitte, Hero-Slider, Newsletter, zusätzliche Tab-Leiste und schwebender Chat werden auf dieser Startseite nicht mehr eingebunden. Bestehende Zielseiten, Katalog, Produktdetails und Checkout bleiben funktional unverändert. Der frühere Startseiten-Override wird dort nicht mehr abgefragt; gespeicherte Landingpage-Inhalte und deren eigene URLs bleiben erhalten.

## Bestand, Bilder und Sicherheit

Eine eigene, auf vier Ergebnisse begrenzte Abfrage liest den aktuellen Bestand ohne gemeinsamen Cache. Sie schließt inaktive, unveröffentlichte, verkaufte, ausverkaufte, reservierte, versteckte und als Teaser geführte Stücke aus. Bevorzugte Stücke werden zuerst gezeigt, weiterer verfügbarer Bestand füllt die Auswahl auf. Unterstützte Fotoreferenzen entsprechen den vorhandenen Next-Bildquellen; bei unbrauchbarer alter Hauptbildreferenz wird ein geeignetes Galeriebild verwendet. Interne Einkaufs- und Reservierungsdaten werden nicht selektiert.

Die Seite wartet ausdrücklich auf die eingehende Anfrage, damit die bestehende CSP eine dazu passende Nonce für die Hydrierung erhält. Kunden, Partner und Administratoren erhalten ihren bisherigen Kontobereich als Link. Vorhandene Cookie-Funktionen bleiben erhalten; auf der neuen Startseite sitzt der Banner am unteren Rand, da dort keine mobile Tab-Leiste mehr vorhanden ist.

Russisch bleibt die Hauptsprache. Englische und kasachische Texte sind ergänzt; die bestehende deutsche Rückfallregel auf Russisch bleibt erhalten. Das vorhandene System verwendet weiterhin die konfigurierte Standardsprache für serverseitige öffentliche Seiten; eine vollständige neue Sprachumschaltung ist nicht Teil dieses Auftrags.

## Prüfung

- Vollständige Vitest-Suite mit echter, ausschließlich wegwerfbarer PostgreSQL-Testdatenbank: **981/981 Tests in 135 Dateien, keine Skips**. Die Testdatenbank liegt für den finalen Lauf in einem begrenzten temporären Speicher; keinerlei Produktionszugang.
- Gezielte Regressionen wurden zuerst rot beobachtet: fehlende neue Auswahl, öffentliche statt interner Datenfelder, Anfragebindung/rollenabhängige Kontolinks und Fallback bei ungeeigneten Bildreferenzen. Der vollständige abschließende Lauf enthält die grünen Regressionen.
- Die unabhängige Codeprüfung fand Anfrage-/CSP-Bindung, Kontoziele, veralteten Bestandscache und ungeprüfte Fotoreferenzen. Diese Befunde wurden behoben. Auch der kleine Testhinweis zum konkurrierenden Landingpage-Override wurde ergänzt.
- Gerenderte Originalkomponente mit langen Testnamen und öffentlichem Bildmaterial bei 320/390/768/1440 px: kein horizontaler Überlauf, Bilder vollständig, Tastaturmenü bedienbar, Cookie-Kontrolle mindestens 44 px. 16 Kombinationen aus Bildschirmbreite und vorhandenen hellen/dunklen Tokens bestanden. Diese Layoutprüfung nutzte Systemschrift-Fallbacks; der Produktionsserver wird zusätzlich mit seinen echten gebauten Assets geprüft.
- TypeScript und ESLint für alle sieben geänderten TS/TSX-Dateien sind grün. Zeilenenden wurden für Linux normalisiert; die anschließende Diff-Prüfung ist grün.
- Produktionsbuild mit Next.js 16.2.6 erfolgreich; `/` ist dynamisch. Sentry-Upload/Release wurden mangels Token in der isolierten Buildumgebung erwartungsgemäß übersprungen.
- Echter gestarteter Standalone-Produktionsbuild über einen lokalen SSH-Tunnel: HTTP 200, Header-Nonce entspricht dem HTML, verschiedene Anfragen erhalten verschiedene Nonces. Cookie-Banner hydriert, Auswahl „nur notwendig“ funktioniert, Einstellungen lassen sich über den Footer erneut öffnen und schließen. Keine JavaScript- oder CSP-Fehler. Der Banner sitzt am unteren Seitenrand. Der Server erhielt ausschließlich eine absichtlich nicht erreichbare lokale Platzhalter-Datenbankadresse, da die vorhandene Startprüfung die Variable voraussetzt; keine Produktionszugangsdaten.

Frühere Testversuche trafen die bestehende 10-Sekunden-Grenze beim Schemaaufbau sowie eine Bereitschaftsrace des vorhandenen Testcontainers: dessen temporärer Unix-Socket war schon bereit, der endgültige TCP-Dienst noch nicht. Der abschließende Lauf verwendete eine ignorierte Kopie des Teststarters mit TCP-Prüfung und CLI-Zeitgrenzen von 60 s für Hooks/30 s für Tests. Das Projekt-Testskript und die globale Testkonfiguration wurden dafür nicht geändert.

## Stand und Grenzen

Keine Migration, keine Produktdatenänderung, keine Telegram-Nachricht und keine Import-Aktivierung. Der produktive Stand bleibt `c2c622ed02cb8af37d00e9ac6e86a743cccbc4dd`; ein Merge nach `main` und der damit ausgelöste Coolify-Rollout benötigen das gesonderte ausdrückliche Go gemäß `AGENTS.md`.

Die Build-/Browserumgebung erhält keine Produktionsdatenbank-Zugangsdaten. Bestandsregeln werden gegen die isolierte echte Testdatenbank geprüft; Bilder, Layout und Bedienung gegen gerenderte Komponenten beziehungsweise den gebauten Server. Eine authentifizierte native Telegram-Geräteabnahme ist unverändert offen und gehört nicht zu dieser Startseitenänderung.

## Technische Entscheidungen

- Bestehende einzelne Arbeitskopie und neuer Featurebranch statt einer weiteren Kopie: folgt der vorherigen Bereinigungsvorgabe; gleichzeitige Änderungen in dieser Kopie wären dadurch nicht isoliert, der saubere Ausgangszustand wurde geprüft.
- Anfragefrische Auswahl statt Katalogcache: bestehende direkte Telegram-Ausblendungen invalidieren nicht durchgehend dessen Tags. Das kostet eine kleine, auf vier Stücke begrenzte Abfrage pro Seitenaufruf und vermeidet veraltete Angebote.
- TCP-Bereitschaft und längere Zeitgrenzen nur im ignorierten Prüfstarter: behebt die beobachtete Testumgebungs-Race, ohne fremde Testkonfiguration zu verändern. Die Suite wurde vollständig ohne Skips ausgeführt.
- Standalone-Vorschau ohne Produktionsdatenbank: ermöglicht die echte CSP-/Hydrierungsprüfung, bildet aber keine Live-Bestandsänderung über die gesamte Produktionskette ab. Dafür stehen die echten PostgreSQL-Regressionen und die spätere Rollout-Abnahme.

Keine aufgeschobenen Review-Befunde. Die Vorschau wird nach der Abnahme beendet; keine öffentliche zusätzliche Bereitstellung.

Prüfprotokolle und Arbeitsledger gesichert unter `/opt/backups/GalerieDuTemps/discovery-20261105T121220Z`.
