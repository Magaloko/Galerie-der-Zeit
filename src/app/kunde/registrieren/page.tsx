import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { RegistrierungsFormular } from "./registrierungs-formular";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Create Account" };

export default function RegistrierenPage() {
  return (
    <AuthShell
      eyebrow="Registration"
      titel="Create Account"
      size="wide"
      footer={
        <p className="text-sm" style={{ color: "var(--color-ink-soft)" }}>
          Already have an account?{" "}
          <Link
            href="/kunde/anmelden"
            className="hover:opacity-80 transition-opacity"
            style={{
              color:                "var(--color-coral)",
              textDecoration:       "underline",
              textUnderlineOffset:  2,
            }}
          >
            Sign in
          </Link>
        </p>
      }
    >
      <RegistrierungsFormular />
    </AuthShell>
  );
}
