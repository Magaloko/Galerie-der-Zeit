# Minimaler Admin-Login-Fix — 6. November 2026

## Freigabe und isolierter Umfang

Ausdrückliches Nutzer-Go für Push und Live-Deployment ausschließlich dieses Fixes. Ausgangspunkt ist der erneut bestätigte produktive/GitHub-main-Commit e7df9be01cc586aafb64c04ba8a95fb004e8932b. Sauberer Release-Worktree: /root/.hermes/cache/scratch/galerie-login-release, Branch fix/admin-login-totp-serialization. Der Zugang des Projektbesitzers wurde mit Repository-Schreibrechten bestätigt; keine Zugangsdaten rotiert.

Die einzige Laufzeitänderung liegt in src/lib/auth/login-redirect.ts: Der bereits normalisierte TOTP-String wird unverändert an Auth.js übergeben. Bisher machte `totpCode || undefined` aus dem fehlenden Code einen expliziten undefined-Wert, den Auth.js zu der Zeichenfolge "undefined" serialisierte. Das unveränderte strenge Credentials-Schema lehnt diese Zeichenfolge korrekt ab. Ein leerer String wird ausdrücklich akzeptiert, wenn keine 2FA erforderlich ist.

Zusätzlich enthält der Release nur den Regressionstest, dessen Vitest-Auflösung für echte Auth.js-/Next-Importe sowie dieses Protokoll und PROJECT_STATE.md. Kein Schema-Lockern, keine Deaktivierung von 2FA, keine Passwort-/Accountänderung und kein weiterer Reset. Google-/Telegram-OIDC, Recovery-Oberflächen und Migration120 sind nicht Bestandteil des Releases.

## Frische Verifikation auf dem produktiven Ausgangsstand

- RED mit unverändertem Laufzeitcode: Ein gültiges synthetisches Superadmin-Passwort wird reproduzierbar als CredentialsSignin abgewiesen.
- GREEN mit Fix: echte Auth.js-Anmeldung gegen eine wegwerfbare PostgreSQL-Identität; verschlüsseltes Sitzungscookie auf Identität/Rolle dekodiert und erwarteter Post-Login-Redirect nachgewiesen.
- Falsches Passwort und inaktiver Admin erzeugen keine Sitzung; aktivierte TOTP verlangt weiterhin den Code.
- Ganze Suite: 984/984 Tests in136 Dateien, keine Skips im Datenbanklauf; TypeScript, Bereichs-ESLint und Diff-Prüfung erfolgreich. Der neue DB-Test folgt außerhalb eines DB-Laufs der bestehenden Skip-Konvention; mit Testdatenbank laufen alle drei Fälle tatsächlich.
- Unabhängiges Review des isolierten Diffs ohne wichtige Befunde; Hinweis zur lokalen Skip-Konvention umgesetzt.
- Produktionsbuild nach eigener, zum Lockfile identischer Abhängigkeitsinstallation erfolgreich (Next.js16.2.6). Der erste Buildversuch lehnte die nach außerhalb des Worktrees verknüpften node_modules ab; anschließend eigene Installation aus unverändertem Lockfile. Keine dafür erforderliche Laufzeit-/Next-Konfigurationsänderung.

Die 27 bereits vorhandenen geänderten beziehungsweise unversionierten Dateien im kanonischen Workspace bleiben laut Status-/SHA256-Vergleich erhalten. Keine zusätzlichen Datenbank- oder Backupkopien; nur kurzlebige Testdatenbanken und Prüfprotokolle im Scratch-Verzeichnis. Tests erhielten keine produktive DATABASE_URL. Keine fremden HFK-/JTL-/SeBo-Systeme bearbeitet; das Galerie-eigene Schema sebo wurde nur in der isolierten Testdatenbank verändert.

## Deployment und Nachweisgrenze

Regulärer Weg: geprüfter Branch → GitHub-Checks/PR → main → Coolify. Nach dem Deployment sind exakte Live-Revision, Health und Laufzeitlogs zurückzulesen. Der tatsächliche Benutzerlogin ist vor dessen Bestätigung ausdrücklich offen. Das vorhandene neue Passwort wird weder angefordert noch geändert. Google-/Telegram-/Recovery-Liveänderungen benötigen eine weitere separate Freigabe.
