# VIP-Vorauswahl in der Telegram Mini App

**Datum:** 2026-09-21
**Status:** Zur Prüfung durch den Auftraggeber
**Basis:** `main` auf `467d42d`

## Ziel und bestätigte Entscheidungen

Ausgewählte Kunden sehen Fundstücke vor dem Ankauf in einer gemeinsamen VIP-Vorauswahl der Telegram Mini App. Mitarbeiter erfassen einen internen Angebotslink, schreiben und prüfen die Kundenkarte, laden Bilder selbst hoch und geben die Karte ausdrücklich frei. VIP-Kunden sehen weder den ursprünglichen Link noch eine Vinted-Verbindung. Sie können unverbindlich Interesse markieren; das ist weder Bestellung noch Reservierung. Ein gesondert gepflegter VIP-Richtpreis wird nur angezeigt, wenn er vorhanden ist. Ohne Preis bleibt „Interesse“ verfügbar.

Die Vorschau ist **kein Shop-Produkt**: Sie hat keinen Bestand, keinen Warenkorb, keinen Checkout und keine automatische Übernahme in den öffentlichen Katalog. Telegram-Kanal und Diskussionsgruppe sind nicht Teil der ersten Version.

## Ausgangslage und Ansatz

`sebo.sourcing_candidates` und `/app/preisanalyse` enthalten bereits interne Links und Einkaufskalkulationen. Dort sind Angebotspreis und erwarteter Verkaufspreis Pflichtfelder; ein Mitarbeiter kann daher nicht allein mit einem Link einen Entwurf speichern. Der öffentliche Produktkatalog verlangt Bestand und Veröffentlichung und ist für noch nicht gekaufte Stücke ungeeignet. Die Telegram Mini App besitzt verifizierte Kunden- und Admin-Sitzungen, aber noch keine VIP-Berechtigung. Der vorhandene Bildspeicher verwendet öffentliche URLs.

Die erste Version ergänzt deshalb einen **eigenständigen VIP-Vorschau-Datensatz** mit optionalem Verweis auf einen Sourcing-Kandidaten. Das erlaubt die sofortige Erfassung eines Links und trennt interne Beschaffungsdaten von der kuratierten Kundenkarte. Eine eigene VIP-Freischaltung hängt am bestehenden Kundenkonto. Bilder liegen in einem privaten Speicher und werden ausschließlich über einen autorisierten Auslieferungsweg geladen.

Die verworfenen Alternativen sind (a) ein unveröffentlichtes Shop-Produkt als Vorschau – damit würden Bestands- und Checkout-Semantik vermischt – und (b) ein privater Telegram-Kanal als Hauptoberfläche – dort wären Widerruf, Zugriffsprüfung, Interessenstatus und Trennung der internen Daten schwerer durchzusetzen.

## Mitarbeiterablauf

1. Ein mit Telegram verknüpfter aktiver `admin`/`superadmin` öffnet `/tg/admin/vip` und fügt den Angebotslink ein. Der Server validiert eine HTTPS-URL, erkennt die Plattform und legt einen **Entwurf** an. Doppelte kanonische Links werden angezeigt statt still mehrfach angelegt.
2. Die App darf aus dem URL-Pfad einen unverbindlichen Titelvorschlag ableiten. Sie ruft Vinted nicht ab und übernimmt weder fremde Texte noch Bilder automatisch. Beschreibung, Zustand und optionaler VIP-Richtpreis werden vom Mitarbeiter verfasst beziehungsweise geprüft. Der interne Einkaufspreis wird nie als VIP-Preis übernommen.
3. Der Mitarbeiter lädt eigene beziehungsweise zur Nutzung freigegebene Bilder hoch, ordnet sie und kontrolliert die Vorschau. Die Oberfläche verlangt eine Bestätigung, dass die Bildnutzung erlaubt ist. Vinted-Wasserzeichen und fremde Screenshots werden nicht automatisch entfernt; die redaktionelle Prüfung muss solche Bilder ausschließen.
4. „Für VIP freigeben“ ist eine separate Aktion. Sie verlangt Titel, Beschreibung, mindestens ein fertiges Bild und bestätigte Bildrechte. Nur dann wechselt der Status atomar von `draft` zu `visible`; Freigebender und Zeitpunkt werden protokolliert.
5. Der Mitarbeiter sieht Interessen pro Karte und kann sie jederzeit zurückziehen. Änderungen an sichtbarem Kundentext, Richtpreis oder Bildern setzen die Karte vor der Änderung wieder auf `draft`; erneute Freigabe ist nötig. Nach Ankauf kann ein reguläres Shop-Produkt separat erstellt werden; keine automatische Konvertierung.

Für die erste Version gelten nur die bestehenden Telegram-verknüpften Admin-Konten als Mitarbeiter. Eine schmalere Mitarbeiterrolle wäre ein eigenes Berechtigungsprojekt; niemand erhält allein für diese Funktion automatisch Admin-Rechte.

## VIP-Kundenerlebnis

Ein Admin schaltet ein vorhandenes, mit Telegram verknüpftes Kundenkonto ausdrücklich für VIP frei und kann diese Freigabe widerrufen. Die Mini App zeigt nur diesen Kunden einen Einstieg „VIP-Vorauswahl“ zu `/tg/vip`. Der Server prüft Sitzung, aktuelle Telegram-Kundenbindung und aktive VIP-Freischaltung bei jedem Lesen und jeder Interessen-Aktion neu. Ein versteckter Tab allein ist keine Zugriffskontrolle.

Die Karte enthält ausschließlich redaktionellen Titel, Beschreibung, Mitarbeiterbilder, optionalen Richtpreis mit Währung, einen Hinweis „Noch nicht angekauft; Verfügbarkeit und Preis unverbindlich“ und „Interesse“. Kein Quell-Link, Plattformname, Verkäuferprofil, Einkaufspreis, Versandkosten, Marge oder interne Notiz wird in HTML, JSON, Bild-Metadaten oder Kunden-Logs übernommen. Die VIP-Seite löst keine Anfrage an Vinted oder einen anderen Marktplatz aus.

Ein Kunde kann Interesse einmal markieren und wieder zurücknehmen. Wiederholte Klicks sind idempotent. Das Team sieht den verknüpften Kunden und Zeitpunkt; es erfolgt in der ersten Version keine automatische Nachricht an Kunden, kein Telegram-Post und keine Reservierung. Zurückgezogene Karten verschwinden sofort aus Feed und Kundendetail; historische Interessen bleiben intern nachvollziehbar.

## Daten und Zustände

- `sebo.vip_previews`: UUID, interne `source_url` und `source_platform`, optional `sourcing_candidate_id`, interne Notiz, kundenfähiger Titel/Text, optionaler `vip_price_amount` plus `vip_price_currency`, Status `draft | visible | withdrawn`, Ersteller, Freigebender, Freigabe-/Rückzugszeitpunkt und Änderungszeitpunkt. Kundenabfragen verwenden explizite öffentliche Spaltenprojektionen; sie lesen nicht `SELECT *` aus dieser Tabelle.
- `sebo.vip_preview_images`: UUID, `preview_id`, privater Objekt-Schlüssel, Reihenfolge, Medienformat/Größe und Upload-Zeitpunkt. Keine öffentliche URL wird gespeichert oder ausgegeben. Die Bildauslieferung prüft den aktuellen Vorschau-Status und die Berechtigung bei jedem Abruf.
- `sebo.vip_memberships`: eindeutige `customer_id`, Freigabe-/Widerrufszeitpunkt und verantwortlicher Admin. Der generische CRM-Status „VIP“ ist ausdrücklich **keine** Zugriffsberechtigung.
- `sebo.vip_interests`: eindeutiges Paar aus `preview_id` und `customer_id`, Markierungs- und Rücknahmezeitpunkt. Die Mutation bindet die Customer-ID ausschließlich aus der geprüften Sitzung, nie aus Client-Eingaben.

Die Tabellen bleiben wie andere interne Daten service-only per RLS; die Anwendung setzt zusätzlich serverseitige Rollen- und Objektprüfungen durch. Ein mit Sourcing verknüpfter Kandidat im Status `rejected`, `purchased` oder `received` wird nicht mehr als aktive Vorankauf-Karte ausgeliefert. Nicht verknüpfte Karten müssen Mitarbeiter manuell zurückziehen.

## Bilder und Fehlerverhalten

Die vorhandene Produktbild-Pipeline und der öffentliche Bucket dürfen für VIP-Medien nicht verwendet werden. Ein separater **privater** Bucket `vip-previews` wird vor dem Rollout eingerichtet; seine Service-Zugangsdaten bleiben serverseitig. Ein neuer Upload-Handler für Telegram-Admins prüft Rolle und Vorschau, beschränkt Dateityp, Größe und Bildanzahl, entfernt EXIF und speichert optimierte Varianten. Der private Medien-Handler streamt nur an aktive Admins oder berechtigte VIP-Kunden bei sichtbaren Karten, mit `Cache-Control: private, no-store`. Es gibt keinen öffentlichen Filesystem-Fallback. Fehlt der private Bucket oder schlägt der Upload fehl, bleibt die Karte Entwurf.

Schlägt eine VIP-Berechtigungsprüfung oder Datenbankabfrage fehl, wird kein Feed beziehungsweise kein Bild ausgegeben (fail-closed). Externe Links werden nicht serverseitig abgerufen; damit entstehen weder Scraping-Abhängigkeiten noch SSRF durch eingegebene URLs. Validierungs- und Speicherfehler erscheinen im Mitarbeiterformular, ohne interne Pfade, SQL-Daten oder Zugangsdaten preiszugeben. Ein Veröffentlichungsfehler hinterlässt keinen halb sichtbaren Datensatz.

## Abnahme und Tests

1. Admin legt nur mit einem gültigen HTTPS-Link einen Entwurf an, ergänzt selbst hochgeladene Bilder und Kundentext und veröffentlicht erst nach ausdrücklicher Prüfung. Ohne Pflichtinhalt oder bei fehlgeschlagenem Upload ist Veröffentlichung unmöglich.
2. Ein freigeschalteter Telegram-Kunde sieht alle sichtbaren Karten, den optionalen Richtpreis und „Interesse“. Ohne Richtpreis bleibt „Interesse“ nutzbar. Öffentliche Shop- und Checkout-Pfade enthalten die Karten nicht.
3. Gäste, gewöhnliche Kunden, widerrufene VIPs und fremde Telegram-Konten erhalten weder Feed noch Bildbytes; ein direkter URL-Aufruf umgeht das nicht. Aus Kundenantworten sind Quell-Link, Plattform, Einkaufspreis und interne Notizen ausgeschlossen.
4. Doppelte Interessen erzeugen nur einen aktiven Eintrag; Rücknahme und erneutes Markieren funktionieren. Ein Rückzug der Karte stoppt Feed, Detail, Bildauslieferung und neue Interessen sofort.
5. Migrationen laufen auf frischer PostgreSQL-16-Testdatenbank und auf bestehender Schema-Basis. Unit-, Integrations- und Auth-/Medien-Tests, TypeScript, Lint und Produktionsbuild bestehen. Vor einem Produktions-Push werden privater Bucket, persistente Speicherung, Authentifizierung und mobile Telegram-Darstellung kontrolliert geprüft.

## Nicht Teil der ersten Version

Automatisches Vinted-Scraping oder Kopieren fremder Bilder/Texte; automatische Preisberechnung aus Einkaufskosten; eigene Mitarbeiterrolle; Kunden-Direktnachrichten; Telegram-Kanal/Gruppe; Kauf, Anzahlung, Reservierung oder öffentliche Produktveröffentlichung; automatische Umwandlung nach Ankauf.
