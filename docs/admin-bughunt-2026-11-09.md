# Admin-Bughunting und Bugfixes — 9. November 2026

## Arbeitsstand

Nutzerauftrag: Adminseite breit überprüfen, anschließend bestätigte Fehler beheben. Ausgangspunkt `810a9eb` / produktiver Anwendungscode `3393647`; Arbeitsbranch `fix/admin-bughunt-20261109`. Kein Main-Push und keine produktive Änderung.

Der vorherige breite Audit bleibt als Ausgangsnachweis erhalten: `docs/senior-functional-audit-2026-11-09.md`. Seine 221 Seitenaufrufe sind historische Nachweise und werden nicht als neue Tests ausgegeben. Zusätzlicher unabhängiger Review der Admin-Actions, DB-Identifier und aktuellen Korrekturen durchgeführt.

## Umgesetzte Korrekturen

| Bereich | Bestätigte Ursache / Korrektur |
| --- | --- |
| Admin-Sitzungen | Deaktivierte/gelöschte Admins und aktuelle Rollen werden beim Lesen bestehender JWTs gegen die DB geprüft; keine fortbestehenden Superadminrechte nach Herabstufung. |
| Loginlimit | Credentials-API tatsächlich im Proxy-Matcher; POSTs auf den drei Loginseiten begrenzt. Frei wählbarer User-Agent erzeugt keinen neuen Limit-Bucket. |
| Rollen-Navigation | Kunden werden von Admin/App/Affiliate zu ihrem eigenen Kundenbereich geleitet statt in eine Schleife. |
| 2FA-Backupcodes | Achtstellige Backupcodes funktionieren im Credentials- und Google-/Telegram-Bestätigungsfluss. Verbrauch per atomarem UPDATE; soziale Bestätigung nutzt denselben Transaktionsclient. |
| Kategorien | Hidden-/Checkbox-Kombination korrekt gelesen, Elternauswahl lässt sich explizit leeren. Zyklusguard prüft den endgültigen Transaktionszustand; gemeinsame Tabellenlock serialisiert Erstellen, Einzel- und Batchänderungen. Gültiger Elternwechsel im Batch bleibt möglich, Zyklus wird als Feldfehler angezeigt. |
| Newsletter und Journal | Feste SQL-Feldlisten schließen manipulierbare Identifier aus; Admin-Actions validieren Update-Daten zur Laufzeit. |
| Newsletter-Einwilligung | Erneute Anmeldung hebt eine Abmeldung erst nach neuer Bestätigung auf. Kundenflags werden nach expliziter Bestätigung konsistent erneuert; separate DNC-Sperre bleibt wirksam. |
| Newsletter-Empfänger | Kunden-DNC und Newsletter-Off beim Standardversand berücksichtigt; Segmentabmeldungen auch ohne Subscriber über vorhandenen Kundentoken wirksam. Subscriber-Abmeldung sperrt auch Segmentversand. |
| Newsletter-Versand | Strikter Mailvertrag statt verschluckter Providerfehler. Persistierter Empfängerclaim vor Versand verhindert parallele Duplikate; erfolgreiche Empfänger werden bei Wiederholung übersprungen. Fehler werden angezeigt, Kampagne bleibt wiederaufnehmbar. Nach Prozessabbruch oder fehlender DB-Bestätigung bleibt ein Pending-Claim zur manuellen Klärung bestehen. |
| Commerce-Formulare | Gemeinsame Client-Form erhält gebundene Server-Actions direkt; keine nichtserialisierbaren gewöhnlichen Callbackfunktionen mehr. Operations sowie 14 Formulare für Fälle, Vorschläge, Arbeitsverteilung und Playbooks korrigiert. Vier reproduzierte Detail-/Listenseiten-500 beseitigt; Fehler und Pendingzustand sichtbar. |
| Mobile App | Elf bestehende Navigationsziele für Commerce und 2FA-/Zahlungseinstellungen als gemeinsame Seiten eingebunden; vorher jeweils404. |
| Zahlungseinstellungen | Webhook-URLs erhalten denselben serverseitigen Basiswert für SSR und ersten Clientrender; reproduzierter React-Hydrierungsfehler418 beseitigt. |
| Zahlungsstatus | Adminwechsel pending→paid setzt auch den finanziellen Status. Erneutes Speichern von paid überschreibt Teilrefund nicht. Später Zahlungseingang nach Fulfillment erhält den Versandstatus und kann den Paid-Nachlauf abschließen. |
| Restzahlungen | Sechs echte DB-Regressionen unterscheiden offene Teilzahlung von bereits erfolgtem Teilrefund über erfolgreiche Refund-Datensätze; vollständige Restzahlung darf abschließen, Teilrefund wird bei Replay erhalten. |
| Manuelle Reservierung | Admin kann unbezahlte Banküberweisung/Abholung stornieren; aktive Onlineprovider und Anzahlungen bleiben geschützt. Automatische Ablaufpolitik für manuelle Zahlungsarten wird dadurch nicht geändert. |
| Bonuspunkte | SQL-Typfehler bei Einlösung beseitigt, Gutschriften erhöhen nutzbares Guthaben. Customer-Lock schützt konkurrierende Gutschriften/Einlösungen. Wiederholte manuelle Buchungen zulässig, orderbezogene Idempotenz erhalten. |
| Punkterabatte | Noch nicht verbrauchte Zusagen anderer Bestellungen werden unter Customer-Lock berücksichtigt, auch nach Zahlung vor abgeschlossenem Nachlauf. Manuelle Abzüge dürfen reservierte Punkte nicht verbrauchen. Positive Korrekturen historisch überbelegter Konten bleiben möglich. |
| Kaspi | Zahlungsbereitschaft nutzt zentralen fail-closed Shop-Guard; Notabschaltung gilt auch vor Kaspi-Claim. Webhook-Verarbeitung wird davon nicht gesperrt. |
| Bilder | Sharp erhält keine EXIF-Metadaten mehr; synthetische GPS-/Artist-Daten werden aus Original und Varianten entfernt. |
| QR-Scanner | Kamerafreigabe ausschließlich für die beiden Admin-/App-Loyalty-Scanseiten, auch im überschreibenden Proxyheader; Mikrofon/Geolokalisierung bleiben gesperrt. |
| Diagnose | `/api/test-loyalty` prüft Adminberechtigung vor jeder Datenbankabfrage. |
| Affiliate-Statistik | Auch von der Admin-Detailseite verwendete Aggregation: FILTER vor Integer-Cast, Datumsschritte im rekursiven Verlauf typgleich. Zwei echte SQL-Regressionen zuerst rot, danach grün. |

## Verifikation und Fortschritt

- Task1: Admin-Routen/Actions anhand Inventar und zusätzlichem Source-Review geprüft; unabhängige wichtige Befunde reproduziert.
- Task2–4: Korrekturen implementiert; fehlgeschlagene Regressionen vor dem jeweiligen Fix auf isoliertem PostgreSQL17 beziehungsweise echter React-/Sharp-/Auth.js-Grenze nachgewiesen. Testartefakte unter `output/admin-bughunt-20261109/`.
- Erster Gesamtlauf des Zwischenstands: 1077 bestanden, ein fehlgeschlagener UI-Test wegen geänderter 2FA-Beschriftung. Beschriftung kompatibel korrigiert; kein vollständig grüner Lauf für diesen Zwischenstand behauptet.
- Abschließend 60 gezielte Tests in zehn Dateien und TypeScript grün. Bereichslint: null Fehler, zwei vorhandene `set-state-in-effect`-Warnungen auf der Loginseite.
- Inventar: 323 Routen, davon244 Seiten und79 APIs. Der Admin-/App-Prüfumfang umfasst151 Seiten (76 Admin,75 App), einschließlich mit synthetischen Datensätzen aufgelöster Detailrouten.
- Vollständiger abschließender Lauf: **1105/1105 Tests in157 Dateien bestanden, keine Skips**, auf eigener Suite-DB getrennt von Browser- und gezielter Regressionstest-DB.
- Windows-Build wegen Host-Speicherdruck abgebrochen. Linux-Build mit zunächst2GB Heap ebenfalls zu klein; isolierter flacher Buildpfad mit4GB und Webpack erfolgreich, expliziter Exitcode0. TypeScript ebenfalls separat Exitcode0.
- Abschließender Crawl: **151/151 Seiten HTTP200**, keine Request-/Serverfehler. Alle elf zuvor fehlenden App-Ziele zusätzlich gezielt HTTP200.
- **29/29 echte Chrome-Browserprüfungen bestanden**: Rendering, Kategorie speichern/leeren, Notizpersistenz in Admin und App, Bestellung bezahlt markieren mit DB-Readback, befüllte Playbooks, Upload201 und Dateiabruf200 ohne EXIF, Kamerapolicy für beide Scanner, drei mobile Ansichten, Kundenredirect, Diagnose401, Sperre einer bestehenden Adminsession und Auth-Rate-Limit trotz wechselndem User-Agent.
- **9/9 Produkt-API-Prüfungen bestanden**: Admin erstellen201/ändern200/löschen204; anonyme/Kundenwrites und privater Zugriff403; manipulierte Verkaufssperre409; gelöschtes Produkt404. Zahlungssettings im echten Browser sowohl unter Admin als auch App200 ohne Seiten-/Hydrierungsfehler.
- Unabhängige Reviews lieferten unter anderem Kategorienhierarchie, Versandclaims, Teilrefund-/Punkte-Rennen und SSR-URL-Ursache; Korrekturen durch echte Regressionen und abschließende Gesamtprüfung abgesichert. Mobile Case-Inbox zusätzlich visuell geprüft.
- Zwischenzeitliche Browserproben wurden präzisiert: Kategorieeditor hat kein Bild-URL-Feld, ausgelassener Bildwert muss erhalten bleiben; Dokumentladen statt `networkidle` für die Dashboardprobe. Diese Anpassungen ersetzen keine Fehlerprüfung: echte Render-/Hydrierungsfehler wurden separat reproduziert und im Anwendungscode korrigiert.
- Finaler unabhängiger Review der letzten Zahlungs-, Affiliate- und Hydrierungsänderungen ohne neuen Blocker. Der Reviewer hat Source gelesen; die genannten Tests/Browserläufe wurden vom Hauptagenten ausgeführt.
- Abschluss21:55UTC: Testcontainer, zwei isolierte Serverkopien und beide SSH-Tunnel entfernt; lokale private Session-/DB-Fixtures gelöscht. Prüfprotokolle lokal unter `output/admin-bughunt-20261109/` gesichert. Originales Releasebackup bleibt erhalten. Produktion read-only weiterhin healthy mit Image3393647 und null synthetischen Auditkonten bestätigt; keine produktive Migration oder Bereitstellung.

## Migrationen und Grenzen

Additiv: `122_loyalty_manual_history.sql`, `123_category_hierarchy_guard.sql`, `124_newsletter_delivery_claims.sql`. Historische Migrationen unverändert. Keine automatische Neuberechnung historischer Punkte-/Refund-/Reservierungsdaten. Vor späterer Veröffentlichung müssen betroffene Altbestellungen und überbelegte Guthaben geprüft werden.

Die Testdatenbank ist eine neue leere PostgreSQL17-Instanz mit synthetischen Daten. Keine echten Zahlungen, Erstattungen, Auszahlungen, Mails oder Bot-Nachrichten. Simulierter Mailprovider bestätigt lokale Zustandsübergänge, keine reale Zustellung. Unklare Providerannahme nach Verbindungsabbruch kann ohne providerseitige Idempotenz nicht als genau einmal zugestellt bewiesen werden; Pendingfälle werden daher nicht automatisch erneut gesendet.

Der Kundenprofil-Payload-Befund des Gesamtaudits bleibt außerhalb dieser Admin-Korrekturen offen. Bereits gespeicherte Bilder wurden nicht nachträglich bereinigt. Echte persönliche Telegram-OIDC-Abnahme und native Geräteabnahme bleiben offen. Alle Seitenaufrufe und ausgewählte Aktionen wurden geprüft; daraus folgt keine Zusicherung sämtlicher denkbarer Kombinationen oder realer externer Integrationen.
