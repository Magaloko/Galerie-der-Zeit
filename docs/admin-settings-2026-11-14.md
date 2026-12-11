# Globale Admin-Einstellungen strukturiert — 14. November 2026

## Umsetzung

Nutzer hat die Gliederung freigegeben. Die Übersicht zeigt sechs offene Gruppen: Firma und Verkauf, Website und Gestaltung, Kommunikation und Assistent, Zugang und Sicherheit, Kunden und Partner sowie System und Navigation. Oberfläche weiterhin russisch, kompakte bestehende SettingsRow-Komponente.

Alle bisherigen Ziele bleiben erreichbar. Shop-Zahlungen, SEPA-Auszahlungen und Stripe Connect für Partnerkommissionen sind eindeutig getrennt bezeichnet. Firmendaten, Auszahlungen, Stripe Connect, Cookies und Versand besitzen direkte Abschnittsanker und eine lokale Navigation. Die Überschrift und der Hinweis auf das gemeinsame Speichern beschreiben den tatsächlichen Umfang des Formulars. Textumbrüche und sichtbarer Tastaturfokus sind für die Übersicht ergänzt.

Keine neue Speicherlogik, Migration, Authentifizierungsänderung oder Änderung produktiver Einstellungen. Vorhandene Arbeitskopie, Branch `ui/admin-settings-20261114`; keine zusätzlichen Projektkopien. Noch nicht veröffentlicht.

## Verifikation

- `npx tsc --noEmit --incremental false`: erfolgreich.
- ESLint für alle drei geänderten TSX-Dateien: erfolgreich, keine Ausgaben.
- Bestehende `admin-payment-hydration.test.tsx` und `payment-methods.test.ts`: 24/24 Tests in zwei Dateien bestanden; Ausgangsprüfung ebenfalls 24/24.
- `git diff --check`: erfolgreich.
- 16 isolierte echte Komponenten-/CSS-Browserfälle: beide Routenbasen /admin und /app, jeweils 320/390/768/1440 Pixel, mit hellem und dunklem Browser-Farbschema. Adminflächen verwenden weiterhin die vorhandene Operatorpalette.
- Je Fall sechs sichtbare Gruppen, 18 Zeilen, alle bisherigen Ziele sowie fünf Abschnittslinks geprüft. Keine Seitenüberläufe oder abgeschnittenen Zeilentexte. Sichtbarer Tastaturfokus; Sprungüberschriften liegen unter dem simulierten 64-Pixel-Sticky-Header. 17 bei deaktiviertem Stripe Connect sichtbare Formularfelder vorhanden.
- Unabhängiges Code-Review des gesamten Änderungenumfangs: keine handlungsbedürftigen Befunde und keine wichtigen Blocker.

Browsergrenzen: Die tatsächlichen Seiten und das tatsächliche Firmenformular wurden mit Projekt-CSS isoliert gebündelt. Next-Link, Routenbasis, E-Mail-Banner, Konfigurationslesen und Serveraktion wurden ersetzt; Beispieldaten, keine echte Sitzung oder Backendverbindung. Speichern wurde nicht ausgelöst und ist in der Vorschau gesperrt. Kein Next-Produktionsbuild, keine vollständige DB-Suite und kein Live-Smoke für diese lokale Darstellungsänderung.

## Bilder

- [Übersicht bei 390 Pixeln](verification/admin-settings-20261114/overview-390.png)
- [Firmenseite bei 390 Pixeln](verification/admin-settings-20261114/company-390.png)
