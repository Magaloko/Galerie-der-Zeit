# Telegram-Produkterfassung

Lokal umgesetzt nach Freigabe „Empfehlung folgen“.

## Bedienung

1. Im Admin-Bot „Добавить товар“ öffnen. Fotos eines Produkts als Album an den privaten Bot senden, zum Beispiel mit `Ваза` und darunter `120 EUR`. Alternativ einen leeren Entwurf im Editor anlegen.
2. Der Bot speichert immer einen versteckten Entwurf und meldet gespeicherte/empfangene Fotos. Ein Foto-Fehler bietet eine persönliche Wiederholungsaktion.
3. „Проверить черновик“ öffnet den Telegram-Editor. Preis, Währung, Kategorie, Zustand und Bilder prüfen. Unklare Preise bleiben unbearbeitet in der Beschreibung; eine nackte Zahl wird nicht als Preis geraten.
4. Speichern erhält den Entwurf. Die Veröffentlichung verlangt eine Vorschau und ausdrückliche Bestätigung. Noch laufende empfangene Fotos blockieren diesen Schritt; fehlgeschlagene Fotos werden in der Vorschau ausgewiesen.
5. Die Veröffentlichung vergleicht die bestätigten Bild-IDs mit der aktuellen Galerie unter einer Produktsperre. Bei Abweichung erneut laden und prüfen. Bereits veröffentlichte Produkte erhalten keine später eintreffenden Telegram-Fotos ohne vorheriges Verstecken.
6. Nach Veröffentlichung separat in den Kanal teilen oder das nächste Produkt anlegen. „Im Shop veröffentlicht“ und bestätigter Kanalversand sind getrennte Zustände.

## Technische Änderungen

- Explizite Währung KZT/EUR/USD/RUB und Nachkommastellen. Mehrdeutige Trenner werden nicht geraten.
- Migration **118_telegram_photo_receipts.sql** speichert Fotoeingänge und Albumzuordnung; keine Bot-Tokens. Vor Code-Rollout anwenden, da auch der Editor diese Tabellen liest.
- Bot-ID, Chat-ID und Nachrichten-ID identifizieren den Eingang. Gruppen-/Produktsperren und Transaktionen verhindern doppelte Produkt-/Bildzeilen bei erneuter Zustellung.
- Späte Bildunterschriften ändern nur unberührte versteckte Entwürfe. Gelöschte Produkte bleiben als Verweis erhalten und werden nicht durch Wiederholung neu angelegt.
- Alte direkte Veröffentlichungsaktionen führen zur Prüfung. Servervalidierung ergänzt die Formularprüfung; partielle Bearbeitung übernimmt keine Schema-Standardwerte für ungesendete Felder.

## Prüfgrenzen vor Veröffentlichung

Lokale Verifikation: 243 Tests in 38 Telegram-bezogenen Testdateien bestanden; abschließendes `tsc --noEmit` und ESLint über alle geänderten TS/TSX-Dateien erfolgreich. Unabhängige Codeprüfung ohne verbleibenden blockierenden Befund.

Keine Live-Nachrichten, Produktionsmigration oder Veröffentlichung ausgeführt. Die lokale Docker-Engine antwortet seit dem vorherigen Speicher-/Dateisystemfehler nicht zuverlässig. Migration118 und tatsächliche PostgreSQL-Parallelität müssen vor dem Rollout in einer funktionierenden Testdatenbank geprüft werden; gemockte Transaktionstests ersetzen dies nicht.

Telegram-Geräteabnahme: Album mit mehreren Fotos; verspätete Bildunterschrift; ausgefallener Upload und Wiederholung; EUR-Nachkommastellen; Editor während weiterer Albumbilder öffnen; Vorschau aktualisieren; Veröffentlichen; Kanalversand; zurück zum nächsten Artikel.

Empfangszahlen beziehen sich auf bereits eingegangene Telegram-Nachrichten, nicht auf eine vorab bekannte Albumgesamtzahl. Wiederholte Bildverarbeitung kann ungenutzte Storage-Dateien hinterlassen; die Datenbankeinträge bleiben dedupliziert. Es gibt keinen zusätzlichen Hintergrunddienst: Wiederaufnahme erfolgt durch Telegram-Neuzustellung oder die Wiederholungsaktion.
