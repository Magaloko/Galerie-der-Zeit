# VIP-Vorauswahl Telegram Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eine geschützte VIP-Vorauswahl in der Telegram Mini App, in der Admins Fundstücke mit eigenen Bildern freigeben und ausgewählte Kunden unverbindlich Interesse markieren.

**Architecture:** Eigene `sebo.vip_*`-Tabellen halten interne Quelle, redaktionelle Karte, Freischaltung und Interessen getrennt vom Shop. Serverseitige Telegram-Identitätsprüfung schützt jede Abfrage und Mutation; Bilder werden in einem privaten Supabase-Bucket gespeichert und nur über einen autorisierten Medien-Handler ausgeliefert.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript, PostgreSQL 16/`pg`, Supabase Storage REST, Sharp, Vitest.

**Spec:** `docs/superpowers/specs/2026-09-21-vip-vorauswahl-telegram-design.md`

## Global Constraints

- Kundenoberfläche Russisch; interne Implementierungsdokumentation Deutsch.
- Keine Vinted-Abfrage, keine Übernahme fremder Texte/Bilder, keine Kundenantwort mit Quell-Link, Plattform, Einkaufspreis oder interner Notiz.
- VIP-Richtpreis optional; „Interesse“ auch ohne Preis; weder Reservierung noch Kauf.
- Nur aktive, Telegram-verknüpfte `admin`/`superadmin` pflegen Karten und Mitgliedschaften.
- VIP-Bilder nie in öffentlichem Produkt-Bucket oder `/uploads`; fehlende private Speicherung verweigert Freigabe.
- Kein Push nach `main` und kein Produktions-Rollout ohne gesonderte Freigabe; `PROJECT_STATE.md` vor jedem Push aktualisieren.

## Dateistruktur und Schnittstellen

- `sql/113_vip_previews.sql`: Tabellen, Constraints, Indizes, RLS; keine Änderung alter Migrationen.
- `src/lib/vip/source-link.ts`: HTTPS-Normalisierung, Plattform- und Titelvorschlag ohne Netzwerkzugriff.
- `src/lib/vip/auth.ts`: `requireVipAdmin()` und `requireVipCustomer()` mit frischer DB-Bindung und aktiver Mitgliedschaft.
- `src/lib/db/vip.ts`: typisierte DB-Funktionen; Kundenfunktionen projizieren nur freigegebene Felder.
- `src/lib/storage/vip-private.ts`: private Bucket-REST-Operationen, Bildaufbereitung, kein Fallback.
- `src/app/api/telegram/vip/images/route.ts` und `src/app/api/telegram/vip/images/[id]/route.ts`: Upload beziehungsweise autorisierte Bytes.
- `src/app/(telegram)/tg/admin/vip/*`: Entwurfsliste, Editor, Freigabe, Interessen.
- `src/app/(telegram)/tg/admin/kunden/[id]/*`: VIP-Freischaltung an bestehender Kundenakte.
- `src/app/(telegram)/tg/vip/*`: geschützter Feed und Interessenbedienung.
- `src/app/(telegram)/tg/tab-bar.tsx`, `src/app/(telegram)/tg/admin/page.tsx`: sichtbare Einstiege, nicht als Sicherheitsgrenze.
- `src/lib/__tests__/vip-*.test.ts` und `src/app/api/telegram/vip/**/*.test.ts`: negative Auth-/Leak-/Speicherfälle; DB-Integration mit `npm run test:db`.

---

### Task 1: Schema und Quell-Link

**Files:** Create `sql/113_vip_previews.sql`, `src/lib/vip/source-link.ts`, `src/lib/__tests__/vip-source-link.test.ts`, `src/lib/__tests__/db-vip-schema.test.ts`.

**Interfaces:** `parseVipSourceLink(raw: string): { url: string; platform: "vinted" | "willhaben" | "instagram" | "sonst"; titleSuggestion: string }` wirft `VipSourceLinkError`. SQL liefert die vier in der Spezifikation definierten Tabellen.

- [ ] **Step 1: Failing tests schreiben.** `parseVipSourceLink("https://www.vinted.at/items/9268815977-bougeoir-ancien")` liefert Plattform `vinted`, kanonische HTTPS-URL und Vorschlag `Bougeoir ancien`; `http:`, `file:`, Credentials und URL-Fragmente werden abgewiesen beziehungsweise entfernt. DB-Test prüft Tabellenspalten, `UNIQUE (preview_id, customer_id)` und Service-only-RLS.
- [ ] **Step 2: Rot prüfen.** `npm test -- src/lib/__tests__/vip-source-link.test.ts src/lib/__tests__/db-vip-schema.test.ts` muss an fehlenden Funktionen/Tabellen scheitern.
- [ ] **Step 3: Minimal umsetzen.** URL ausschließlich mit `new URL(raw)` parsen; `protocol === "https:"`, keine `username`/`password`, `hash = ""`, Hostname kleinschreiben, Slug aus letztem Pfadsegment ohne führende Item-ID in Titel umwandeln. SQL: `vip_previews` mit eindeutigem kanonischem `source_url`, `source_platform`, optionalem `sourcing_candidate_id`, `title`, `description`, optionalem positivem `vip_price_amount`/`vip_price_currency` (beide null oder beide gesetzt), `image_rights_confirmed`, `status`-Check `draft|visible|withdrawn`, Audit-Zeitpunkten; `vip_preview_images` mit privatem `object_key`, Sortierung; `vip_memberships` mit eindeutigem `customer_id`; `vip_interests` mit eindeutigem Paar. FK auf bestehende `sebo`-Tabellen, `auth.role()='service_role'`-Policies auf allen vier Tabellen wie `sql/071_sourcing_candidates.sql`.

```ts
const url = new URL(raw);
if (url.protocol !== "https:" || url.username || url.password) throw new VipSourceLinkError();
url.hash = "";
const platform = url.hostname.endsWith("vinted.at") || url.hostname.endsWith("vinted.de")
  ? "vinted" : url.hostname.endsWith("willhaben.at") ? "willhaben"
  : url.hostname.endsWith("instagram.com") ? "instagram" : "sonst";
```

```sql
CREATE UNIQUE INDEX idx_vip_interests_pair ON sebo.vip_interests(preview_id, customer_id);
ALTER TABLE sebo.vip_previews ENABLE ROW LEVEL SECURITY;
CREATE POLICY vip_previews_service_only ON sebo.vip_previews
  FOR ALL USING (auth.role() = 'service_role') WITH CHECK (auth.role() = 'service_role');
```
- [ ] **Step 4: Grün prüfen.** `npm test -- src/lib/__tests__/vip-source-link.test.ts` und `npm run test:db`; eine frische DB bekommt Migration 113, eine bereits migrierte DB nur die neue Datei.
- [ ] **Step 5: Commit.** `git add sql/113_vip_previews.sql src/lib/vip/source-link.ts src/lib/__tests__/vip-source-link.test.ts src/lib/__tests__/db-vip-schema.test.ts && git commit -m "feat(vip): add preview schema and source parsing"`.

### Task 2: Identität, VIP-Freischaltung und sichere DB-Lesepfade

**Files:** Create `src/lib/vip/auth.ts`, `src/lib/db/vip.ts`, `src/lib/__tests__/vip-auth.test.ts`, `src/lib/__tests__/db-vip.test.ts`.

**Interfaces:** `requireVipAdmin(): Promise<{ id: string } | null>` und `requireVipCustomer(): Promise<{ id: string } | null>`; `listVisibleVipPreviews(customerId: string): Promise<VipPublicPreview[]>`; `setVipMembership(adminId: string, customerId: string, active: boolean): Promise<void>`. `VipPublicPreview` enthält nur `id,title,description,vipPriceAmount,vipPriceCurrency,imageIds,interested`.

- [ ] **Step 1: Failing tests schreiben.** Admin-Check verweigert inaktiven oder nicht mehr Telegram-verknüpften Benutzer; Customer-Check verweigert fehlendes `tgId`, fremde `telegram_chat_id`, widerrufene Mitgliedschaft und DB-Fehler. Feed-Test erzwingt, dass JSON-Schlüssel weder `source_url` noch `source_platform`, interne Preise oder Notiz enthalten.
- [ ] **Step 2: Rot prüfen.** `npm test -- src/lib/__tests__/vip-auth.test.ts src/lib/__tests__/db-vip.test.ts`.
- [ ] **Step 3: Minimal umsetzen.** `getWebAppSession()` lesen und DB-Bindung mit `session.tgId` gegen `sebo.benutzer.telegram_chat_id` beziehungsweise `sebo.customers.telegram_chat_id` neu prüfen; Customer-Query verbindet aktive `vip_memberships`. `listVisibleVipPreviews` selektiert explizit nur öffentliche Spalten, `status='visible'`, aktive Kandidatenstatus und Bild-IDs; `SELECT *` ist dort verboten. `setVipMembership` prüft die Telegram-Verknüpfung des Zielkunden und upsertet beziehungsweise widerruft in einer Transaktion.

```ts
const session = await getWebAppSession();
if (session?.role !== "customer" || session.tgId == null) return null;
const result = await query<{ id: string }>(
  `SELECT c.id FROM sebo.customers c JOIN sebo.vip_memberships m ON m.customer_id = c.id
   WHERE c.id=$1 AND c.telegram_chat_id=$2 AND m.revoked_at IS NULL LIMIT 1`,
  [session.subjectId, session.tgId],
);
return result.rows[0] ?? null;
```
- [ ] **Step 4: Grün prüfen.** Gleicher gezielter Testlauf; `npm run test:db` für RLS/FK/Statusfilter.
- [ ] **Step 5: Commit.** `git add src/lib/vip/auth.ts src/lib/db/vip.ts src/lib/__tests__/vip-auth.test.ts src/lib/__tests__/db-vip.test.ts && git commit -m "feat(vip): gate memberships and public preview data"`.

### Task 3: Privater Bildpfad

**Files:** Create `src/lib/storage/vip-private.ts`, `src/app/api/telegram/vip/images/route.ts`, `src/app/api/telegram/vip/images/[id]/route.ts`, `src/lib/__tests__/vip-private.test.ts`, `src/app/api/telegram/vip/images/route.test.ts`.

**Interfaces:** `uploadVipImage(previewId: string, input: Buffer, mime: string): Promise<{ key: string; contentType: "image/webp"; size: number }>`; `readVipImage(key: string): Promise<Uint8Array>`; Upload-Route `POST` nimmt `multipart/form-data` mit `previewId` und `file`; GET nimmt nur Bild-ID, keinen frei wählbaren Objekt-Key.

- [ ] **Step 1: Failing tests schreiben.** Fehlende Storage-Umgebung, ungeeigneter MIME-Typ, Datei über 20 MB, mehr als 10 Bilder und nicht berechtigter Upload geben Fehler ohne öffentliche URL; EXIF-Metadaten sind nach Sharp-Konvertierung weg. GET liefert für Gast, widerrufenen VIP, Entwurf und zurückgezogene Karte keine Bytes; bei erlaubtem Zugriff `Content-Type: image/webp` und `Cache-Control: private, no-store`.
- [ ] **Step 2: Rot prüfen.** `npm test -- src/lib/__tests__/vip-private.test.ts src/app/api/telegram/vip/images/route.test.ts`.
- [ ] **Step 3: Minimal umsetzen.** Separaten `SUPABASE_VIP_BUCKET=vip-previews` nutzen; private REST-Endpunkte `/storage/v1/object/<bucket>/<key>` mit serverseitigem Service-Key. Bucket-Existenz/Privatheit beim Upload prüfen; `sharp(input).rotate().resize({width:1600,height:1600,fit:"inside",withoutEnlargement:true}).webp({quality:82}).toBuffer()` ohne `withMetadata`. Bild erst speichern, dann DB-Zeile; bei DB-Fehler Objekt löschen. Hinzufügen, Entfernen oder Sortieren eines Bildes setzt eine sichtbare Karte vor der Änderung auf `draft`. GET löst Bild-ID über DB mit Vorschau-Status und `requireVipAdmin`/`requireVipCustomer` auf, liest den gespeicherten Key und streamt Bytes ohne Redirect, signierte öffentliche URL oder lokalen Fallback.

```ts
const encoded = await sharp(input).rotate()
  .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
  .webp({ quality: 82 }).toBuffer();
const key = `vip/${previewId}/${randomUUID()}.webp`;
// Storage-POST nur mit serverseitigem Service-Key; Antwort enthält keine öffentliche URL.
```
- [ ] **Step 4: Grün prüfen.** Gezielte Tests und ein manueller HEAD/GET-Versuch ohne VIP-Session; beide müssen ohne Bildbytes enden.
- [ ] **Step 5: Commit.** `git add src/lib/storage/vip-private.ts src/app/api/telegram/vip/images src/lib/__tests__/vip-private.test.ts && git commit -m "feat(vip): serve images from private storage"`.

### Task 4: Redaktioneller Entwurf und Freigabe

**Files:** Modify `src/lib/db/vip.ts`; create `src/app/(telegram)/tg/admin/vip/page.tsx`, `src/app/(telegram)/tg/admin/vip/[id]/page.tsx`, `src/app/(telegram)/tg/admin/vip/actions.ts`, `src/app/(telegram)/tg/admin/vip/editor-client.tsx`, `src/lib/__tests__/vip-editor.test.ts`; modify `src/app/(telegram)/tg/admin/page.tsx`.

**Interfaces:** `createVipDraft(adminId: string, sourceUrl: string): Promise<string>`; `saveVipDraft(adminId: string, id: string, input: {title:string;description:string;vipPriceAmount:number|null;vipPriceCurrency:string|null;imageRightsConfirmed:boolean}): Promise<void>`; `publishVipPreview(adminId:string,id:string):Promise<boolean>`; `withdrawVipPreview(adminId:string,id:string):Promise<void>`.

- [ ] **Step 1: Failing tests schreiben.** Link allein erzeugt `draft`; ein vorhandener kanonischer Link wird angezeigt statt dupliziert. Veröffentlichung ohne Titel/Beschreibung/Bild/Bildrechte scheitert. Änderungen an sichtbaren Daten schalten vor dem Update atomar auf `draft`. Rückzug macht Karte sofort unsichtbar. Admin-Mutation mit fremder Sitzung scheitert.
- [ ] **Step 2: Rot prüfen.** `npm test -- src/lib/__tests__/vip-editor.test.ts`.
- [ ] **Step 3: Minimal umsetzen.** DB-Mutationen in `withTransaction`; Publizieren mit `UPDATE ... WHERE status='draft' AND ... AND EXISTS(SELECT 1 FROM sebo.vip_preview_images ...) RETURNING id`, `published_by/published_at` setzen. Admin-Seiten zeigen internen Link nur dort, russische Formularlabels, Bild-Upload mit Vorschau, Sortierung, Bildrechte-Checkbox, `Опубликовать для VIP` und `Снять с показа`. Detailansicht zeigt aktive Interessen mit verknüpftem Kundennamen und Zeitpunkt. Actions prüfen `requireVipAdmin()` selbst und liefern nur nutzbare Fehlermeldungen; Admin-Menü erhält direkten Link.

```sql
UPDATE sebo.vip_previews p SET status='visible', published_by=$1, published_at=now()
WHERE p.id=$2 AND p.status='draft' AND length(trim(p.title))>0
  AND length(trim(p.description))>0 AND p.image_rights_confirmed=true
  AND EXISTS (SELECT 1 FROM sebo.vip_preview_images i WHERE i.preview_id=p.id)
RETURNING p.id;
```
- [ ] **Step 4: Grün prüfen.** Gezielte Tests, TypeScript und mobiler Smoke-Test in Telegram oder lokalem WebView.
- [ ] **Step 5: Commit.** `git add src/lib/db/vip.ts src/app/\(telegram\)/tg/admin/vip src/app/\(telegram\)/tg/admin/page.tsx src/lib/__tests__/vip-editor.test.ts && git commit -m "feat(vip): add editorial approval workflow"`.

### Task 5: Kunden-Freischaltung und VIP-Feed

**Files:** Create `src/app/(telegram)/tg/admin/kunden/[id]/vip-toggle.tsx`, `src/app/(telegram)/tg/vip/page.tsx`, `src/app/(telegram)/tg/vip/interest-button.tsx`, `src/app/(telegram)/tg/vip/actions.ts`, `src/lib/__tests__/vip-interest.test.ts`; modify `src/app/(telegram)/tg/admin/kunden/[id]/page.tsx`, `src/app/(telegram)/tg/tab-bar.tsx`, `src/app/api/telegram/whoami/route.ts`.

**Interfaces:** `setVipInterest(customerId:string,previewId:string,active:boolean):Promise<void>`; `/api/telegram/whoami` ergänzt für Customer `vip: boolean`; Admin-Toggle nutzt `setVipMembership` aus Task 2.

- [ ] **Step 1: Failing tests schreiben.** Nur Telegram-verknüpfte Kunden werden freigeschaltet; widerrufener VIP verliert Feed, Bild und Interessen-Mutation. Doppelklick erzeugt nur einen Datensatz; Rücknahme setzt `removed_at`, erneutes Interesse setzt es zurück. Customer-ID wird ausschließlich aus Session genommen. Feed mit/ohne Preis zeigt jeweils „Интересно“ und Hinweis auf unverbindliche Vorauswahl; keine Quellinformation in HTML/JSON.
- [ ] **Step 2: Rot prüfen.** `npm test -- src/lib/__tests__/vip-interest.test.ts`.
- [ ] **Step 3: Minimal umsetzen.** Admin-Kundenakte erhält `VIP`-Toggle mit Bestätigungsdialog und aktuellem Zustand; Action prüft `requireVipAdmin()` und ruft `setVipMembership` auf. `whoami` berechnet `vip` aus aktiver Mitgliedschaft nach Kundenbindung. Tab-Bar zeigt VIP-Einstieg nur bei `role=customer && vip`; `/tg/vip` prüft unabhängig davon `requireVipCustomer()` und rendert nur `VipPublicPreview`. Interesse per Server-Action prüft dieselbe Berechtigung und `status='visible'` innerhalb einer Transaktion, mit `INSERT ... ON CONFLICT ... DO UPDATE SET removed_at=NULL` beziehungsweise `UPDATE ... SET removed_at=now()`.

```sql
INSERT INTO sebo.vip_interests (preview_id, customer_id, removed_at)
SELECT p.id, $2, NULL FROM sebo.vip_previews p WHERE p.id=$1 AND p.status='visible'
ON CONFLICT (preview_id, customer_id) DO UPDATE SET removed_at=NULL;
```
- [ ] **Step 4: Grün prüfen.** Tests sowie Direktaufrufe von `/tg/vip` und Bild-URL als Gast/nicht-VIP; Zugang muss verweigert werden.
- [ ] **Step 5: Commit.** `git add src/lib/db/vip.ts src/app/\(telegram\)/tg/admin/kunden/\[id\] src/app/\(telegram\)/tg/vip src/app/\(telegram\)/tg/tab-bar.tsx src/app/api/telegram/whoami/route.ts src/lib/__tests__/vip-interest.test.ts && git commit -m "feat(vip): enable selected customers and interest feed"`.

### Task 6: End-to-End-Sicherheit, Betrieb und Rollout-Bereitschaft

**Files:** Modify `PROJECT_STATE.md`, `docs/superpowers/specs/2026-09-21-vip-vorauswahl-telegram-design.md` nur bei begründeten Abweichungen; create `src/lib/__tests__/vip-security.test.ts` und `docs/vip-rollout.md`.

**Interfaces:** Keine neuen Laufzeit-Schnittstellen; Abnahme anhand der Spezifikation.

- [ ] **Step 1: Failing security tests schreiben.** Öffentliche Projektion als JSON serialisieren und negative Schlüssel `source_url`, `source_platform`, `asking_price`, `notizen`, `object_key` ausschließen; Widerruf, Kartenrückzug und DB-Ausfall verweigern Feed, Interesse und Bildbytes. Test gegen direkte Bild-URL ohne Cookie.
- [ ] **Step 2: Rot prüfen.** `npm test -- src/lib/__tests__/vip-security.test.ts`; gegebenenfalls gefundene Lücke reproduzieren.
- [ ] **Step 3: Minimal korrigieren und Betrieb dokumentieren.** Nur belegte Lücken schließen. `docs/vip-rollout.md` beschreibt privaten Bucket `vip-previews`, benötigte `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_VIP_BUCKET`, Migration 113, Berechtigungstest und Rückzugsmöglichkeit. `PROJECT_STATE.md` hält Stand/offene Produktionsfreigabe fest.

```ts
const serialized = JSON.stringify(publicPreview);
for (const forbidden of ["source_url", "source_platform", "asking_price", "notizen", "object_key"]) {
  expect(serialized).not.toContain(forbidden);
}
```
- [ ] **Step 4: Vollständig verifizieren.** `npm run test:db`, `npm test`, `npx tsc --noEmit`, `npm run lint`, `npm run build`; danach mobiler Telegram-Test mit Admin, VIP, normalem Kunden und Gast. `git diff --check` und `git status --short` prüfen. Bei Fehlschlag nicht als fertig melden.
- [ ] **Step 5: Commit und Review.** `git add PROJECT_STATE.md docs/vip-rollout.md src/lib/__tests__/vip-security.test.ts` plus nötige Korrekturen; `git commit -m "test(vip): verify privacy and document rollout"`. Vor Push nach `main` Review und ausdrückliche Deployment-Freigabe einholen.

## Selbstprüfung gegen die Spezifikation

Tasks 1–2 decken Daten, Authentifizierung, VIP-Berechtigung und saubere Projektion ab; Task 3 privaten Medienweg; Task 4 Mitarbeiterprüfung, Rechtebestätigung, Freigabe und Rückzug; Task 5 Kundenerlebnis und Interessen; Task 6 negative Sicherheitsfälle und Betrieb. Telegram-Kanal, Scraping, Bestellfunktion und automatische Shop-Konvertierung bleiben ausdrücklich außerhalb des Plans.
