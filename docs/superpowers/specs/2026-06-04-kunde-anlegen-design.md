# Spec — Kundenkonto anlegen (mit Portal-Zugang)

**Datum:** 2026-06-04
**Status:** Design freigegeben (Brainstorming), Spec-Review ausstehend
**Projekt:** Galerie du Temps (`galeriedutemps`)
**Teilprojekt:** A (von A/B/C — siehe „Kontext/Zerlegung"). Eigenständig lauffähig.

---

## 1. Problem / Ziel

Im Operator-Bereich (`/app/kunden`, gespiegelt `/admin/kunden`) gibt es **keinen** Weg,
einen Kunden direkt anzulegen — die Liste hat nur Ansicht/Detail. Kunden entstehen heute
nur über Selbst-Registrierung, Checkout, Telegram oder die Bestellung-Anlegen-Maske
(`bestellungen/neu → Новый клиент`).

**Ziel:** Ein Operator legt über einen „Neuer Kunde"-Button ein **Kundenkonto mit
Portal-Zugang** an. Kernzweck ist das **Konto** (Login → Kunde sieht Bestellungen/
Einkaufswert, später Wiederverkauf), nicht ein stiller CRM-Eintrag.

### Warum „mit Portal-Zugang" der Kern ist (kritische Prüfung)

Für „Kunde, der gerade gekauft hat" erzeugt die Bestellung-Maske den Kunden bereits. Der
eigenständige Wert dieses Formulars ist das **Vorab-Anlegen von Konten** für Personen, die
(noch) nichts gekauft haben: künftige **Wiederverkäufer** (Teilprojekt C braucht ein Konto
ohne vorherigen Kauf), **B2B-Onboarding**, Portal-Einladungen. Darum ist der Login-Zugang
nicht Beiwerk, sondern Hauptzweck → Einladung ist **standardmäßig an**.

---

## 2. Designentscheidungen (aus Brainstorming)

| # | Entscheidung | Wahl |
|---|---|---|
| 1 | E-Mail | **Pflicht + eindeutig** (Login-Identität); kein Walk-in-ohne-E-Mail |
| 2 | Login-Zugang | **Einladung per E-Mail, Checkbox Default AN** (abwählbar) |
| 3 | Felder | E-Mail*, Vorname, Nachname, Telefon, Kundentyp B2C/B2B (B2B → Firmenname*+USt-ID), Interne Notiz |
| 4 | UI | Eigene Seite `/app/kunden/neu` (+ `/admin`-Mirror), Button auf der Liste |
| 5 | Notiz-Speicher | `sebo.notes` via `noteErstellen` (NICHT `company_note` — das ist B2B-„Begründung ohne USt-ID") |
| 6 | B2B-Typ | `b2b_verified` (Admin verifiziert direkt; Schema kennt kein reines „b2b") |

---

## 3. Verifizierte Voraussetzungen (Ist-Stand)

- `customerErstellen({email, passwort_hash?, vorname?, nachname?, telefon?, customer_type?, company_name?, ust_id?, company_note?, agb_akzeptiert})` existiert (`src/lib/db/customers.ts`). E-Mail `CITEXT UNIQUE NOT NULL`. `ON CONFLICT (email) DO UPDATE` (touch) — daher Dublettencheck VORHER nötig.
- `customerByEmail(email)` existiert (Dublettencheck).
- `noteErstellen({customer_id, inhalt, pinned?, erstellt_von?})` existiert (`src/lib/db/crm.ts`).
- Einladung/Token: `passwortResetTokenSetzen(email, validHours=2)` + `passwortResetEinloesen(token, hash)` (`src/lib/db/customer-auth.ts`); Setz-Seite `/kunde/passwort-neu?token=…`; Mail via `sendEmail` (`src/lib/email`).
- **Login (kritisch geprüft):** `authorize` (`src/lib/auth/config.ts:101`) verlangt NUR `passwort_hash` + bcrypt — **kein** `email_bestaetigt_am`, **kein** AGB. ⇒ Einladung → Passwort setzen → Login funktioniert.
- `customer_type` CHECK: `('b2c','b2b_pending','b2b_verified','b2b_rejected')`.
- `/app/kunden/page.tsx` re-exportiert `/admin/kunden/page.tsx`; `getModuleBase()` liefert die kontextrichtige Basis (`/app` vs `/admin`). Detailseite `/app/kunden/[id]` existiert (Redirect-Ziel).

---

## 4. Architektur

### 4.1 Dateien

**Neu:**
- `src/app/(admin)/admin/kunden/neu/page.tsx` — Server-Seite (Header + Formular einbetten).
- `src/app/(admin)/admin/kunden/neu/client.tsx` — Formular (Client, `useActionState`).
- `src/app/(admin)/admin/kunden/neu/actions.ts` — `kundeAnlegenAction`.
- `src/app/app/(modules)/kunden/neu/page.tsx` — Re-Export.

**Geändert:**
- `src/app/(admin)/admin/kunden/page.tsx` — „Neuer Kunde"-Button (Link auf `${base}/kunden/neu`, Button-Variante `step`).
- `src/lib/db/customer-auth.ts` — `passwortResetEinloesen` setzt zusätzlich `email_bestaetigt_am = COALESCE(email_bestaetigt_am, now())` (Link-Klick beweist E-Mail-Besitz; nützt Einladung **und** normalem Reset; überschreibt bestehende Bestätigung nicht).
- `src/lib/email/customer-templates.ts` — neues Template `kundeEinladungMail(name, url)` (Willkommens-/Konto-einrichten-Mail).

### 4.2 Formular (`client.tsx`)

Helle App-Tokens (`tone="app"`), `useActionState`, Inline-Fehler/Erfolg (Muster wie bestehende Formulare). Felder:

- **E-Mail*** (`email`, required)
- **Vorname** (`vorname`), **Nachname** (`nachname`)
- **Telefon** (`telefon`)
- **Kundентип**: Segment-Switch `customer_type` = `b2c` (Default) | `b2b`
  - bei `b2b`: **Firmenname*** (`company_name`, required) + **USt-ID** (`ust_id`)
- **Interne Notiz** (`notiz`, Textarea)
- ☑ **„Пригласить в личный кабинет"** (`einladen`, **Default checked**) — Hinweis darunter: bei Aktivierung Einrichtungs-Link per E-Mail.
- Submit „Создать клиента" (Button `variant="step"`, `loading`).

### 4.3 Server-Action `kundeAnlegenAction(_prev, formData)`

Rückgabe-Vertrag: **Bei Erfolg redirect die Action selbst** (`redirect()` wirft `NEXT_REDIRECT`); ein Wert wird nur bei Validierungs-/Dublettenfehler zurückgegeben: `{ ok: false; fehler: string }`. Eine Mail-Warnung wird NICHT als Rückgabe transportiert (Redirect verwirft sie), sondern als Query-Flag am Redirect-Ziel (`?neu=1&mail=fail`), das die Detailseite als Toast anzeigen kann. `useActionState` im Client zeigt nur den Fehlerfall.

1. `requireAdminSession()` → sonst `{ ok:false, fehler:"Нет прав" }`.
2. **Zod-Validierung** (`KundeAnlegenSchema`):
   - `email`: `z.string().email()` (Pflicht), lowercased.
   - `customer_type`: `z.enum(["b2c","b2b"])`.
   - `company_name`: Pflicht **wenn** `customer_type==="b2b"` (`.refine`).
   - `vorname`/`nachname`/`telefon`/`ust_id`/`notiz`: optional.
   - `einladen`: bool (`formData.get("einladen")==="on"`).
   - Fehler → `{ ok:false, fehler: <erste issue message> }`.
3. **Dublettencheck**: `customerByEmail(email)` → existiert ⇒ `{ ok:false, fehler:"Клиент с таким e-mail уже существует" }` (kein Überschreiben).
4. **Typ-Mapping**: `b2c` → `"b2c"`, `b2b` → `"b2b_verified"`.
5. `const created = await customerErstellen({ email, vorname, nachname, telefon, customer_type, company_name, ust_id, agb_akzeptiert:false })`.
6. **Notiz**: wenn `notiz` nicht leer → `await noteErstellen({ customer_id: created.id, inhalt: notiz.trim(), erstellt_von: session.user.email ?? undefined })`.
7. **Einladung** (wenn `einladen`):
   - `const token = await passwortResetTokenSetzen(email, 168)` (7 Tage).
   - `token` vorhanden → `sendEmail({ to:[{email, name: vorname||email}], subject:"Добро пожаловать — Galerie du Temps", htmlContent: kundeEinladungMail(vorname||"", siteUrl('/kunde/passwort-neu?token='+token)), tags:["kunde-einladung"] })` in `try/catch`.
   - Mailfehler ⇒ Kunde bleibt angelegt; Redirect-Ziel bekommt `&mail=fail` (Toast auf der Detailseite).
8. **Erfolg**: `revalidatePath("/admin/kunden")` + `revalidatePath("/app/kunden")`; dann `redirect(\`${ziel}/kunden/${created.id}?neu=1${mailFail?"&mail=fail":""}\`)`. `ziel` = kontextrichtige Basis (analog `getModuleBase`, in der Action über den Referer/Pathname bestimmt — Umsetzung im Plan; Fallback `/app`). `redirect()` wirft `NEXT_REDIRECT` → wird im `try/catch` der Action durchgereicht (nicht als Fehler behandeln).

### 4.4 „Neuer Kunde"-Button

In `src/app/(admin)/admin/kunden/page.tsx` im Seitenkopf: `<Link href={\`${base}/kunden/neu\`}>` als `btn-step`/`step`-Button („+ Новый клиент"). Rein additiv.

---

## 5. Edge Cases & Fehler

- **Doppelte E-Mail** → klare Fehlermeldung, kein Touch des bestehenden Kontos.
- **Mailversand schlägt fehl** → Kunde trotzdem angelegt, Warnhinweis; Admin kann später erneut einladen (Folge-Feature, nicht hier).
- **B2B ohne Firmenname** → Validierungsfehler inline.
- **Race auf E-Mail** (zwei parallele Anlagen) → `ON CONFLICT DO UPDATE` verhindert DB-Crash; der Pre-Check deckt den Normalfall. Akzeptiert (Admin-Flow, sehr selten).
- **Eingeladener Kunde** hat nach Einlösen `passwort_hash` + `email_bestaetigt_am` gesetzt → Login + Portal sofort nutzbar.

---

## 6. Tests (Vitest)

`src/lib/__tests__/kunde-anlegen-schema.test.ts` (reines Schema, ohne DB):
1. Gültige B2C-Eingabe (nur E-Mail) → parst.
2. Ungültige E-Mail → Fehler.
3. `customer_type="b2b"` ohne `company_name` → Fehler; mit → parst.
4. `einladen`-Mapping `"on"` → true, fehlend → false.

(`KundeAnlegenSchema` + ein `parseKundeForm(formData)`-Helper werden dafür aus `actions.ts` exportiert/ausgelagert, damit testbar ohne Server-Action-Kontext.)

DB-/Mail-Pfade werden nicht unit-getestet (bestehende Konvention) → Abdeckung über tsc/build + Live-Test.

---

## 7. Verifikation

- `npx tsc --noEmit`, `npx vitest run`, `npx next build` grün.
- Live nach Deploy:
  1. `/app/kunden` → „Новый клиент" → Formular.
  2. B2C mit Einladung anlegen → landet auf Detailseite; Kunde in Liste; **Einladungs-Mail** kommt an; Link → Passwort setzen → Login ins Portal → Dashboard zeigt 0 Bestellungen/0 ₸.
  3. B2B ohne Firmenname → Inline-Fehler; mit Firmenname → `b2b_verified`.
  4. Doppelte E-Mail → Fehlermeldung.
  5. Anlegen ohne Einladung → kein Mailversand, Kunde ohne `passwort_hash` (kein Login bis Selbst-Reset/spätere Einladung).

---

## 8. Bewusst NICHT im Scope (YAGNI)

- Adressfelder (Adressen hängen an Bestellungen).
- Bulk-Import, Bearbeiten (Detailseite existiert), erneute Einladung aus dem Detail (eigenes kleines Folge-Feature).
- Lead-Dedup beim Anlegen (gleiche E-Mail als bestehender Lead → keine Auto-Verknüpfung; niedrige Priorität, separat).
- Wiederverkauf/Consignment = Teilprojekt **C** (eigener Spec).

---

## 9. Kontext / Zerlegung (A/B/C)

Aus dem Gesamtwunsch (Kunden, Käufe↔Konto, Portal, Wiederverkauf) zerlegt:
- **A (dieser Spec):** Kundenkonto anlegen + Portal-Zugang.
- **B:** Portal-Politur — gekaufte *Produkte* einzeln im Konto zeigen (Bestell-Übersicht + Einkaufswert existieren bereits). Klein.
- **C:** Wiederverkauf/Consignment-Marktplatz (Kunde→„Verkaufen"→Admin-Freigabe→Katalog→Kommission default 10 %, admin-anpassbar/Aktionen). Groß, eigener Spec; nutzt Affiliate-/Provisions-Muster; setzt A voraus (Verkäufer = Konto).
