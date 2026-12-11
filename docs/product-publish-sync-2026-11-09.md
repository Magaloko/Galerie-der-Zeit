# Produktaufnahme, Fotos und Kanalsynchronisierung

## Auftrag und Entscheidung

Gemeldet: In der App war das dritte Produktfoto nicht sichtbar; der vorgefüllte Name sollte leer und verpflichtend sein. Veröffentlichung soll ohne vorheriges manuelles Speichern als Entwurf erfolgen und das Produkt in Mini-App-Katalog und Telegram-Kanal zeigen. Der Nutzer hat zusätzlich bestätigt, spätere Änderungen einschließlich Ausblenden zu synchronisieren.

Bestehende Produktdaten und das Telegram-Postregister werden weiterverwendet. App/Katalog bleiben kanonisch. Neue, konkurrierende Veröffentlichungen verwenden den vorhandenen persistenten Versandclaim. Bekannte Nachrichten werden über ihre gespeicherte ID aktualisiert; Speichern erzeugt keine zusätzlichen Produktbeiträge. Ein zweites unabhängig gepflegtes Produkt im Kanal oder Versand nur über einen weiteren manuellen Schritt würde den Auftrag verfehlen.

Intern bleibt vorübergehend ein versteckter Datensatz für die Fotozuordnung nötig. Dafür ist kein manuelles Entwurf-Speichern mehr erforderlich. Vorschau und späteres Fortsetzen bleiben optional.

## Bestätigte Ursachen und Änderungen

- Live read-only: sechs Meldungen `Body exceeded 1 MB limit`, keine erreichten Upload-Action-Fehler. Next16 begrenzte Server-Actions standardmäßig auf1MB, während die vorhandene Bildpipeline20MB zulässt. Grenze auf25MB einschließlich Multipart-Overhead gesetzt; Bildvalidierung bleibt20MB.
- Normale App-Uploads starteten trotz Kommentar parallel. Gemeinsame Warteschlange serialisiert alle Auswahl-/Retryvorgänge. Abbruch verhindert auch den späteren Start wartender Dateien; Upload-Schaltflächen lösen kein versehentliches Produktformular-Submit aus.
- Telegram-Uploads übernehmen jedes bestätigte Bild sofort in die Galerie und zeigen Dateiname/Ursache bei Einzelfehlern; abschließender Serverabgleich bleibt erhalten.
- Generierte Namen wie `Черновик · …` zählen nicht als echte Eingabe. Namensfelder beginnen leer; Veröffentlichung prüft den Namen zusätzlich serverseitig. Der Webeditor übermittelt keinen versteckten Platzhalter als Namensfallback.
- Telegram veröffentlicht aktuelle Felder und Foto-IDs direkt. Web-/App-Vollformular erhält einen eigenen Veröffentlichungsbutton. Vorschau ist optional. Nach Veröffentlichung und anschließendem normalen Speichern bleiben Aktivität und Sichtbarkeit erhalten.
- Hidden-/Checkbox-Werte werden mit `getAll` ausgewertet: Ein vorangestelltes `false` überschreibt den angehakten Aktiv-/Featured-Schalter nicht mehr.
- Felder, Fotoabgleich, Pending-Receipt-Prüfung und Veröffentlichung laufen in einer gemeinsamen Produkttransaktion. Eine fehlgeschlagene Bildprüfung verändert bestehende sichtbare Produkte nicht.
- Neue Synchronisierung überträgt Name, Preis/Währung, Beschreibungsauszug, aktuelles Hauptbild und Verfügbarkeit an bestehende Kanalnachrichten. Kanalkarte verlinkt über den Bot in das Produkt; die vollständige Galerie und längere Beschreibung liegen im gemeinsamen Katalog. Keine Umwandlung der bestehenden Einzelbild-Kanalbeiträge in Fotoalben.
- Änderungen des russischen Grundtexts aktualisieren dessen bisher vorrangige Übersetzungswerte im Katalog. Andere Sprachen und ausdrücklich übermittelte Übersetzungsobjekte bleiben erhalten; die vorherige Abweichung wurde mit echtem PostgreSQL reproduziert.
- Bild-API und Telegram-Actions invalidieren den Katalog und synchronisieren nach Upload, Hauptbildwechsel, Sortierung und Löschung. Hauptbild-URL und Galerieflags werden beim Wechsel/Löschen unter Produktlock konsistent gehalten, auch bei Altbildern ohne Varianten.
- Quick-Hide, Listenaktionen und Veröffentlichung einzelner/mehrerer Entwürfe berücksichtigen Kanalsynchronisierung. Teilfehler werden angezeigt, ohne erfolgreiche Katalogänderungen als fehlgeschlagen zurückzurollen.
- Ausgeblendete/nicht verfügbare Produkte übertragen keine neuen Entwurfsdetails oder Fotos in den Kanal; der bestehende Beitrag zeigt nur den Verfügbarkeitsstatus. Teaser zeigen keinen privaten Preis. Bestand0 allein wird nicht als abgeschlossener Verkauf bezeichnet. Produkt- und Kuratorlinks bleiben bei verfügbaren Produkten erhalten.
- Syncstatus wird mit derselben Produktlock gespeichert. Bot-Lookup verwendet denselben Transaktionsclient, damit ein Pool mit nur einer Verbindung nicht durch einen verschachtelten Checkout blockiert wird.
- Mobile Aktionsleisten bekommen ausreichend breite Reihen für Vorschau, Speichern und Veröffentlichung. Die visuelle Browserprüfung hatte einen Überlauf durch den zusätzlichen Button gezeigt; der Abschluss prüft zusätzlich die Dokumentbreite.

## Fehlervertrag und Migration

Additive Migration125 ergänzt `kanal_sync_fehler` und `kanal_sync_am`. Bestehende Migrationen bleiben unverändert. Kanalfehler bleiben im Editor nach Neuladen sichtbar; Wiederholung bearbeitet bekannte Nachrichten-IDs. Unklar bestätigte Erstsendungen werden weiterhin nicht blind neu gesendet und verlangen Prüfung im Kanalbereich. Es wird keine atomare Transaktion zwischen PostgreSQL und Telegram behauptet.

Die App kann nur vom Bot verwaltete, im Register bekannte Kanalbeiträge bearbeiten. Manuell in Telegram geänderte Texte werden beim nächsten App-Abgleich durch die kanonischen Produktdaten ersetzt. Bildabgleich betrifft die bestehende Kanal-Produktkarte mit Hauptbild; alle Produktbilder erscheinen in der Mini-App-Galerie. Verteilungsfehler werden sichtbar wiederholt, kein neuer automatischer Cronjob wird vorausgesetzt.

Implementierung nach der lokal installierten Next16-Konfigurationsdokumentation sowie [Telegram Bot API: editMessageMedia](https://core.telegram.org/bots/api#editmessagemedia). Telegram-Kurzbeschreibungen sind wegen der Captiongrenze begrenzt; der Produktlink führt zum vollständigen Inhalt.

## Verifikation

- Fehler vor jeweiliger Korrektur nachgewiesen: fehlende Action-Grenze, Platzhaltername, zusätzlicher Veröffentlichungsklick, fehlender Kanalabgleich/Teilfehlerstatus, Checkboxauswertung, vorzeitig verstecktes Produkt, fehlende Bild-API-Hooks, Pool-/Statusgrenze und Hauptbild-/Löschinkonsistenz auf echtem PostgreSQL.
- 116 gezielte Tests in elf Dateien bestanden; TypeScript bestanden. Bereichslint:0 Fehler und2 bestehende React-Effect-Warnungen.
- Vollständiger lokaler PostgreSQL-Lauf nach den Zustands-/Sichtbarkeitskorrekturen:1142/1142 Tests in163 Dateien, keine Skips, Exitcode0. Danach wurde die zusätzliche Kuratorlink-Regression in den116 gezielten Tests erfolgreich geprüft. Der genaue abgegebene Commit wird zusätzlich vollständig durch die PR-CI geprüft.
- Unabhängiger Review: gemeldete Queue-, Veröffentlichungs-, Token-, Status- und Bildpfadfehler korrigiert; zuletzt angemahnte Batchwarnung ergänzt.
- Abschließender Linux-Webpack-Produktionsbuild Exitcode0. **9/9 echte Chrome-Abläufe** auf der gebauten Standalone-App bestanden: leerer Pflichtname, drei echte PNG-Uploads (drittes Bild über1MB), Direktveröffentlichung ohne voriges Speichern, Mini-App-Katalog/Galerie einschließlich tatsächlich geladenem drittem Bild nach horizontalem Scrollen, spätere Preis-/Text-/Hauptbildänderungen, persistenter Kanalfehler nach Reload und Wiederholung ohne Doppelpost, normale Bild-API für Hauptbild/Löschen, Ausblenden mit nicht mehr lesbarer öffentlicher Produktseite, direkte Web-/App-Veröffentlichung samt anschließendem Save und Reload mit erhaltenem Namen/Sichtbarkeit. Keine Seiten-/Hydrierungsfehler; zehn beobachtete Telegram-Editor-Actions jeweils HTTP200. Beide Editoren bei390px ohne horizontalen Überlauf, Screenshots visuell kontrolliert.
- Browserproben wurden an die tatsächlichen Grenzen angepasst: signierte synthetische Adminsession mit bestätigter Test-Telegrambindung; SDK/Auth-Gate simuliert, Produkt-Actions und normale Web-Anmeldung real. Galerieprüfung auf die Produktgalerie begrenzt statt gleichnamige ähnliche Produkte mitzuzählen. Next16-Streaming-NotFound anhand404-Marker und fehlender Produktdaten geprüft, weil die HTTP-Hülle200 sein kann. Auf abgeschlossene UI-/DB-Zustände gewartet statt einen offenen RSC-Response-Stream vorauszusetzen. Der alte `neu=1`-Parameter darf einen gespeicherten Namen nach Reload nicht leeren; dieser Fehler wurde separat vor der Korrektur im Browser reproduziert.
- Isolierter PostgreSQL17, synthetische Konten/Bilder und kontrollierter Telegram-Provider; keine echten Kanalnachrichten oder Produktionsdatenänderungen. Zusätzlich echte Integration rein lesend mit `getMe`/`getChatMember` geprüft: Bot gültig, Kanal konfiguriert, Bot Administrator mit Veröffentlichungsrecht. Eine echte Nachrichtenveröffentlichung/native Geräteabnahme wird daraus nicht behauptet.
- Abschluss10.November00:26UTC: Prüfprotokolle gesichert, Testcontainer, beide Serverkopien, SSH-Tunnel und lokale private Fixtures entfernt. Produktion weiterhin healthy3393647, keine synthetischen Datensätze produktiv; ursprüngliches Releasebackup erhalten.

## Auslieferung

Arbeitsbranch `fix/admin-bughunt-20261109`, aufbauend auf `c35a3b4` und bestehendem [Entwurfs-PR29](https://github.com/Magaloko/GalerieDuTemps/pull/29). Noch keine Main-Veröffentlichung. Prüfprotokolle unter `output/product-flow-20261109/`; private Fixtures entfernt. Frühere Adminprüfung ist unter `docs/admin-bughunt-2026-11-09.md` dokumentiert.
