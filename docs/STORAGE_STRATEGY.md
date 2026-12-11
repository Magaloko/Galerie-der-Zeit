# Storage-Strategie für GalerieDuTemps

Stand: 13. Juli 2026

## Entscheidung

Produktbilder verwenden in Produktion **Supabase Storage**. Der verifizierte Bucket heißt `produktbilder`.

Das lokale Filesystem bleibt für folgende Fälle erhalten:

- Legacy-Dateien
- Nicht-Bild-Dateien
- lokale Entwicklung
- kontrollierter Fallback, wenn Supabase nicht konfiguriert ist

Der Produktionscontainer besitzt dafür einen persistenten Mount unter `/app/public/uploads`. Ein früher diskutierter Wechsel zu Cloudflare R2 ist **keine aktuelle Voraussetzung und kein aktiver Migrationsplan**.

## Aktuelle Upload-Pipeline

`src/lib/storage/upload.ts` erzeugt für Produktbilder:

- Original
- Thumb
- Medium
- Large

Bei aktiver Supabase-Konfiguration werden die Objekte unter einem Produktpfad im Bucket gespeichert. Die Datenbank hält die resultierenden URLs beziehungsweise Pfade.

## Konfiguration

Serverseitig erforderlich:

```bash
SUPABASE_URL=https://DEIN-PROJEKT.supabase.co
SUPABASE_SERVICE_ROLE_KEY=geheimer-server-key
SUPABASE_STORAGE_BUCKET=produktbilder
```

Der Service-Role-Key ist server-only und darf nie über `NEXT_PUBLIC_*`, Client-Bundles, Logs oder Dokumentation offengelegt werden.

Filesystem-Fallback:

```bash
UPLOAD_DIR=/app/public/uploads
```

Das Zielverzeichnis muss auf ein persistentes Coolify-Volume zeigen.

## Verifikation

Supabase Storage und Filesystem-Fallback getrennt prüfen.

### Supabase

1. Mit Admin-Session ein Testbild hochladen.
2. Original und alle Varianten im Bucket prüfen.
3. Öffentliche beziehungsweise signierte URL gemäß aktueller Bucket-Policy abrufen.
4. Produktseite und Admin-Editor prüfen.
5. Testobjekte kontrolliert löschen und DB-/Storage-Zustand abgleichen.
6. Keine Service-Role-Credentials im Browser-Netzwerk oder HTML.

### Filesystem-Fallback

`GET /api/health/uploads` ist admin-only und diagnostiziert nur Verzeichnis/Volume, nicht Supabase.

Für Persistenz:

1. eindeutig benannte Testdatei im Fallback erzeugen
2. kontrollierten Redeploy ausführen
3. Datei und URL danach erneut prüfen
4. Testdatei entfernen

Ein HTTP-200-Healthcheck allein beweist keine Objektpersistenz.

## Backup und Restore

Supabase Storage und Datenbank müssen gemeinsam betrachtet werden. Ein vollständiger Restore-Test benötigt:

1. Datenbankdump
2. Export beziehungsweise versionierten Backup-Nachweis der Storage-Objekte
3. Wiederherstellung in isolierter Umgebung
4. Prüfung, dass DB-URLs auf vorhandene Objekte zeigen
5. Stichprobe über Original und Varianten

Ohne erfolgreichen Restore-Test ist die Backup-Anforderung nicht abgeschlossen.

## Konsistenzchecks

Regelmäßig prüfen:

- DB-Referenz ohne Objekt
- Objekt ohne DB-Referenz
- fehlende Bildvariante
- ungültige MIME-/Dateigröße
- verwaiste temporäre Uploads
- versehentlich öffentliche sensible Dateien

Löschjobs zuerst im Dry-Run ausführen und nie pauschal anhand eines einzelnen URL-Felds löschen.

## Historische R2-Analyse

Cloudflare R2 wurde früher als Alternative untersucht. Diese Entscheidung ist durch die Supabase-Storage-Implementierung überholt. Ein Wechsel wäre ein neues, separat freizugebendes Infrastrukturprojekt mit Datenmigration, URL-Strategie, Rollback und vollständiger E2E-Abnahme.

## Codepfade

- `src/lib/storage/upload.ts`
- `src/lib/storage/supabase.ts`
- `src/app/api/health/uploads/route.ts`
- Produktbild- und Upload-Routen unter `src/app/api/`
