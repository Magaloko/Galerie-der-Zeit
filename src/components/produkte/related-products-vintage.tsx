"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { useWunschliste } from "@/hooks/use-wunschliste";
import { formatPreis } from "@/lib/utils/preis";
import type { ProduktListItem } from "@/types/produkt";
import styles from "./related-products-vintage.module.css";

interface RelatedProductsVintageProps {
  produkte: ProduktListItem[];
  titel: string;
}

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

function capitalizeFirst(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

export function VintageProductCards({
  produkte,
  prioCount = 0,
}: {
  produkte: ProduktListItem[];
  prioCount?: number;
}) {
  const { istGemerkt, toggle } = useWunschliste();

  return (
    <div className={styles.grid}>
      {produkte.map((p, index) => {
        const title = capitalizeFirst(p.name);
        const originTag =
          p.versandstandort === "austria"
            ? "Vienna"
            : p.versandstandort === "almaty"
              ? "In Stock"
              : null;
        const ribbon = [p.kategorie_name?.trim(), originTag].filter(Boolean).join(" • ");
        const locationLine =
          p.versandstandort === "austria"
            ? "Ships from Vienna"
            : p.versandstandort === "almaty"
              ? "In Stock · Ready to Ship"
              : null;
        const liked = istGemerkt(p.id);
        const waehrung = (p.waehrung as "KZT" | "EUR" | "USD" | "RUB" | undefined) ?? "USD";

        return (
          <article key={p.id} className={styles.card}>
            <CornerOrnament className={styles.cornerTopLeft} />
            <CornerOrnament className={styles.cornerTopRight} />
            <CornerOrnament className={styles.cornerBottomLeft} />
            <CornerOrnament className={styles.cornerBottomRight} />

            <div className={styles.inner}>
              {ribbon && <div className={styles.badge}>{ribbon}</div>}

              <div className={styles.photo}>
                <Link href={`/katalog/${p.slug}`} className={styles.photoLink}>
                  {p.hauptbild_url && (
                    <Image
                      src={p.hauptbild_url}
                      alt={title}
                      fill
                      sizes="(max-width: 767px) calc((100vw - 68px) / 2), (max-width: 1023px) calc((100vw - 120px) / 3), 240px"
                      priority={index < prioCount}
                      loading={index < prioCount ? undefined : "lazy"}
                    />
                  )}
                </Link>
                <button
                  type="button"
                  className={liked ? `${styles.favBtn} ${styles.favBtnActive}` : styles.favBtn}
                  aria-label={liked ? "Remove from wishlist" : "Add to wishlist"}
                  aria-pressed={liked}
                  onClick={() => void toggle(p.id)}
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                    <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                  </svg>
                </button>
              </div>

              <div className={styles.body}>
                <h3 className={styles.cardTitle}>
                  <Link href={`/katalog/${p.slug}`}>{title}</Link>
                </h3>

                <svg className={styles.divider} viewBox="0 0 120 14" fill="none" aria-hidden="true">
                  <path d="M10 7H46M74 7H110" stroke="#C8B182" strokeWidth="0.8" />
                  <path d="M48 7C51 3 55 3 58 7C61 11 65 11 68 7C70 4 72 5 73 7" stroke="#9E8350" strokeWidth="1.1" strokeLinecap="round" />
                  <circle cx="60" cy="7" r="1.5" fill="#9E8350" />
                </svg>

                <div className={styles.footer}>
                  {locationLine && (
                    <div className={styles.location}>
                      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                        <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                        <circle cx="12" cy="10" r="3" />
                      </svg>
                      <span>{locationLine}</span>
                    </div>
                  )}
                  {p.verkauft ? (
                    <p className={styles.soldLabel}>Sold</p>
                  ) : (
                    <p className={styles.price}>
                      {p.b2c_mode === "teaser" ? "Price on request" : formatPreis(p.preis, waehrung)}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}

export function RelatedProductsVintage({ produkte, titel }: RelatedProductsVintageProps) {
  if (produkte.length === 0) return null;

  return (
    <section className={styles.section} aria-labelledby="related-vintage-heading">
      <div className={styles.container}>
        <header className={styles.header}>
          <div className={styles.eyebrow}>
            <svg className={styles.eyebrowScroll} viewBox="0 0 32 10" fill="none" aria-hidden="true">
              <path d="M2 5C7 5 9 2 14 2C18 2 18 8 22 8C26 8 28 4 30 4" stroke="#B69B66" strokeWidth="1" strokeLinecap="round" />
            </svg>
            <span>From the Gallery Collection</span>
            <svg className={`${styles.eyebrowScroll} ${styles.eyebrowScrollFlipped}`} viewBox="0 0 32 10" fill="none" aria-hidden="true">
              <path d="M2 5C7 5 9 2 14 2C18 2 18 8 22 8C26 8 28 4 30 4" stroke="#B69B66" strokeWidth="1" strokeLinecap="round" />
            </svg>
          </div>
          <h2 id="related-vintage-heading" className={styles.title}>{titel}</h2>
        </header>

        <VintageProductCards produkte={produkte} />
      </div>
    </section>
  );
}
