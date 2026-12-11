import Link from "next/link";
import { WarenkorbClient } from "./client";
import { StepIndicator } from "@/components/checkout/step-indicator";
import { TrustStrip } from "@/components/checkout/trust-strip";
import { isFeatureEnabled } from "@/lib/db/feature-flags";
import { ArrowRight, MessageCircle } from "lucide-react";
import type { Metadata } from "next";
import { getDictionary } from "@/i18n";

export const metadata: Metadata = {
  title:       "Shopping Bag",
  description: "Your selected pieces at Galerie der Zeit",
  alternates:  { canonical: "/warenkorb" },
  robots:      { index: false, follow: true },
};

export default async function WarenkorbPage() {
  const { t } = await getDictionary();
  const kaufenAktiv = await isFeatureEnabled("kaufen_aktiv").catch(() => true);

  // Schaufenster-Modus: keine Korzina/Bezahlung → Hinweis + Weg zur Anfrage.
  if (!kaufenAktiv) {
    return (
      <div style={{ background: "var(--color-paper)", color: "var(--color-ink)" }}
           className="min-h-[100dvh] flex items-center justify-center px-6 py-20">
        <div className="max-w-md text-center">
          <p className="text-[11px] uppercase font-medium mb-3" style={{ letterSpacing: "0.28em", color: "var(--color-coral)" }}>✦ Gallery Showcase</p>
          <h1 className="mb-4" style={{ fontFamily: "var(--font-display)", fontSize: "clamp(1.75rem,4vw,2.5rem)", color: "var(--color-ink)", lineHeight: 1.1 }}>
            Orders by Inquiry
          </h1>
          <p className="text-sm mb-8" style={{ fontFamily: "var(--font-italic)", fontStyle: "italic", color: "var(--color-ink-soft)", lineHeight: 1.6 }}>
            You can reserve any piece by sending an inquiry — our curator will confirm
            availability, price, and worldwide shipping options.
          </p>
          <div className="flex flex-wrap gap-3 justify-center">
            <Link href="/katalog" className="btn-coral btn-coral-lg inline-flex items-center gap-2">
              Explore Catalog <ArrowRight className="w-4 h-4" />
            </Link>
            <Link href="/kontakt" className="btn-coral btn-coral-ghost btn-coral-lg inline-flex items-center gap-2">
              <MessageCircle className="w-4 h-4" /> Contact Us
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      style={{ background: "var(--color-paper)", color: "var(--color-ink)" }}
      className="min-h-[100dvh] pb-32 lg:pb-16"
    >
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 md:py-14">

        <StepIndicator current="cart" />

        <header className="mb-8 text-center">
          <p
            className="text-[11px] uppercase font-medium mb-3"
            style={{ letterSpacing: "0.28em", color: "var(--color-coral)" }}
          >
            ✦ Step 1
          </p>
          <h1
            style={{
              fontFamily: "var(--font-display)",
              fontSize:   "clamp(2rem, 4.5vw, 2.75rem)",
              color:      "var(--color-ink)",
              lineHeight: 1.05,
            }}
          >
            {t.cart.titel}
          </h1>
        </header>

        <WarenkorbClient
          labels={{
            leer:            t.cart.leer,
            leer_text:       t.cart.leer_text,
            zum_katalog:     t.cart.zum_katalog,
            zusammenfassung: t.cart.zusammenfassung,
            coupon:          t.cart.coupon,
            code_aktiv:      t.cart.code_aktiv,
            code_eingeben:   t.cart.code_eingeben,
            zwischensumme:   t.cart.zwischensumme,
            rabatt:          t.cart.rabatt,
            versand:         t.cart.versand,
            versand_calc:    t.cart.versand_calc,
            inkl_ust:        t.cart.inkl_ust,
            summe:           t.cart.summe,
            zur_kasse:       t.cart.zur_kasse,
            laedt:           t.cart.laedt,
            sichere_zahlung: t.cart.sichere_zahlung,
            coupon_fehler:   t.cart.coupon_fehler,
            checkout_fehler: t.cart.checkout_fehler,
            entfernen:       t.cart.entfernen,
          }}
        />

        <TrustStrip />
      </div>
    </div>
  );
}
