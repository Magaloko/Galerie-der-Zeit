import React from "react";
import Link from "next/link";
import { dictionaryFor, type Locale } from "@/i18n";
import type { ProduktListItem } from "@/types/produkt";
import { discoveryCopy } from "./discovery-copy";
import { DiscoveryGrid } from "./discovery-grid";
import { DiscoveryMenu } from "./discovery-menu";
import styles from "./discovery-home.module.css";

export function DiscoveryHome({ products, locale, unavailable = false, accountHref = "/kunde/anmelden", hero, totalCount }: {
  products: ProduktListItem[]; locale: Locale; unavailable?: boolean; accountHref?: string; hero?: React.ReactNode; totalCount?: number;
}) {
  const c = discoveryCopy(locale);
  const t = dictionaryFor(locale);
  const count = totalCount ?? products.length;
  const catalogLabel = count > 0 ? `${c.all} (${count})` : c.all;
  return (
    <div className={styles.home} lang="en">
      <a className={styles.skip} href="#pieces">{c.skip}</a>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link href="/" className={styles.brand}>Galerie der Zeit<small>{c.location}</small></Link>
          <DiscoveryMenu
            menuLabel={t.nav.menu}
            accountHref={accountHref}
            labels={{
              dostupnye: "Available Now",
              katalog: t.nav.katalog,
              instagram: "Instagram",
              about: t.nav.about,
              kontakt: t.nav.kontakt,
              journal: t.nav.journal,
              wunschliste: t.nav.wunschliste,
              konto: t.nav.konto,
            }}
          />
        </div>
      </header>
      <main className={styles.content}>
        {hero}
        <div className={styles.vintageSection}>
        <div className={styles.main} id="pieces">
        <div className={styles.intro}>
          <div className={styles.eyebrowRow}>
            <p className={styles.eyebrow}>{c.eyebrow}</p>
            <svg className={styles.flourishInline} viewBox="0 0 60 12" fill="none" aria-hidden="true">
              <path d="M2 6C12 6 15 2 22 2C28 2 28 10 34 10C40 10 43 4 50 4C54 4 56 6 58 6" stroke="#B69B66" strokeWidth="1.2" strokeLinecap="round" />
              <circle cx="30" cy="6" r="1.5" fill="#B69B66" />
            </svg>
          </div>
          <h1>{c.heading}</h1>
          <p className={styles.introCopy}>{c.intro}</p>
        </div>
        {unavailable || products.length === 0 ? (
          <p className={styles.notice} role="status">{unavailable ? c.unavailable : c.empty}</p>
        ) : (
          <DiscoveryGrid
            products={products}
            labels={{
              selection: c.selection,
              filterAll: c.filterAll,
              filterAlmaty: c.filterAlmaty,
              filterVienna: c.filterVienna,
              badgeAlmaty: c.badgeAlmaty,
              badgeVienna: c.badgeVienna,
              locAlmaty: c.locAlmaty,
              locVienna: c.locVienna,
              filterEmpty: c.filterEmpty,
            }}
          />
        )}
        <div className={styles.actions}>
          <Link href="/katalog" className={styles.catalog}>{catalogLabel}<span aria-hidden="true">→</span></Link>
          <p className={styles.reassurance}>{c.reassurance}</p>
          <Link href="/kontakt?intent=sourcing" className={styles.contact}>Bespoke Sourcing in Europe</Link>
          <Link href="/kontakt" className={styles.contact}>{c.contact}</Link>
        </div>
        </div>
        </div>
      </main>
      <footer className={styles.footer}>
        <div className={styles.footerTop}><span>Galerie der Zeit · {c.city}</span><Link href="/about">{t.nav.about}</Link></div>
        <nav className={styles.legal} aria-label={t.footer.info}>
          <Link href="/impressum">{t.footer.impressum}</Link>
          <Link href="/datenschutz">{t.footer.datenschutz}</Link>
          <Link href="/agb">{t.footer.agb}</Link>
          <Link href="/widerruf">{c.returns}</Link>
          <button type="button" data-cookie-settings>{t.footer.cookies}</button>
        </nav>
      </footer>
    </div>
  );
}
