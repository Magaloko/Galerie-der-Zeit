import type { Metadata } from "next";
import Link from "next/link";
import styles from "./about.module.css";

export const metadata: Metadata = {
  title:       "About — Galerie der Zeit",
  description: "Yana, founder of Galerie der Zeit. Curated European vintage jewelry, watches, and antiques shipped worldwide from Vienna. Trust, integrity, and reputation.",
  alternates:  { canonical: "/about" },
};

function CornerOrnament({ className }: { className: string }) {
  return (
    <svg className={`${styles.corner} ${className}`} viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <path d="M2 34V14C2 7.37258 7.37258 2 14 2H34" stroke="#9E8350" strokeWidth="1.2" />
      <path d="M6 28V15C6 10.0294 10.0294 6 15 6H28" stroke="#B69B66" strokeWidth="0.9" />
      <path d="M6 14C9 14 11 11 11 8C11 11 14 11 14 6" stroke="#9E8350" strokeWidth="1" />
      <circle cx="9.5" cy="9.5" r="1.5" fill="#9E8350" />
    </svg>
  );
}

function FlourishDivider() {
  return (
    <svg className={styles.flourish} viewBox="0 0 200 18" fill="none" aria-hidden="true">
      <path d="M12 9H72M128 9H188" stroke="#C8B182" strokeWidth="0.8" />
      <path d="M76 9C81 3 87 3 92 9C97 15 103 15 108 9C113 3 119 3 124 9" stroke="#9E8350" strokeWidth="1.15" strokeLinecap="round" />
      <circle cx="100" cy="9" r="2" fill="#9E8350" />
      <circle cx="72" cy="9" r="1.2" fill="#B69B66" />
      <circle cx="128" cy="9" r="1.2" fill="#B69B66" />
    </svg>
  );
}

export default function AboutPage() {
  return (
    <div className={styles.page}>
      <div className={styles.container}>

        {/* 1. Welcome Cover */}
        <section className={styles.frame} aria-labelledby="about-heading">
          <div className={styles.inner}>
            <CornerOrnament className={styles.cornerTopLeft} />
            <CornerOrnament className={styles.cornerTopRight} />
            <CornerOrnament className={styles.cornerBottomLeft} />
            <CornerOrnament className={styles.cornerBottomRight} />

            <header className={styles.heroHeader}>
              <div className={styles.eyebrow}>
                <span className={styles.eyebrowLine} aria-hidden="true" />
                <span className={styles.eyebrowDiamond} aria-hidden="true" />
                <span>About Us</span>
                <span className={styles.eyebrowDiamond} aria-hidden="true" />
                <span className={styles.eyebrowLine} aria-hidden="true" />
              </div>
              <h1 id="about-heading" className={styles.heroTitle}>
                Welcome<br />to Galerie der Zeit
              </h1>
              <p className={styles.heroSub}>Objects in which history lives</p>
              <p className={styles.heroMeta}>Europe · Vienna · Worldwide Shipping</p>
              <FlourishDivider />
            </header>

            <div className={styles.heroImageFrame}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/about/hero-collection.webp"
                alt="Collection of antique silver, crystal, and vintage boxes at Galerie der Zeit"
                loading="eager"
              />
            </div>
          </div>
        </section>

        {/* 2. Who We Are — Founder & Philosophy */}
        <section className={styles.frame} aria-labelledby="who-heading">
          <div className={styles.inner}>
            <CornerOrnament className={styles.cornerTopLeft} />
            <CornerOrnament className={styles.cornerTopRight} />
            <CornerOrnament className={styles.cornerBottomLeft} />
            <CornerOrnament className={styles.cornerBottomRight} />

            <header className={styles.sectionHeader}>
              <div className={styles.eyebrow}>
                <span className={styles.eyebrowLine} aria-hidden="true" />
                <span className={styles.eyebrowDiamond} aria-hidden="true" />
                <span>Gallery Founder</span>
                <span className={styles.eyebrowDiamond} aria-hidden="true" />
                <span className={styles.eyebrowLine} aria-hidden="true" />
              </div>
              <h2 id="who-heading" className={styles.sectionTitle}>Who Stands Behind Galerie der Zeit</h2>
            </header>

            <div className={styles.proseCenter}>
              <p>
                Behind <em>Galerie der Zeit</em> is me — <span className={styles.accentName}>Yana</span>.
                By profession I am a practicing physician, while the world of vintage and antiques
                has remained my deepest passion for many years.
              </p>
              <p>
                In medicine, trust, responsibility, and reputation matter above all else.
                Those exact same principles form the foundation of <em>Galerie der Zeit</em>.
              </p>
            </div>

            <div className={styles.valuesRow}>
              <span className={styles.valuePill}>Trust</span>
              <span className={styles.valuePill}>Integrity</span>
              <span className={styles.valuePill}>Reputation</span>
            </div>

            <blockquote className={`${styles.quoteBanner} ${styles.quoteTerra}`}>
              For us, this is more than a shop — it is a way to share beauty, history, and
              one-of-a-kind finds with people who truly appreciate them.
            </blockquote>
          </div>
        </section>

        {/* 3. Yana in Europe — Personal Curation & Sourcing */}
        <section className={styles.frame} aria-labelledby="yana-heading">
          <div className={styles.inner}>
            <CornerOrnament className={styles.cornerTopLeft} />
            <CornerOrnament className={styles.cornerTopRight} />
            <CornerOrnament className={styles.cornerBottomLeft} />
            <CornerOrnament className={styles.cornerBottomRight} />

            <header className={styles.sectionHeader}>
              <div className={styles.eyebrow}>
                <span className={styles.eyebrowLine} aria-hidden="true" />
                <span className={styles.eyebrowDiamond} aria-hidden="true" />
                <span>Europe · Bespoke Sourcing</span>
                <span className={styles.eyebrowDiamond} aria-hidden="true" />
                <span className={styles.eyebrowLine} aria-hidden="true" />
              </div>
              <h2 id="yana-heading" className={styles.sectionTitle}>Yana in Europe</h2>
            </header>

            <div className={styles.founderLayout}>
              <div className={styles.founderText}>
                <p>
                  Based in Europe, <span className={styles.accentName}>Yana</span> personally searches
                  for remarkable pieces for our clients. We work with trusted collectors,
                  antique dealers, and specialized estates to uncover genuinely rare objects with provenance.
                </p>

                <div className={styles.orderCard}>
                  <h3 className={styles.orderTitle}>On request, we can source:</h3>
                  <ul className={styles.orderGrid}>
                    <li>fine & vintage jewelry</li>
                    <li>timepieces & watches</li>
                    <li>decorative & interior objects</li>
                    <li>collectible porcelain & tableware</li>
                    <li>silver & serving pieces</li>
                    <li>rare European vintage finds</li>
                  </ul>
                </div>

                <div className={styles.trustCard}>
                  Selected pieces are ready for immediate dispatch, while rare European finds
                  are carefully shipped worldwide from Vienna. Before every purchase, we are happy
                  to offer a personal consultation and send additional daylight photos and videos.
                </div>

                <blockquote className={`${styles.quoteBanner} ${styles.quoteNavy}`}>
                  If you are searching for something special, we will help you find the piece
                  that becomes part of your own story.
                </blockquote>
              </div>

              <div className={styles.founderPortraitWrap}>
                <div className={styles.portraitRing}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/images/about/yana-europe.webp" alt="Yana, founder of Galerie der Zeit in Europe" loading="lazy" />
                </div>
                <div className={styles.portraitCaption}>
                  <span className={styles.pcName}>Yana</span>
                  <span className={styles.pcDot} aria-hidden="true">✦</span>
                  <span className={styles.pcCity}>Europe</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4. Final CTA */}
        <section className={styles.frame}>
          <div className={`${styles.inner} ${styles.ctaBox}`}>
            <CornerOrnament className={styles.cornerTopLeft} />
            <CornerOrnament className={styles.cornerTopRight} />
            <CornerOrnament className={styles.cornerBottomLeft} />
            <CornerOrnament className={styles.cornerBottomRight} />

            <h2 className={styles.ctaTitle}>Explore the Collection</h2>
            <p className={styles.ctaSub}>
              Galerie der Zeit is built on trust, reputation, and a love for objects with history.
              Browse the catalog or write to us for bespoke sourcing in Europe.
            </p>
            <div className={styles.ctaButtons}>
              <Link href="/katalog" className={styles.btnPrimary}>
                <span className={styles.btnPrimaryInner}>Explore Catalog</span>
              </Link>
              <Link href="/kontakt?intent=sourcing" className={styles.btnSecondary}>
                Bespoke Sourcing in Europe
              </Link>
            </div>
          </div>
        </section>

      </div>
    </div>
  );
}
