# Mehrfachupload ohne automatischen Seitenverlust

**Ziel:** Mehr als zwei Produktfotos können gemeinsam oder nachträglich hochgeladen werden und bleiben in Webverwaltung und Mini-App erhalten.

**Befund und Design:** Im unveränderten Live-Image wurden fünf Fotos über1MiB plus ein späteres Foto erfolgreich gespeichert. In der Webverwaltung unterbricht der erste Service-Worker-Claim den Upload durch einen automatischen Reload. Derselbe Upload mit blockiertem Worker speichert acht Bilder; mit zugelassenem Worker folgen auf `PHOTO_UPLOAD_START` unmittelbar `PHOTO_CONTROLLER_CHANGE` und eine neue Seitennavigation. Die Galerie ist nicht auf zwei Bilder begrenzt. Die erste Workerübernahme darf keine aktuelle Seite neu laden; echte Aktualisierungen dürfen Produkteditorseiten unter `/app/produkte` und `/admin/produkte` nicht unterbrechen. Öffentliche Seiten behalten den einmaligen Reload bei echten Updates. HTML-Navigationen sind im bestehenden Worker bereits network-only. Listener werden beim Unmount entfernt. Keine Uploadgrenzen aufweichen, keine neue Speicherung oder Datenbankmigration.

**Ausführung:** Inline nach dem Writing-Plans-/TDD-Ablauf. Bestehende Arbeitskopie auf eigenem Fehlerbehebungsbranch verwenden.

- [x] Aktuelles Live-Image in isoliertem Netz mit synthetischer DB und blockierten externen Diensten prüfen; Fehler und Gegenprobe reproduzieren.
- [x] Sieben Ereignis-/Lifecycle-Regressionen ergänzen; sechs Fehler gegen unveränderten Code nachgewiesen.
- [x] Minimalen Reload-/Lifecycle-Fix in `src/components/pwa/service-worker-register.tsx` umsetzen und Regressionen sowie bestehende Upload-/Editortests prüfen.
- [x] Geänderten Produktionsbuild mit erlaubtem Service Worker, fünf initialen und weiteren Fotos, Reload und vollständiger Mini-App-Galerie prüfen; unabhängiges Review.
- [x] TypeScript/Lint/CI, Nachweise und PROJECT_STATE sichern, PR erstellen. Keine neuen Produktivtests oder Main-Bereitstellung ohne ausdrückliches Live-Go für diesen Fix.
