# Kompakter Produkteditor — 11. November 2026

Der Nutzer wünscht anhand seines Telegram-Screenshots vier Bereitschaftsindikatoren in einer Zeile und eine deutlich kleinere Aktionsfläche, damit mehr Produktfelder sofort sichtbar sind.

Umgesetzt: kurze Foto-/Preis-/Kategorie-/Name-Indikatoren mit automatischen Häkchen; bestehende Validierung bleibt die Quelle. Wiederholte sichtbare Fehlpunktliste im Footer entfernt, zugängliche Beschreibung des Publikationsbuttons erhalten. Speicherstatus und Entwurflink teilen sich eine Zeile. Header, Kartenabstände und leerer Fotobereich kleiner; Buttons44px hoch mit14px-Text. Feedback bleibt sichtbar und scrollbar, Pending-Intake blockiert weiterhin Veröffentlichung, Status/Save/Publish/Hide bleiben funktional unverändert.

42 vorhandene Editor-/Modelltests bestanden; nur Erwartungen an die nun kurzen, zugänglich beschrifteten Indikatoren angepasst, keine neuen spiegelnden Layouttests eingeführt. TypeScript, Bereichslint und Diffprüfung grün. Unabhängiger Review ohne wichtige/kritische Befunde. Kleine bekannte Kopplung: die Indikatoren beziehen sich auf bestehende russische Validierungsmeldungen, weshalb Änderungen an deren Wortlaut gemeinsam geprüft werden müssen.

Lokale Browservorschau rendert die echte geänderte TSX-Komponente mit generiertem Tailwind-/Admin-CSS des Projekts. Next-Router und Serveraktionen sind als reine Vorschaugrenzen gemockt; keine Produktivdaten oder externen Dienste verwendet. Auf320/390/590px: vier Indikatoren auf identischer Höhe, keine abgeschnittenen Labels, kein horizontaler Überlauf; Bereitschaft78px, Dock147px, Buttons44px/14px. Namenseingabe aktualisiert Bereitschaft; vollständige Testdaten erlauben Veröffentlichung. Screenshots/Messwerte unter `docs/verification/compact-editor-20261111/`.

Keine Datenbank-, Storage-, Auth- oder Kanaländerung. Noch nicht veröffentlicht; vollständige GitHub-CI wird im PR ausgewiesen. Produktiver Stand bleibt72cae4f, Veröffentlichung nach separatem Go.

## Zweite Vorschau nach Nutzerfeedback

Kopfleiste mit kleinem Editor-Symbol und Status rechts, tatsächlicher Artikelcode optional statt Platzhalterzeile. Erfüllte Punkte erhalten grünen Hintergrund mit dezenter Umrandung/Glanz und Häkchen. Upload horizontal und kompakt; hochgeladene Anzahl bleibt oben sichtbar, vollständige Galerie mit denselben Hauptbild-/Lösch-/Sortieraktionen folgt unter den Hauptfeldern. Pflichtkategorie vor optionaler Währung. Auf390×744px bleiben Name, Preis und alle Kategorienbuttons auch mit bereits vorhandenem Bild vollständig über dem Dock.320/390/590px ohne Überlauf oder abgeschnittene Labels; automatische Bereitschaft und Publikationsfreigabe erhalten. Delta-Review ohne wichtige/kritische Befunde. Neue Vorschau-Screenshots `header-v2-empty.png` und `header-v2-ready.png`; kein Live-Rollout beauftragt.

## Kategorien mit SVG

Kompakte Kategoriebuttons in einer horizontal scrollbar verfügbaren Zeile: lokale Lucide-SVGs für Möbel, Licht, Schmuck, Keramik, Textil, Kunst, Küche und Dekor; neutrale Tag-Ikone für weitere Kategorien. Text und zugänglicher voller Name bleiben erhalten. Auswahl mit korallfarbiger Umrandung und Häkchen, unveränderte numerische ID-/Abwahllogik.42 vorhandene Tests, TypeScript und Bereichslint grün. Mobile Browserprüfung320/390/590px bestätigt SVGs für acht Kategorien, Auswahl/Abwahl, Bereitschaft und fehlenden Seitenüberlauf; Pflichtfelder bleiben auf390×744px über dem Dock. Screenshots categories-svg-empty.png/categories-svg-ready.png. Serveraktionen nur gemockt; keine produktiven Datenänderungen. Noch nicht veröffentlicht.
