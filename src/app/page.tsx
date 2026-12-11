import React from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { DiscoveryHome } from "@/components/home/discovery-home";
import { HeroLogoSpotlight } from "@/components/home/hero-logo-spotlight";
import { CookieBanner } from "@/components/cookie-banner";
import { startseitenProdukte } from "@/lib/db/produkte-public";
import { getLocale } from "@/i18n";
import { auth } from "@/lib/auth/config";
import { getSpotlightConfig } from "@/lib/db/heros";
import type { ProduktListItem } from "@/types/produkt";
import styles from "@/components/home/discovery-home.module.css";

export const metadata: Metadata = {
  title: "Galerie der Zeit — European Vintage Jewelry, Watches & Antiques",
  description: "Curated European vintage jewelry, pearls, timepieces, and collectible antiques with worldwide shipping from Vienna.",
};

export default async function HomePage() {
  // HTML must contain the current request's CSP nonce, including cookie controls.
  await connection();
  const [locale, session, spotlight] = await Promise.all([
    getLocale(), auth().catch(() => null), getSpotlightConfig().catch(() => null),
  ]);
  const role = session?.user?.role;
  const accountHref = role === "customer" ? "/kunde"
    : role === "affiliate" ? "/affiliate"
    : role === "admin" || role === "superadmin" ? "/admin" : "/kunde/anmelden";
  let products: ProduktListItem[] = [];
  let unavailable = false;
  try {
    products = await startseitenProdukte(24);
  } catch {
    unavailable = true;
  }
  // The original brand experience stays visible before the available pieces.
  // Saved landing-builder pages remain available on their own URLs.
  return <div className={styles.page}>
    <DiscoveryHome products={products} locale={locale} unavailable={unavailable} accountHref={accountHref}
      hero={<HeroLogoSpotlight
        eyebrow={spotlight?.eyebrow || undefined}
        ctaPrimaryLabel={spotlight?.cta1_text || undefined}
        ctaPrimaryHref={spotlight?.cta1_href || undefined}
        ctaSecondaryLabel={spotlight?.cta2_text || ""}
        ctaSecondaryHref={spotlight?.cta2_href || undefined}
        logoScale={spotlight?.logo_scale ?? 100}
      />}
    />
    <CookieBanner />
  </div>;
}
