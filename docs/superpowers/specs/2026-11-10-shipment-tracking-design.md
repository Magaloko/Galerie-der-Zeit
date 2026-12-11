# Sendungsverfolgung und automatische Telegram-Versandnachricht

## Gewünschter Ablauf

Der Verkäufer gibt die Sendung bei der Post ab, erhält die Tracking-ID und öffnet die zugehörige Bestellung beziehungsweise Sendung im Adminbereich oder in der mobilen Verkäufer-App. Er erfasst Versanddienstleister, Tracking-ID und bei Bedarf einen individuellen HTTPS-Tracking-Link. Ein gemeinsamer Button „Als versendet speichern und Kunden informieren“ speichert den Versand und stößt die private Bot-Nachricht an.

Versandstatus, Trackingdaten, Zeitpunkt und verantwortlicher Verkäufer werden zusammen mit einem unveränderbaren Ereignisprotokoll gespeichert. Änderungen dokumentieren alte/neue Werte und verantwortliche Person. Ungültige oder fremde Bestellungen, stornierte/erstattete Zustände und unzulässige Rollen dürfen nicht versendet werden. Bestehende Zahlungs- und Bestandsregeln bleiben erhalten.

Der Kunde sieht beim erneuten Öffnen der Mini-App in seinen Bestellungen „Versendet“, Versanddatum, Versanddienstleister, Tracking-ID und den Button „Sendung verfolgen“. Nur der Eigentümer der Bestellung erhält Zugriff. Private interne Notizen und andere Kundeninformationen bleiben verborgen.

## Automatische Bot-Nachricht

Nach erfolgreichem Speichern wird die Versandnachricht dauerhaft zur Zustellung vorgemerkt. Inhalt: Bestellnummer, Versandbestätigung, Tracking-ID, Tracking-Link und direkter Einstieg in die eigene Bestellansicht der Mini-App. Versand findet nur an die bestätigte Kunden-Telegramverknüpfung entsprechend der bestehenden Benachrichtigungseinstellung statt.

Der Verkäufer sieht „Benachrichtigung ausstehend/gesendet/fehlgeschlagen/nicht möglich“. Wiederholtes Speichern erzeugt keine weitere identische Nachricht. Eindeutige Zustellfehler sind nachvollziehbar und wiederholbar; ein Verbindungsabbruch mit unklarer Telegram-Bestätigung wird separat zur Prüfung angezeigt und nicht blind nochmals gesendet. Eine externe Telegram-Zustellung wird nicht als atomarer Teil der Datenbanktransaktion behauptet. Eine echte nachträgliche Trackingkorrektur erzeugt ein dokumentiertes Änderungsereignis; die bereits gesendete Nachricht wird nach Möglichkeit aktualisiert beziehungsweise die Korrektur explizit kenntlich gemacht.

## Bestand und technische Richtung

Vorhanden: Trackingfelder an Bestellung und Fulfillment, Mini-App-Bestelldetail mit Trackinganzeige und Eigentumsschutz, Admin-/App-Formulare, Timeline/Audit und eine bestehende Versandnachricht. Heute speichern die Trackingaktionen ohne Statuswechsel; der Fulfillmentpfad aktualisiert den Status, stößt aber die Versandnachricht nicht an. Der andere Statuspfad sendet best-effort und protokolliert Sendefehler nur im Log. Diese Pfade werden über einen gemeinsamen Versandservice verbunden.

Ansätze: die vorhandenen getrennten Schreibpfade jeweils direkt senden lassen wäre einfach, ließe aber Fehler, Mehrfachklicks und unterschiedliche Oberflächen uneinheitlich. Vorgesehen ist deshalb ein gemeinsamer transaktionaler Versandablauf mit dauerhaftem Benachrichtigungsauftrag und sichtbarem Zustellergebnis; bestehende bezahlte-Bestellung-Queues dienen als Muster, ohne Payment-Effekte mit Versandereignissen zu vermischen.

## Abgrenzung und noch abzustimmender Punkt

Der Auftrag betrifft den vom Verkäufer bestätigten Versand und einen Link zur Verfolgung beim Versanddienstleister. Automatisches Importieren von Zwischenstationen oder Zustellbestätigungen des Versanddienstleisters ist damit noch nicht vorgesehen. Pro Sendung werden eigene Trackingdaten geführt; die einfache Gesamtsendung bleibt der vorhandene Standard, eine neue Teilversandfunktion wird nicht stillschweigend eingeführt.

Der Nutzer präzisiert den beschriebenen Ablauf: Versand erfolgt überwiegend aus Österreich mit der Österreichischen Post. Diese ist deshalb Standard; aus der Sendungsnummer wird ein Link zur offiziellen Post-Sendungssuche erzeugt (`https://www.post.at/v2/tnt/sendungssuche?snr=…`). Andere Anbieter erhalten einen individuellen HTTPS-Link. Die ursprüngliche Annahme Kazpost/CDEK ist damit ersetzt. Die Umsetzung erfolgt auf dieser Grundlage; Produktionsdaten und echte Kundenmeldungen werden nicht zu Testzwecken verändert oder versendet.
