import Link from "next/link";
import { Mail, CheckCircle2, ArrowRight } from "lucide-react";
import { AuthShell } from "@/components/auth/auth-shell";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Registration Complete" };

export default function ErfolgPage() {
  return (
    <AuthShell
      eyebrow="Registration"
      titel="Account Created!"
      footer={
        <Link
          href="/"
          className="text-[11px] uppercase font-medium hover:opacity-80 transition-opacity"
          style={{ letterSpacing: "0.22em", color: "var(--color-ink-mute)" }}
        >
          ← Back to Home
        </Link>
      }
    >
      <div className="text-center space-y-5">
        <div
          className="inline-flex items-center justify-center"
          style={{
            width:        64,
            height:       64,
            background:   "rgba(127,140,90,0.12)",
            border:       "1px solid rgba(127,140,90,0.40)",
            borderRadius: "50%",
          }}
        >
          <CheckCircle2 className="w-8 h-8" style={{ color: "#52663F" }} />
        </div>

        <div
          className="flex items-center justify-center gap-2"
          style={{ color: "var(--color-coral)" }}
        >
          <Mail className="w-4 h-4" />
          <p
            className="text-[11px] uppercase font-medium"
            style={{ letterSpacing: "0.22em" }}
          >
            Confirm your email
          </p>
        </div>

        <p
          className="text-sm"
          style={{
            fontFamily: "var(--font-italic)",
            fontStyle:  "italic",
            color:      "var(--color-ink-soft)",
            lineHeight: 1.6,
          }}
        >
          We have sent you an email with a confirmation link. Click the link
          to activate your account and sign in.
        </p>

        <Link
          href="/kunde/anmelden"
          className="btn-coral btn-coral-sm inline-flex items-center gap-2 mt-2"
        >
          Go to Sign In <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </AuthShell>
  );
}
