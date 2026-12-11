import type { Metadata } from "next";
import Link from "next/link";
import { ArrowDown, ArrowRight, CreditCard, PackageCheck, Search } from "lucide-react";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "Shipping & Payment — Worldwide Delivery from Vienna",
  description: "How to select a vintage piece at Galerie der Zeit, confirm payment, and arrange worldwide shipping from Vienna, Austria.",
  alternates: { canonical: "/dostavka" },
};

export default function DeliveryPage() {
  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <div className={styles.heroInner}>
          <div className={styles.heroCopy}>
            <p className={styles.eyebrow}>Galerie der Zeit</p>
            <h1>Shipping<br />&amp; Payment</h1>
            <p className={styles.intro}>
              Curated European vintage jewelry, watches, and antiques shipped worldwide from Vienna.
              We are happy to confirm availability, payment, and delivery options to your destination.
            </p>
            <div className={styles.heroActions}>
              <Link href="/katalog" className={styles.primary}>
                Explore Catalog <ArrowRight size={18} aria-hidden="true" />
              </Link>
              <a href="#how-to-order" className={styles.heroLink}>
                How to Order <ArrowDown size={17} aria-hidden="true" />
              </a>
            </div>
          </div>
          <DeliveryIllustration />
        </div>
      </header>

      <div className={styles.content}>
        <section className={styles.order} aria-labelledby="how-to-order">
          <h2 id="how-to-order" tabIndex={-1}>How to Order</h2>
          <ol className={styles.steps} role="list">
            <li>
              <span className={styles.stepNumber} aria-hidden="true">01</span>
              <h3>Choose Your Piece</h3>
              <p>Browse the <Link href="/katalog">catalog</Link>. Each listing shows detailed photos, USD pricing, condition notes, and dispatch location.</p>
            </li>
            <li>
              <span className={styles.stepNumber} aria-hidden="true">02</span>
              <h3>Ask Any Questions</h3>
              <p>Message us directly from the piece page if you would like measurements, additional daylight photos, hallmark close-ups, or provenance details.</p>
            </li>
            <li>
              <span className={styles.stepNumber} aria-hidden="true">03</span>
              <h3>Confirm &amp; Dispatch</h3>
              <p>Before finalizing your order, we confirm availability, final total, payment method, and insured shipping to your address.</p>
            </li>
          </ol>
        </section>

        <div className={styles.details}>
          <section className={styles.card}>
            <PackageCheck className={styles.icon} size={28} aria-hidden="true" />
            <h2>Worldwide Shipping</h2>
            <p>Shipping cost and transit time depend on your destination, piece size, and carrier. We confirm exact shipping terms and any customs notes before finalizing your order.</p>
            <p>Once dispatched, we share your tracking number as soon as the carrier issues it.</p>
          </section>
          <section className={styles.card}>
            <CreditCard className={styles.icon} size={28} aria-hidden="true" />
            <h2>Payment &amp; Order Support</h2>
            <p>Available payment methods are shown at checkout. If you need assistance, feel free to contact us beforehand. Questions about returns, condition, or packaging are always welcome.</p>
            <Link href="/kontakt" className={styles.textLink}>
              Contact Us <ArrowRight size={18} aria-hidden="true" />
            </Link>
          </section>
        </div>

        <section className={styles.sourcing}>
          <Search className={styles.icon} size={28} aria-hidden="true" />
          <div>
            <h2>Bespoke Sourcing in Europe</h2>
            <p>Looking for a specific piece of jewelry, tableware, or vintage collectible? Share your wishlist, budget, and destination city. We will confirm feasibility and terms personally. Submitting an inquiry does not create an obligation or reservation.</p>
            <Link href="/kontakt?intent=sourcing" className={styles.textLink}>
              Submit a Sourcing Request <ArrowRight size={18} aria-hidden="true" />
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}

function DeliveryIllustration() {
  return (
    <svg
      className={styles.illustration}
      viewBox="0 0 510 375"
      fill="none"
      aria-hidden="true"
      focusable="false"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="17" y="17" width="476" height="341" rx="3" opacity=".52" />
      <path d="M17 51h15V32h21m404 0h21v19h15m0 273h-15v19h-21m-404 0H32v-19H17" />
      <path d="M112 92c53-47 169-45 234-3 49 32 80 75 78 137-1 35-25 65-61 80" strokeDasharray="3 7" opacity=".57" />
      <circle cx="111" cy="93" r="4" fill="currentColor" />
      <circle cx="362" cy="306" r="4" fill="currentColor" />
      <path d="M67 298h51m-38 10h38m-27 10h27M402 86h46m-43 9h43m-33 9h33" opacity=".55" />
      <path d="M105 241v16m-8-8h16m273-83v18m-9-9h18M145 104v12m-6-6h12" />
      <path d="M141 189l111-39 121 41-112 47-120-49Z" fill="#57302d" />
      <path d="M141 189v79l120 51v-81l-120-49Z" fill="#4a2828" />
      <path d="M261 238v81l112-54v-74l-112 47Z" fill="#613832" />
      <path d="M169 202v76m13-70v76m-27-44 72 30m-72-19 48 20m140-34-31 14v23l31-15v-22Zm-7 11-17 8m17-1-12 6" opacity=".58" />
      <path d="M223 160l118 44v77l-17 8v-78l-119-45 18-6Z" fill="#9a654c" />
      <path d="M230 184c-17-12-34-22-53-16-9 3-8 12 3 16 17 6 36 4 50 0 13-9 33-16 46-9 7 4 2 12-8 14-14 3-25 0-38-5l-20 22m20-22 8 24" />
      <path d="M321 164c-26-8-37-19-48-34-9-12-15-29-33-36-14-6-29-1-32 11-3 10 5 19 14 17" strokeDasharray="3 4" />
      <circle cx="324" cy="102" r="12" fill="#3c2326" />
      <path d="M318 112h12v10h-12z" fill="#a16b50" />
      <circle cx="324" cy="163" r="43" fill="#3c2326" strokeWidth="2" />
      <circle cx="324" cy="163" r="36" />
      <path d="M324 134v5m0 48v5m-29-29h5m48 0h5m-50-21 4 4m34 34 4 4m-42 0 4-4m34-34 4-4m-21 1v20l13 8" />
      <circle cx="324" cy="163" r="3" fill="currentColor" />
      <path d="M207 334h94m-59 8h24" opacity=".55" />
    </svg>
  );
}
