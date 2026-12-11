# Galerie du Temps: Stücke zuerst

Stand: 5. November 2026. Visuelle Richtung und dieser Umsetzungsumfang wurden im Chat bestätigt; anschließend ausdrückliches „Ja so umsetzen“. Umsetzung auf Featurebranch, Produktion noch nicht geändert.

## Ziel

Neue Besucher sollen sofort verfügbare Stücke entdecken können, ohne lange Marken- und Erklärungstexte durchgehen zu müssen. Die mobile Vorschau `work/galerie-stuecke-zuerst.html` ist die gestalterische Referenz. Russisch bleibt die primäre Kundensprache; die bestehende Mehrsprachigkeit wird berücksichtigt.

## Ansätze

- Kategorien zuerst: hilft beim gezielten Suchen, verlangt beim Erstkontakt aber eine zusätzliche Entscheidung.
- Stücke zuerst: zeigt unmittelbar konkrete Angebote. Vom Nutzer gewählt und nach Betrachtung der anklickbaren Vorschau bestätigt.

## Vereinbarte Darstellung

- Kompakter Markenkopf mit Galerie du Temps und Standort Almaty; ruhige Navigation.
- Kurze Überschrift „Доступно сейчас.“ mit höchstens einem Einführungssatz.
- Vier verfügbare Stücke zum Einstieg, mobil in zwei Spalten; auf größeren Bildschirmen sinnvoll mehr Platz nutzen.
- Je Stück ein vollständig sichtbares Foto, Name und korrekt formatierter Preis. Keine zusätzlichen Kategorie-, Epochen- oder Werbelabels in dieser Übersicht.
- Ein eindeutiger Link „Все доступные предметы“ zum bestehenden Katalog.
- Produktkarten öffnen die vorhandene echte Produktdetailseite. Eine Anfrage nutzt die bestehenden Kontaktmöglichkeiten; die bloße Textvorschau im Mockup ist keine neue Nachrichtenfunktion.
- Kurzer persönlicher Kontakthinweis und kompakter Footer mit den notwendigen rechtlichen Links.

## Entscheidungen für die Umsetzung

Die folgenden technischen Entscheidungen sind Vorschläge des Implementierers: Bestehendes Next.js-Projekt, Designvariablen, Spracheinstellung, Bildauslieferung und Produktlinks wiederverwenden. Nur veröffentlichte, für Kunden sichtbare, verfügbare und nicht reservierte Stücke aus dem aktuellen Katalog zeigen; bevorzugte Stücke zuerst, bei Bedarf mit weiteren verfügbaren ergänzen. Keine fest eingebauten Produktnamen, Preise oder Bilder aus der Vorschau.

Technische Präzisierung nach Codeprüfung: Die Startseite wird pro Anfrage mit aktueller CSP-Nonce gerendert. Ihre Auswahl liest den Bestand ohne gemeinsamen Cache, damit auch bestehende direkte Ausblendungen sofort greifen. Bildreferenzen werden vor der Auswahl gegen die konfigurierten Bildquellen geprüft; der Kontolink führt Kunden, Partner und Administratoren wie bisher in ihren jeweiligen Bereich.

Hero-Slider, Manifest, Atelier, Journal-Vorschau, Testimonials und Newsletter gehören nicht mehr in den ersten Einstieg dieser Startseite. Vorhandene Zielseiten bleiben erreichbar. Der bestehende Landingpage-Override muss bei der Umsetzung ausdrücklich berücksichtigt werden, damit die neue Darstellung wirklich greift; vorhandene Editorinhalte werden dafür nicht gelöscht. Notwendige Datenschutz- und Cookie-Funktionen bleiben erhalten. Die Startseite erhält keine zusätzlichen schwebenden Verkaufsaufforderungen.

## Grenzen und Abnahme

Keine Änderungen an Checkout, Zahlungen, Telegram, Adminabläufen oder Produktdaten; keine erfundenen Garantie- oder Echtheitsversprechen. Bei weniger als vier verfügbaren Stücken werden nur die vorhandenen gezeigt. Bei leerem Bestand oder Ladefehlern werden keine Angebote erfunden; es erscheint ein verständlicher Hinweis mit Kontaktmöglichkeit.

Prüfen: echte Links und Bilder, korrekte Verfügbarkeit, lange Namen und Preise, leere Auswahl, mobile Breiten ab 320 px, Desktop, Tastaturbedienung und vorhandene Sprachvarianten. Passende bestehende Tests, TypeScript, Bereichslint und Produktionsbuild vor einer Fertigmeldung ausführen. Änderungen und Prüfgrenzen im Projektstand dokumentieren.

Umsetzung zunächst auf einem Featurebranch mit prüfbarem Ergebnis. Ein Merge nach main löst Coolify aus und braucht gemäß AGENTS.md ein ausdrückliches Go für diesen Rollout.

## Projektbezug

Am 5. November lesend bestätigt: Remote `https://github.com/Magaloko/GalerieDuTemps.git`, Paket `galeriedutemps`, saubere Arbeitskopie auf `docs/development-state-20261105` bei `c87264e`. Betroffene Bereiche: `src/app/page.tsx`, `src/components/home/curated-selection.tsx`, öffentlicher Header/Footer und Produktabfrage in `src/lib/db/produkte-public.ts`. Vor Änderungen den dann aktuellen Branchstand und den Landingpage-Override erneut prüfen.
