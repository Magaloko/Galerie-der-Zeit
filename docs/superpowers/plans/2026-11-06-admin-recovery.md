# Admin Recovery Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Vorhandene Admin-Recovery auf Google-main vervollständigen, Fehlerfall ohne benutzbare verwaiste Tokens.
**Architecture:** Bestehende Server-Action, benutzer-DB-Helper und Mailadapter; eigener bedingter Verwerf-Helper auf E-Mail+Token-Digest. Bestehende Galerie-Sitzungen unverändert.
**Tech Stack:** Next.js16.2.6, Auth.js5, PostgreSQL, Vitest, Brevo.
**Spec:** docs/superpowers/specs/2026-11-06-admin-recovery-design.md

## Global Constraints
- Original27 Dateien erhalten; sauberer vorhandener Worktree auf ee2da25, kein weiterer Klon.
- Kein Passwortreset/Versand/Deployment, keine Telegram- oder Google-Laufzeitänderung.
- Tests ausschließlich kurzlebiges PostgreSQL, niemals produktive DATABASE_URL.

## Review Focus
- Fehlerhafte Mailzustellung darf genau ihren eigenen Token entfernen, nicht einen späteren parallelen.
- Keine Bearer/Providerdetails in Logs; Bestätigung keine Zustellgarantie.
- Alte Einladungen, Digestablehnung, Replay und parallele Einlösung bleiben korrekt.
- Google-Login/Admin-TOTP unverändert; gehashte Ausstellung und kompatibler Consumer gemeinsam.
- Brevo401 bleibt echter Freigabeblocker für öffentlichen Betrieb, keine Erfolgsaussage ohne Versandabnahme.

## Task1: Vorhandene Recovery gezielt übernehmen
- [ ] Bestehende neun Recoverytests auf main zuerst rot ausführen.
- [ ] Genau Requestseite/Action, Adminlink und beide Token-Helper übernehmen; neun Tests grün.

## Task2: Versandfehler und konkurrierenden Token absichern
- [ ] DB-/Actiontests für fehlgeschlagenen Versand, abgewartete Invalidierung und neueren parallelen Token ergänzen; Fehlerfall rot bestätigen.
- [ ] benutzerSetupTokenVerwerfen(email,token) nur bei passendem Digest und Action-Fehlerpfad ergänzen; Tests grün.

## Task3: Verifikation und Abschluss
- [ ] Gezielte Auth-/Recoverytests, volle Suite, TypeScript, Bereichslint, Produktionsbuild, dynamische Seiten/CSP.
- [ ] Ein unabhängiges Review, erforderliche Fixes verifizieren, PROJECT_STATE und tatsächlichen Blocker dokumentieren.
- [ ] Lokalen überprüften Branch committen; Livefreigabe erst für konkreten Release, Mailkonto-Anmeldung weiter ausstehend.
