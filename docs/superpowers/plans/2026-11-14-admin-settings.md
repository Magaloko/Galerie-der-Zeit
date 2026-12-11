# Admin Settings Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Globale Admin-Einstellungen in sechs sichtbaren fachlichen Gruppen zugänglich machen.
**Architecture:** Bestehende Serverübersicht und gemeinsames Firmenformular beibehalten. Direkte Abschnittsanker und lokale Navigation ergänzen; keine neue Speicherlogik.
**Tech Stack:** Next.js 16, React 19, Tailwind CSS 4, TypeScript.
**Spec:** ../specs/2026-11-14-admin-settings-design.md

## Global Constraints

- Russische Oberfläche; bestehende Designvariablen und SettingsRow verwenden.
- Links weiterhin über getModuleBase für /admin und /app.
- Gemeinsame Speicheraktion und sämtliche Felder erhalten.
- Keine Datenbankänderungen, produktiven Writes oder Veröffentlichung.
- Vorhandene Arbeitskopie verwenden; eigener Featurebranch.

## Review Focus

- Beide Routenbasen: Links und Abschnittsziele müssen stimmen.
- Kleine Bildschirme: vollständige Bezeichnungen, kein horizontaler Überlauf.
- Tastatur: sichtbarer Fokus, alle Ziele erreichbar.
- Sticky Header: Abschnittsüberschriften nach Sprung sichtbar.
- Zahlungsanbieter und Partnerauszahlungen: sprachlich klar getrennt.

## Task 1: Übersicht und Abschnittsnavigation

**Files:**
- Modify: src/app/(admin)/admin/einstellungen/page.tsx — sechs sichtbare Gruppen.
- Modify: src/app/(admin)/admin/einstellungen/firma/page.tsx — Titel und Abschnittsnavigation.
- Modify: src/app/(admin)/admin/einstellungen/einstellungen-formular.tsx — stabile IDs und Scrollabstand.
- Modify: src/app/globals.css — lokal begrenzte Zeilenumbrüche und Fokus für die Übersicht.

**Interfaces:** getModuleBase() liefert die vorhandene Routenbasis; vorhandenes EinstellungenFormular behält seine Props und Speicheraktion. Neue Fragmentziele: company, payouts, stripe-connect, cookies, shipping.

- [x] Vorhandene relevante Tests als Ausgangsprüfung ausführen; Next.js-Dokumentation zu Links lesen.
- [x] Übersicht mit semantischen h2-Gruppen umstrukturieren, alle bestehenden Ziele erhalten; SEPA und Stripe Connect als getrennte Zeilen.
- [x] Auf Firmenseite kompakte Abschnittsnavigation und ehrliche Umfangsbeschreibung ergänzen; Formularabschnitte mit IDs und scroll-mt-28 versehen.
- [x] TypeScript, Bereichslint, bestehende relevante Tests und git diff --check ausführen.
- [x] Echte Komponenten mit CSS isoliert bei kleinen und großen Breiten, beiden Routenbasen, Fragmentnavigation und Tastatur prüfen. Keine Speichervorgänge auslösen.
- [x] Gesamtdiff prüfen und Projektstand dokumentieren. Lokale, reversible Umstrukturierung benötigt keine neuen Tests, die nur Linklisten oder Textanordnung spiegeln.

## Execution record

- Nutzer hat Entwurf und Umsetzung freigegeben. Umsetzung inline ohne weitere Auswahlfragen.
- Vorhandene Arbeitskopie und eigener Featurebranch statt zusätzlicher Projektkopie; dies entspricht dem dokumentierten Projektvorgehen.
- Task 1: complete — 24/24 Tests, TypeScript, Bereichslint und Diff-Prüfung grün; 16 Browserfälle bestanden. Unabhängiges Review ohne Befunde. Details und Prüfgrenzen im Bericht ../../admin-settings-2026-11-14.md.
