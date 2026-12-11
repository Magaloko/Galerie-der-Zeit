# Globale Admin-Einstellungen strukturieren

Status: Vom Nutzer am 14. November 2026 freigegeben.

## Ziel

Vorhandene globale Einstellungen nach Aufgaben auffindbar machen. Die russische Oberflächensprache, kompakten Einstellungszeilen und bestehenden Designvariablen bleiben Grundlage.

## Ansätze

1. Nur die vorhandenen drei Gruppen umbenennen: klein, behebt aber die versteckten und fachlich vermischten Einträge nicht.
2. Sichtbare fachliche Gruppen mit direkten Links und Abschnittsankern: empfohlen; verbessert die Orientierung ohne Umbau der Speicherlogik.
3. Alle Formulare auf neue Routen verteilen: aufwendiger und verändert die bisherigen gemeinsamen Speichervorgänge. Für diese Strukturänderung nicht vorgesehen.

## Vorgeschlagene Übersicht

- Компания и продажи (Firma & Verkauf): Firmendaten; Zahlungsanbieter; Auszahlungen / Stripe Connect; Versand.
- Сайт и оформление (Website & Gestaltung): Design; Marketingtexte; Cookie-Banner.
- Связь и помощник (Kommunikation & Assistent): Telegram-Bot; KI-Assistent.
- Доступ и безопасность (Zugang & Sicherheit): Administratoren; Zwei-Faktor-Authentifizierung.
- Клиенты и партнёры (Kunden & Partner): B2B-Kunden; Partner. Als bestehende Verwaltungszugänge mit eindeutigen Beschreibungen erhalten.
- Система и навигация (System & Navigation): Module; Bereiche; Menü; Systemzustand.

Alle Gruppen sind unmittelbar sichtbar. Die eingeklappte Sammelgruppe „Konfiguration / einmalig“ entfällt. Die Überschriften werden als echte Abschnittsüberschriften umgesetzt.

## Bestehende Unterseiten

Die Firmenseite enthält heute Firmendaten, SEPA-Auszahlungen, Stripe Connect, Cookie-Banner und Versand in einem gemeinsamen Formular. Diese Abschnitte erhalten stabile Anker und eine kleine Abschnittsnavigation. Die Übersicht verlinkt jeweils auf den passenden Abschnitt. Die Seitenüberschrift beschreibt den tatsächlichen Umfang. Zahlungsanbieter für den Shop und Stripe Connect für Partnerauszahlungen werden sprachlich klar unterschieden.

## Grenzen und technische Entscheidungen

Keine neuen Einstellungswerte, Datenbankänderungen oder Änderungen an Zahlungsanbietern. Bestehende Authentifizierung und gemeinsame Speicheraktion bleiben erhalten. Links verwenden weiterhin getModuleBase, damit /admin und /app funktionieren. Das E-Mail-Zustandsbanner bleibt sichtbar. Die Telegram-Kundeneinstellungen gehören nicht zu diesem Auftrag. Keine Veröffentlichung im Rahmen dieser Strukturänderung.

## Abnahme

Alle bisherigen Ziele bleiben erreichbar. Abschnittslinks führen zu ihrer benannten Einstellung. Prüfung beider Routenbasen, mobiler Breiten, bestehender Themes, Tastaturbedienung und sichtbarer Fokusmarkierung; außerdem TypeScript, Bereichslint und vorhandene relevante Tests. Keine produktiven Konfigurationsänderungen für die Prüfung.
