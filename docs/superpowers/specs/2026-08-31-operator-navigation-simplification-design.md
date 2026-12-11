# Operator-Navigation vereinfachen

## Ziel

GalerieDuTemps bekommt einen eindeutigen, einfachen Einstieg für interne Operatoren. Die bestehende App-Ansicht unter `/app` wird die Standardansicht nach dem Login. Die klassische Desktop-Ansicht unter `/admin` bleibt vollständig erhalten und über den vorhandenen Umschalter erreichbar.

Die Änderung entfernt oder deaktiviert keine Fachfunktion und verändert keine Geschäftsdaten.

## Ausgangslage

- Es existieren zwei parallele Operator-Oberflächen: `/app` und `/admin`.
- `ADMIN_VIEW_DEFAULT` ist bereits `app`, der Rollen-Redirect nach dem Login führt Admins jedoch fest nach `/admin`.
- Das App-Menü zeigt standardmäßig alle 30 registrierten Module.
- In Produktion verwenden vier aktive Operatoren die Standardkonfiguration; niemand hat Module ausgeblendet.
- Mehrere fortgeschrittene Bereiche enthalten noch keine operativen Daten, während Kernbereiche wie Produkte, Bestellungen, Kunden, Leads und Journal bereits genutzt werden.

## Gewählter Ansatz

### Eindeutiger Login-Einstieg

Nach erfolgreichem Login werden `admin` und `superadmin` entsprechend der gespeicherten Ansichtspräferenz weitergeleitet. Ohne Präferenz gilt `/app`. Ein ausdrücklich angeforderter sicherer Callback innerhalb von `/admin` oder `/app` bleibt erhalten, damit Deep Links funktionieren.

Der vorhandene Umschalter setzt weiterhin die Präferenz und erlaubt jederzeit den Wechsel zur klassischen Ansicht.

### Kompaktes App-Menü

Die folgenden Module bilden den sichtbaren Kern:

- Bestellungen
- Statistik
- Produkte
- Inventar
- Kategorien
- Gutscheine
- Kunden
- Leads
- Nachrichten
- Journal
- Newsletter
- Einstellungen

Alle übrigen aktiven Module erscheinen in einem standardmäßig geschlossenen Bereich `Дополнительно`. Sie bleiben direkt erreichbar, können aufgeklappt und weiterhin über die bestehende Funktion `Разделы` individuell ein- oder ausgeblendet werden.

Globale Modulschalter und persönliche Einstellungen behalten Vorrang: deaktivierte Module erscheinen nirgends; persönlich ausgeblendete Module erscheinen auch nicht im erweiterten Bereich.

## Technische Grenzen

- Keine Datenbankmigration und kein Produktions-Backfill.
- Keine Änderung an Modul-Routen, Berechtigungen oder Fachlogik.
- `/admin` bleibt kompatibel mit Bookmarks und bestehenden Arbeitsabläufen.
- Die Modul-Registry bleibt die einzige Quelle für Schlüssel, Links, Icons und Beschriftungen.
- Die Kern-/Erweitert-Einteilung wird als testbare Metadaten beziehungsweise Hilfsfunktion in der Modul-/Menülogik definiert, nicht als zweite hartcodierte Komponentenliste.

## Fehlerverhalten

- Fehlt oder ist die Ansichtspräferenz ungültig, wird `/app` verwendet.
- Ein externer oder unsicherer Callback wird nie übernommen.
- Ist ein Kernmodul global deaktiviert oder persönlich ausgeblendet, wird es aus dem Kern entfernt.
- Ist der erweiterte Bereich leer, wird er nicht gerendert.

## Tests und Abnahme

- Unit-Tests für die Aufteilung aktiver Module in Kern und Erweitert.
- Unit-Tests für globale und persönliche Filterung.
- Routing-Test für Standard `/app`, gespeichertes `classic` und sichere Operator-Callbacks.
- Bestehende Menü-, Modul- und Authentifizierungstests müssen weiter bestehen.
- Lint und Next.js-Produktionsbuild müssen ohne Fehler enden.
- Nach Deployment müssen der neue Commit aktiv, der Container gesund und `/app` geschützt erreichbar sein.

## Nicht Teil dieses Abschnitts

- Fachmodule löschen oder global abschalten.
- Das klassische Sidebar-Layout umbauen.
- Medusa direkt integrieren oder Daten nach Medusa exportieren.
- Inhalte einzelner Fachmodule neu gestalten.
