"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Input }    from "@/components/ui/input";
import { Button }   from "@/components/ui/button";
import { AlertCircle, User } from "lucide-react";
import { customerRegistrierenAction } from "./actions";

/* ──────────────────────────────────────────────────────────────────────────
 * RegistrierungsFormular für private Kunden.
 *
 * Galerie-Palette (paper-card, ink-text, coral-active). Form-Sections sind
 * Fieldsets mit Icon-Headern statt eingelassene Karten — flacher, weniger
 * Visual-Noise als die alte dark-vintage-brown Version.
 * ────────────────────────────────────────────────────────────────────────── */
export function RegistrierungsFormular() {
  const [state, formAction, isPending] = useActionState(customerRegistrierenAction, null);
  const e = (field: string) => state?.errors?.[field]?.[0];

  return (
    <form action={formAction} className="space-y-6">
      <input type="hidden" name="tab" value="privat" />

      {/* ─── Top-Level-Fehler ──────────────────────────────── */}
      {state?.fehler && (
        <div
          className="flex items-start gap-2.5 p-3 text-sm"
          style={{
            background: "rgba(232,112,58,0.08)",
            border:     "1px solid rgba(232,112,58,0.35)",
            color:      "var(--color-coral-deep, #A53E26)",
          }}
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{state.fehler}</span>
        </div>
      )}

      {/* ─── Personal Data ─────────────────────────────────── */}
      <Section icon={User} title="Personal Details">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input label="First Name" name="vorname"  required error={e("vorname")} />
          <Input label="Last Name"  name="nachname" required error={e("nachname")} />
        </div>
        <Input
          label="Email (required for account verification)"
          name="email"
          type="email"
          required
          error={e("email")}
          hint="We will send a confirmation link to this address to activate your account"
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input label="Password"         name="passwort"     type="password" required error={e("passwort")}     hint="At least 8 characters" />
          <Input label="Confirm Password" name="passwort_wdh" type="password" required error={e("passwort_wdh")} />
        </div>
      </Section>

      {/* ─── AGB ───────────────────────────────────────────── */}
      <label
        className="flex items-start gap-3 cursor-pointer p-3"
        style={{
          background: "var(--color-bone)",
          border:     "1px solid var(--color-line)",
        }}
      >
        <input
          type="checkbox"
          name="agb_akzeptiert"
          required
          className="mt-0.5 w-4 h-4"
          style={{ accentColor: "var(--color-coral)" }}
        />
        <span className="text-sm" style={{ color: "var(--color-ink)" }}>
          I accept the{" "}
          <Link
            href="/impressum"
            target="_blank"
            style={{ color: "var(--color-coral)", textDecoration: "underline", textUnderlineOffset: 2 }}
          >
            terms
          </Link>{" "}
          and{" "}
          <Link
            href="/datenschutz"
            target="_blank"
            style={{ color: "var(--color-coral)", textDecoration: "underline", textUnderlineOffset: 2 }}
          >
            privacy policy
          </Link>
        </span>
      </label>
      {e("agb_akzeptiert") && (
        <p
          className="text-xs"
          style={{ color: "var(--color-coral-deep, #A53E26)" }}
        >
          {e("agb_akzeptiert")}
        </p>
      )}

      <Button type="submit" loading={isPending} className="w-full justify-center" size="lg">
        Create Account
      </Button>
    </form>
  );
}

/* ── Sub-Components ──────────────────────────────────────────────────── */

function Section({
  icon: Icon, title, children,
}: {
  icon:     React.ElementType;
  title:    string;
  children: React.ReactNode;
}) {
  return (
    <fieldset className="space-y-4">
      <legend
        className="flex items-center gap-2 pb-3 w-full text-[11px] uppercase font-medium"
        style={{
          letterSpacing: "0.22em",
          color:         "var(--color-ink)",
          borderBottom:  "1px solid var(--color-line)",
        }}
      >
        <Icon className="w-3.5 h-3.5" style={{ color: "var(--color-coral)" }} />
        {title}
      </legend>
      {children}
    </fieldset>
  );
}
