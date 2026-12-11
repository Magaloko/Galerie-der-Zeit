# Kundenkonto anlegen (Teilprojekt A) — Implementierungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Operator legt über `/app/kunden/neu` ein Kundenkonto an (E-Mail/Name/Telefon/Typ/Notiz) und kann den Kunden optional per E-Mail in den Portal-Login einladen.

**Architecture:** Dünne Schicht auf vorhandener Infrastruktur. Pures Zod-Schema (testbar) + Server-Action, die `customerByEmail`/`customerErstellen`/`noteErstellen`/`passwortResetTokenSetzen`/`sendEmail` orchestriert und bei Erfolg auf die Detailseite redirectet. Quelle unter `/admin`, `/app` re-exportiert. Login funktioniert nach Einladung, weil `passwortResetEinloesen` `passwort_hash` setzt (Login prüft nur das) und künftig auch `email_bestaetigt_am`.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript, Zod, Postgres (`sebo`), Brevo (`sendEmail`), Vitest. Spec: `docs/superpowers/specs/2026-06-04-kunde-anlegen-design.md`.

---

## File Structure

**Neu:**
- `src/app/(admin)/admin/kunden/neu/schema.ts` — `KundeAnlegenSchema` (Zod) + `parseKundeForm(formData)`. Pur, KEIN `"use server"` → unit-testbar.
- `src/app/(admin)/admin/kunden/neu/actions.ts` — `kundeAnlegenAction` (`"use server"`).
- `src/app/(admin)/admin/kunden/neu/client.tsx` — `KundeAnlegenFormular` (Client).
- `src/app/(admin)/admin/kunden/neu/page.tsx` — Server-Seite (Header + Formular).
- `src/app/app/(modules)/kunden/neu/page.tsx` — Re-Export.
- `src/lib/__tests__/kunde-anlegen-schema.test.ts` — Schema/Parse-Tests.

**Geändert:**
- `src/lib/email/customer-templates.ts` — `kundeEinladungMail(vorname, url)`.
- `src/lib/db/customer-auth.ts` — `passwortResetEinloesen` setzt zusätzlich `email_bestaetigt_am = COALESCE(email_bestaetigt_am, now())`.
- `src/app/(admin)/admin/kunden/page.tsx` — „Новый клиент"-Button im Header.

---

## Task 1: Zod-Schema + Parse-Helper (TDD)

**Files:**
- Create: `src/app/(admin)/admin/kunden/neu/schema.ts`
- Test: `src/lib/__tests__/kunde-anlegen-schema.test.ts`

- [ ] **Step 1: Failing test schreiben**

`src/lib/__tests__/kunde-anlegen-schema.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { KundeAnlegenSchema, parseKundeForm } from "@/app/(admin)/admin/kunden/neu/schema";

describe("KundeAnlegenSchema", () => {
  const b2c = { email: "a@b.com", customer_type: "b2c", einladen: false } as const;

  it("B2C nur mit E-Mail ist gültig", () => {
    expect(KundeAnlegenSchema.safeParse(b2c).success).toBe(true);
  });

  it("ungültige E-Mail → Fehler", () => {
    expect(KundeAnlegenSchema.safeParse({ ...b2c, email: "keine-mail" }).success).toBe(false);
  });

  it("E-Mail wird getrimmt + lowercased", () => {
    const r = KundeAnlegenSchema.safeParse({ ...b2c, email: "  A@B.COM " });
    expect(r.success && r.data.email).toBe("a@b.com");
  });

  it("B2B ohne Firmenname → Fehler", () => {
    const r = KundeAnlegenSchema.safeParse({ email: "a@b.com", customer_type: "b2b", einladen: false });
    expect(r.success).toBe(false);
  });

  it("B2B mit Firmenname → gültig", () => {
    const r = KundeAnlegenSchema.safeParse({
      email: "a@b.com", customer_type: "b2b", company_name: "ACME", einladen: false,
    });
    expect(r.success).toBe(true);
  });
});

describe("parseKundeForm", () => {
  function fd(entries: Record<string, string>): FormData {
    const f = new FormData();
    for (const [k, v] of Object.entries(entries)) f.set(k, v);
    return f;
  }

  it("einladen: 'on' → true", () => {
    const r = parseKundeForm(fd({ email: "a@b.com", customer_type: "b2c", einladen: "on" }));
    expect(r.success && r.data.einladen).toBe(true);
  });

  it("einladen: fehlt → false", () => {
    const r = parseKundeForm(fd({ email: "a@b.com", customer_type: "b2c" }));
    expect(r.success && r.data.einladen).toBe(false);
  });

  it("Default customer_type = b2c wenn leer", () => {
    const r = parseKundeForm(fd({ email: "a@b.com" }));
    expect(r.success && r.data.customer_type).toBe("b2c");
  });
});
```

- [ ] **Step 2: Test laufen lassen — muss fehlschlagen**

Run: `npx vitest run src/lib/__tests__/kunde-anlegen-schema.test.ts`
Expected: FAIL („Failed to resolve import … neu/schema").

- [ ] **Step 3: Schema implementieren**

`src/app/(admin)/admin/kunden/neu/schema.ts`:

```ts
import { z } from "zod";

/** Validierung für das „Kunde anlegen"-Formular. Pur (kein "use server") → testbar. */
export const KundeAnlegenSchema = z.object({
  email:         z.string().trim().email("Некорректный e-mail").toLowerCase(),
  vorname:       z.string().trim().optional(),
  nachname:      z.string().trim().optional(),
  telefon:       z.string().trim().optional(),
  customer_type: z.enum(["b2c", "b2b"]),
  company_name:  z.string().trim().optional(),
  ust_id:        z.string().trim().optional(),
  notiz:         z.string().trim().optional(),
  einladen:      z.boolean(),
}).refine(
  d => d.customer_type !== "b2b" || !!(d.company_name && d.company_name.length > 0),
  { message: "Для B2B укажите название компании", path: ["company_name"] },
);

export type KundeAnlegenInput = z.infer<typeof KundeAnlegenSchema>;

/** FormData → Schema-Eingabe (Checkbox „on"→true). */
export function parseKundeForm(formData: FormData) {
  return KundeAnlegenSchema.safeParse({
    email:         formData.get("email") ?? "",
    vorname:       formData.get("vorname")      ?? undefined,
    nachname:      formData.get("nachname")     ?? undefined,
    telefon:       formData.get("telefon")      ?? undefined,
    customer_type: formData.get("customer_type") ?? "b2c",
    company_name:  formData.get("company_name") ?? undefined,
    ust_id:        formData.get("ust_id")       ?? undefined,
    notiz:         formData.get("notiz")        ?? undefined,
    einladen:      formData.get("einladen") === "on",
  });
}
```

- [ ] **Step 4: Test laufen lassen — muss bestehen**

Run: `npx vitest run src/lib/__tests__/kunde-anlegen-schema.test.ts`
Expected: PASS (8 Fälle).

- [ ] **Step 5: Commit**

```bash
git add "src/app/(admin)/admin/kunden/neu/schema.ts" src/lib/__tests__/kunde-anlegen-schema.test.ts
git commit -m "feat(kunden): Zod-Schema + parseKundeForm fuer Kunde-anlegen"
```

---

## Task 2: E-Mail-Template `kundeEinladungMail`

**Files:**
- Modify: `src/lib/email/customer-templates.ts` (neue exportierte Funktion, am Dateiende vor evtl. weiteren Exports einfügen)

- [ ] **Step 1: Template-Funktion ergänzen**

Am Ende von `src/lib/email/customer-templates.ts` anfügen (nutzt die vorhandenen Helfer `vintageEmailFrame` + `ctaButton` aus derselben Datei):

```ts
/** Einladung in den Kundenbereich (Admin legt das Konto an). */
export function kundeEinladungMail(vorname: string, url: string): string {
  const anrede = vorname ? `Здравствуйте, ${vorname}!` : "Здравствуйте!";
  return vintageEmailFrame(`
    <p style="color: #4A2C1A;">${anrede}</p>
    <p style="color: #4A2C1A; line-height: 1.7;">
      Для вас создан личный кабинет в Galerie du Temps.<br>
      Задайте пароль, чтобы войти и видеть свои заказы:
    </p>
    ${ctaButton("Задать пароль", url)}
    <p style="color: #8B6F47; font-size: 13px; line-height: 1.6;">
      Ссылка действительна 7 дней. Если вы не ожидали это письмо, просто проигнорируйте его.
    </p>
  `, "Добро пожаловать");
}
```

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add src/lib/email/customer-templates.ts
git commit -m "feat(email): kundeEinladungMail-Template (Portal-Einladung)"
```

---

## Task 3: `passwortResetEinloesen` bestätigt E-Mail mit

**Files:**
- Modify: `src/lib/db/customer-auth.ts` (Funktion `passwortResetEinloesen`, das `UPDATE`)

- [ ] **Step 1: SQL um `email_bestaetigt_am` erweitern**

In `src/lib/db/customer-auth.ts` das `UPDATE` in `passwortResetEinloesen` ersetzen — eine Zeile ergänzen (`email_bestaetigt_am = COALESCE(...)`):

Vorher:
```ts
    `UPDATE sebo.customers
     SET passwort_hash = $1,
         password_reset_token = NULL,
         password_reset_expires = NULL
     WHERE password_reset_token = $2
       AND password_reset_expires > now()`,
```

Nachher:
```ts
    `UPDATE sebo.customers
     SET passwort_hash = $1,
         password_reset_token = NULL,
         password_reset_expires = NULL,
         email_bestaetigt_am = COALESCE(email_bestaetigt_am, now())
     WHERE password_reset_token = $2
       AND password_reset_expires > now()`,
```

> Begründung: Der Klick auf den per-E-Mail zugestellten Link beweist E-Mail-Besitz. Nützt der Einladung (frisch angelegter Kunde wird sofort bestätigt) UND dem normalen Reset. `COALESCE` überschreibt eine bestehende Bestätigung NICHT.

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add src/lib/db/customer-auth.ts
git commit -m "feat(auth): passwortResetEinloesen setzt email_bestaetigt_am (COALESCE)"
```

---

## Task 4: Server-Action `kundeAnlegenAction`

**Files:**
- Create: `src/app/(admin)/admin/kunden/neu/actions.ts`

- [ ] **Step 1: Action schreiben**

```ts
"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdminSession } from "@/lib/auth/config";
import { getModuleBase } from "@/lib/module-base-server";
import { customerByEmail, customerErstellen } from "@/lib/db/customers";
import { noteErstellen } from "@/lib/db/crm";
import { passwortResetTokenSetzen } from "@/lib/db/customer-auth";
import { sendEmail } from "@/lib/email";
import { kundeEinladungMail } from "@/lib/email/customer-templates";
import { siteUrl } from "@/lib/site-url";
import { parseKundeForm } from "./schema";

export type KundeAnlegenResult = { ok: false; fehler: string };

/**
 * Legt ein Kundenkonto an. Bei Erfolg redirect auf die Detailseite (wirft
 * NEXT_REDIRECT) — daher wird nur der Fehlerfall als Wert zurückgegeben.
 */
export async function kundeAnlegenAction(
  _prev: KundeAnlegenResult | null,
  formData: FormData,
): Promise<KundeAnlegenResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, fehler: "Нет прав" };

  const parsed = parseKundeForm(formData);
  if (!parsed.success) {
    return { ok: false, fehler: parsed.error.issues[0]?.message ?? "Неверный ввод" };
  }
  const d = parsed.data;

  // Dublettencheck — kein stilles Überschreiben eines bestehenden Kontos.
  const existing = await customerByEmail(d.email);
  if (existing) return { ok: false, fehler: "Клиент с таким e-mail уже существует" };

  const created = await customerErstellen({
    email:          d.email,
    vorname:        d.vorname || undefined,
    nachname:       d.nachname || undefined,
    telefon:        d.telefon || undefined,
    customer_type:  d.customer_type === "b2b" ? "b2b_verified" : "b2c",
    company_name:   d.customer_type === "b2b" ? (d.company_name || undefined) : undefined,
    ust_id:         d.customer_type === "b2b" ? (d.ust_id || undefined) : undefined,
    agb_akzeptiert: false,
  });

  // Interne Notiz → sebo.notes (best-effort, blockiert das Anlegen nicht).
  if (d.notiz && d.notiz.length > 0) {
    await noteErstellen({
      customer_id:  created.id,
      inhalt:       d.notiz,
      erstellt_von: session.user.email ?? undefined,
    }).catch(err => console.error("[kunde-anlegen] Notiz:", err));
  }

  // Optional: Portal-Einladung (Default an im Formular). Mailfehler ⇒ Kunde
  // bleibt angelegt, Flag ans Redirect-Ziel.
  let mailFail = false;
  if (d.einladen) {
    try {
      const token = await passwortResetTokenSetzen(d.email, 168); // 7 Tage
      if (token) {
        await sendEmail({
          to:          [{ email: d.email, name: d.vorname || d.email }],
          subject:     "Добро пожаловать — Galerie du Temps",
          htmlContent: kundeEinladungMail(d.vorname || "", siteUrl(`/kunde/passwort-neu?token=${token}`)),
          tags:        ["kunde-einladung"],
        });
      } else {
        mailFail = true;
      }
    } catch (err) {
      console.error("[kunde-anlegen] Einladung:", err);
      mailFail = true;
    }
  }

  const base = await getModuleBase();
  revalidatePath("/admin/kunden");
  revalidatePath("/app/kunden");
  redirect(`${base}/kunden/${created.id}?neu=1${mailFail ? "&mail=fail" : ""}`);
}
```

> `redirect()` steht am Ende AUSSERHALB jedes try/catch → das geworfene `NEXT_REDIRECT` wird nicht verschluckt. TypeScript ist zufrieden, weil `redirect()` `never` zurückgibt.

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: PASS (prüft u.a., dass `customerErstellen`/`noteErstellen`/`sendEmail`-Signaturen passen).

- [ ] **Step 3: Commit**

```bash
git add "src/app/(admin)/admin/kunden/neu/actions.ts"
git commit -m "feat(kunden): kundeAnlegenAction (Anlegen + optionale Portal-Einladung)"
```

---

## Task 5: Client-Formular `KundeAnlegenFormular`

**Files:**
- Create: `src/app/(admin)/admin/kunden/neu/client.tsx`

- [ ] **Step 1: Formular schreiben**

```tsx
"use client";

import { useActionState, useState } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { AlertCircle } from "lucide-react";
import { kundeAnlegenAction, type KundeAnlegenResult } from "./actions";

export function KundeAnlegenFormular() {
  const [state, formAction, isPending] = useActionState<KundeAnlegenResult | null, FormData>(
    kundeAnlegenAction, null,
  );
  const [typ, setTyp] = useState<"b2c" | "b2b">("b2c");

  return (
    <form action={formAction} className="space-y-5 max-w-xl">
      {state?.ok === false && (
        <div className="settings-danger flex items-center gap-3 p-4 text-sm font-sans" style={{ color: "#A53E26" }}>
          <AlertCircle className="w-4 h-4 shrink-0" /> {state.fehler}
        </div>
      )}

      <Input label="E-mail" name="email" type="email" tone="app" required autoComplete="off" />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Input label="Имя"     name="vorname"  tone="app" />
        <Input label="Фамилия" name="nachname" tone="app" />
      </div>

      <Input label="Телефон" name="telefon" type="tel" tone="app" />

      {/* Kundentyp-Segment → schreibt in verstecktes Feld customer_type */}
      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-sans uppercase tracking-widest" style={{ color: "var(--color-ink-mute)" }}>
          Тип клиента
        </span>
        <input type="hidden" name="customer_type" value={typ} />
        <div className="inline-flex p-0.5 w-fit" style={{ background: "var(--color-bone)", borderRadius: "var(--radius-app)" }}>
          {([["b2c", "Частный"], ["b2b", "B2B"]] as const).map(([v, lbl]) => (
            <button
              key={v} type="button" onClick={() => setTyp(v)} aria-pressed={typ === v}
              className="px-4 h-9 text-sm transition-colors"
              style={{
                borderRadius: "var(--radius-app)",
                background:   typ === v ? "var(--color-app-surface)" : "transparent",
                color:        typ === v ? "var(--color-coral)" : "var(--color-ink-mute)",
                boxShadow:    typ === v ? "0 1px 2px rgba(0,0,0,0.08)" : "none",
              }}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      {typ === "b2b" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input label="Название компании" name="company_name" tone="app" required />
          <Input label="БИН / УНП"          name="ust_id"       tone="app" />
        </div>
      )}

      <Textarea label="Внутренняя заметка" name="notiz" tone="app" rows={3} />

      <label className="flex items-start gap-3 cursor-pointer">
        <input
          type="checkbox" name="einladen" defaultChecked
          style={{ accentColor: "var(--color-coral)", width: 18, height: 18, marginTop: 2 }}
        />
        <span className="text-sm font-sans" style={{ color: "var(--color-ink)" }}>
          Пригласить в личный кабинет
          <span className="block text-xs" style={{ color: "var(--color-ink-mute)" }}>
            Клиент получит письмо со ссылкой для установки пароля (действует 7 дней).
          </span>
        </span>
      </label>

      <div className="flex justify-end pt-2">
        <Button variant="step" type="submit" loading={isPending}>Создать клиента</Button>
      </div>
    </form>
  );
}
```

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add "src/app/(admin)/admin/kunden/neu/client.tsx"
git commit -m "feat(kunden): Anlege-Formular (Segment B2C/B2B, Einladung default an)"
```

---

## Task 6: Server-Seite + `/app`-Re-Export

**Files:**
- Create: `src/app/(admin)/admin/kunden/neu/page.tsx`
- Create: `src/app/app/(modules)/kunden/neu/page.tsx`

- [ ] **Step 1: Server-Seite schreiben**

`src/app/(admin)/admin/kunden/neu/page.tsx`:

```tsx
import { getModuleBase } from "@/lib/module-base-server";
import { requireModul } from "@/lib/db/operator-modules";
import { UserPlus } from "lucide-react";
import { BackLink } from "@/components/ui/back-link";
import { KundeAnlegenFormular } from "./client";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Новый клиент" };
export const dynamic = "force-dynamic";

export default async function KundeNeuPage() {
  await requireModul("kunden");
  const base = await getModuleBase();

  return (
    <div className="space-y-5 max-w-xl">
      <BackLink href={`${base}/kunden`}>Клиенты</BackLink>

      <header>
        <p className="eyebrow">✦ Клиенты</p>
        <h1 className="list-title flex items-center gap-2">
          <UserPlus className="w-5 h-5" style={{ color: "var(--color-coral)" }} />
          Новый клиент
        </h1>
        <p className="list-sub">Создать клиента с доступом в личный кабинет</p>
      </header>

      <KundeAnlegenFormular />
    </div>
  );
}
```

- [ ] **Step 2: Re-Export schreiben**

`src/app/app/(modules)/kunden/neu/page.tsx`:

```tsx
export { default } from "@/app/(admin)/admin/kunden/neu/page";
```

- [ ] **Step 3: Typecheck**

Run: `npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add "src/app/(admin)/admin/kunden/neu/page.tsx" "src/app/app/(modules)/kunden/neu/page.tsx"
git commit -m "feat(kunden): Seite /kunden/neu + /app-Re-Export"
```

---

## Task 7: „Новый клиент"-Button auf der Kundenliste

**Files:**
- Modify: `src/app/(admin)/admin/kunden/page.tsx` (Header-Bereich, aktuell Zeilen 38-46)

- [ ] **Step 1: Header um Button erweitern**

Den Titel-Block in eine `justify-between`-Zeile mit dem Button packen. Ersetze:

```tsx
    <div className="space-y-6 max-w-5xl">
      <div className="flex items-center gap-2">
        <Users className="w-5 h-5" style={{ color: "var(--color-coral)" }} />
        <div>
          <p className="eyebrow">✦ Клиенты</p>
          <h1 className="list-title">Клиенты</h1>
          <p className="list-sub">Всего клиентов: {daten.gesamt}</p>
        </div>
      </div>
```

durch:

```tsx
    <div className="space-y-6 max-w-5xl">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <Users className="w-5 h-5" style={{ color: "var(--color-coral)" }} />
          <div>
            <p className="eyebrow">✦ Клиенты</p>
            <h1 className="list-title">Клиенты</h1>
            <p className="list-sub">Всего клиентов: {daten.gesamt}</p>
          </div>
        </div>
        <Link href={`${base}/kunden/neu`} className="btn-step btn-step--primary">
          + Новый клиент
        </Link>
      </div>
```

> `Link` und `base` sind in der Datei bereits vorhanden (Zeile 3 Import, Zeile 30 `base`). Keine neuen Imports nötig.

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add "src/app/(admin)/admin/kunden/page.tsx"
git commit -m "feat(kunden): 'Novyj klient'-Button auf der Kundenliste"
```

---

## Task 8: Vollverifikation + Stand + Push

**Files:**
- Modify: `PROJECT_STATE.md`

- [ ] **Step 1: Volllauf grün**

Run: `npx tsc --noEmit`
Expected: PASS.
Run: `npx vitest run`
Expected: PASS (inkl. der neuen Schema-Tests; bestehende 204+ grün).
Run: `npx next build`
Expected: „Compiled successfully" (Exit aus dem Log lesen).

- [ ] **Step 2: Live-Verifikation (nach Deploy)**

1. `/app/kunden` → „+ Новый клиент" → Formular.
2. B2C anlegen MIT Einladung → landet auf `/app/kunden/[id]`; Kunde in der Liste; Einladungs-Mail kommt an; Link `/kunde/passwort-neu?token=…` → Passwort setzen → Login → `/kunde`-Dashboard (0 Заказов, 0 ₸).
3. B2B ohne Firmenname → Inline-Fehler; mit Firmenname → angelegt als `b2b_verified`.
4. Doppelte E-Mail → Fehlermeldung „Клиент с таким e-mail уже существует".
5. Anlegen OHNE Einladung → kein Mailversand; Kunde ohne `passwort_hash` (kein Login bis Selbst-Reset).
6. Interne Notiz → erscheint auf der Detailseite (sebo.notes).

- [ ] **Step 3: PROJECT_STATE.md aktualisieren**

- Changelog-Eintrag oben (UTC via `date -u +"%Y-%m-%d %H:%M UTC"`):
  `feat(kunden): Kundenkonto anlegen (/app/kunden/neu) mit optionaler Portal-Einladung; passwortResetEinloesen bestätigt E-Mail mit; kundeEinladungMail-Template`.
- Im „Offen"-Abschnitt Teilprojekt A als erledigt markieren; B/C als offen belassen.

- [ ] **Step 4: Commit + Push**

```bash
git add PROJECT_STATE.md
git commit -m "docs(state): Kunde-anlegen (Teilprojekt A) — Changelog + Stand"
git push
```

Expected: `pre-push`-Hook passiert (jüngster Commit fasst `PROJECT_STATE.md` an) → Coolify-Deploy.

---

## Self-Review (durchgeführt)

**Spec-Coverage:** Felder/Validierung (T1) · Einladungs-Mail (T2) · E-Mail-Bestätigung beim Einlösen (T3) · Action inkl. Dublettencheck/Typ-Mapping/Notiz/Einladung/Redirect (T4) · Formular Segment+B2B-bedingt+Checkbox-default-an (T5) · Seite+Re-Export+`requireModul` (T6) · Button (T7) · Verifikation+Stand (T8). Alle Spec-Punkte abgedeckt.

**Placeholder-Scan:** Keine TBD/TODO; jeder Code-Step zeigt vollständigen Code; Tests mit echtem Code.

**Typ-Konsistenz:** `KundeAnlegenSchema`/`parseKundeForm`/`KundeAnlegenInput` (T1) → von Action (T4) genutzt; `kundeAnlegenAction`/`KundeAnlegenResult` (T4) → von Client (T5) genutzt; `kundeEinladungMail` (T2) → Action (T4); `KundeAnlegenFormular` (T5) → Seite (T6). `customer_type`-Mapping `b2b→b2b_verified` konsistent mit DB-CHECK.

**Out of scope (YAGNI):** Adressen, Bulk, Bearbeiten, erneute Einladung aus Detail, Lead-Dedup, Toast für `?mail=fail` (optionale Politur — Query-Flag wird gesetzt, Anzeige kann später ergänzt werden), Consignment (Teilprojekt C).
