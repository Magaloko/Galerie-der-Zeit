# Ursprüngliches Logo-Hero auf der Hauptseite

Nach wiederholter Beanstandung des fehlenden Heros wurde zunächst eine lokale, anschließend eine separate öffentliche Vorschau mit der originalen Komponente bereitgestellt. Der Nutzer beauftragte danach den Umbau mit „Dann Bau um“. Die Hauptseite erhält das dauerhaft sichtbare Hero mit beiden Logo-Farbwelten und Spotlight vor den verfügbaren Produkten. Eine automatische Dreisekunden-Ausblendung oder ein Besuchsspeicher werden nicht übernommen. Der kompakte Kopf und der separate Katalog bleiben erhalten. Spezifikation und Plan stehen unter `docs/superpowers/`.

## Umsetzung und Verifikation vor Freigabe

- Vorhandene `HeroLogoSpotlight`-Komponente, Bilder und gespeicherte Admintexte/-links/-größe wieder eingebunden; Konfigurationsausfall fällt auf die ursprünglichen Defaults zurück.
- Vollbreites Hero innerhalb des Main-Landmarks vor `#pieces`; Navigation, Accountziele, Produktzustände, Cookie-Steuerung und Anfragebindung für CSP-Nonces erhalten.
- Originaler Mauslistener lag unter den Vordergrundelementen. Listener auf gemeinsame Section verlegt, Pointerbewegung bei reduzierter Bewegung unterdrückt und native vertikale Touch-Gesten zugelassen. Touch bleibt im automatischen Orbit.
- Unabhängiges Review fand einen Versatz bei verkleinerten Logos. Zuerst rot reproduziert, anschließend Zeigerkoordinaten durch inverse Transformation des skalierten Logo-Wrappers korrigiert; Effekt berücksichtigt Größenänderungen. Review danach ohne offene kritische/wichtige Befunde.
- 22 gezielte Tests in drei Dateien grün, einschließlich Ausfall-/Rollen-/CSP-Verhalten, tatsächlicher Homepage-Zusammensetzung und Pointer-/Touch-/Reduced-Motion-Regressionen. TypeScript und Bereichslint erfolgreich. Vollständige Linux-CI und tatsächlicher Rollout folgen.
- Keine Migration, kein Paketupdate, keine Auth-/Produkt-/Telegramdaten geändert.

## Rückweg

Frische private Sicherung `/root/backups/galeriedutemps/hero-20261110/sebo.dump`, SHA256 `ec7c727f3f97b28d038253a389cf639f25fa322ef940acfdb4c75c819cb73f76`; Wiederherstellung in wegwerfbarer PostgreSQL17-Instanz erfolgreich (89 Produkte,3 Kunden,4 Bestellungen; Browser-Proof-RLS erhalten). Vergleich der Laufzeitkonfiguration vor Release privat gesichert. Vorheriges produktives Image308d39a als `rollback/galeriedutemps:hero-before-20261110` erhalten. Produktion während dieser Vorbereitung unverändert.

## Preview-Ressourcen

Separater öffentlicher Test `https://galerie-hero-preview.apps.dadakaev.tech/original.html`, Container `galerie-hero-preview-20261110` auf dem vorhandenen Coolify-Netz hinter Caddy; nur veröffentlichbare statische Dateien, keine DB-/Secret-Konfiguration, kein Hostport. Dateien unter `/root/previews/galeriedutemps-hero-20261110`. Der Nutzer kann den Unterschied dauerhaft/3Sekunden dort vergleichen. Lokale Prototypdateien liegen außerhalb des Git-Repos unter `output/hero-intro-preview/`. Die Testseite ist kein zweiter Produktivshop.

## Erfolgreich live — 10. November 2026,19:33UTC

[PR30](https://github.com/Magaloko/GalerieDuTemps/pull/30) regulär um19:24:57UTC gemergt. Live-Commit `3fb3497a0532be173bfd42529e7db0b280e4dd14`, Dateibaum exakt wie geprüfter Head `103f26a577fcb0830d81f650813099cb8fffa537`. Coolify4077/`u5xxzdnrbu62px4f1guyrjcs` automatisch gestartet19:24:59UTC und erfolgreich beendet19:30:10UTC; Container `337b3ac3f4be` mit exakt diesem Image healthy.

- PR-CI erfolgreich: Produktionsbuild, frische Migrations-/Schema-Prüfung sowie1149/1149 Tests in164 Dateien ohne Skips sowohl im normalen als auch Coverage-Lauf. Zusätzlicher Linux-Nachweis der22 gezielten Tests, TypeScript und Bereichslint erfolgreich. Bei der zunächst reduzierten Linux-Quellkopie fehlten zwei Sentry-Konfigurationsdateien; nach Ergänzung der unveränderten Originaldateien war auch die dortige Typprüfung grün. Keine Anwendungskorrektur dafür notwendig.
- Live-Browser mit Chrome bei390 und1440px: beide echten Logo-Dateien geladen, automatischer Orbit bewegt sich, Desktop-Zeigerkoordinaten stimmen mit der skalierten Maske überein; mobile CDP-Touch-Geste scrollt tatsächlich vertikal. Hero bleibt über drei Sekunden hinaus sichtbar. Produktlink und Produktseite erreichbar, Hero-Button öffnet den separaten Katalog ohne Hero. Kein horizontaler Überlauf oder Seiten-/Hydrierungsfehler. Reduzierte Bewegung nach explizit abgewarteter Hydrierung statisch und Text sichtbar; ursprünglicher Vergleich vor abgeschlossener Effektinitialisierung war ein Test-Rennen, kein Animationsfehler.
- Tatsächliche Hauptseite zusätzlich im sichtbaren App-Browser geöffnet und beide Logo-Farbwelten visuell bestätigt. Screenshots `output/hero-release-20261110/home-hero-live-390.png` und `home-hero-live-1440.png`.
- Google-/Telegram-OAuthstarts mit korrekten Callbacks/PKCE/State/Nonce, Passwort-/Recoveryseiten, Loginstyles und Health HTTP200; keine externe persönliche Zustimmung durchgeführt.
- Laufzeitkonfiguration und persistente Mounts stimmen mit vorherigem Stand überein. Migration120 unverändert,121 und122–125 jeweils mit bestätigtem Datei-/Ledger-SHA; RLS und bisherige Guards erhalten. Keine neue Migration oder Produkt-/Konto-/Telegram-/Zahlungsaktion.
- Temporäre Linux-Prüfkopie und Quellarchiv entfernt, Prüfprotokolle beim privaten Releasebackup gesichert; ursprüngliche Server-Abhängigkeiten erhalten. Privater Konfigurationsvergleich nach erfolgreichem Abgleich gelöscht. Backup und beide Rückfallimages behalten.

Dieser Abschluss wird als Dokumentationscommit nur auf dem bisherigen Featurebranch gesichert, ohne zusätzlichen Main-Push oder zweiten Rollout. Die separate öffentliche Vorschau bleibt für den Vergleich verfügbar.
