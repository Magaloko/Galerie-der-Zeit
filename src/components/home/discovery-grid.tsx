"use client";

import React, { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { formatPreis } from "@/lib/utils/preis";
import type { ProduktListItem } from "@/types/produkt";
import styles from "./discovery-home.module.css";

interface Labels {
  selection: string;
  filterAll: string;
  filterAlmaty: string;
  filterVienna: string;
  badgeAlmaty: string;
  badgeVienna: string;
  locAlmaty: string;
  locVienna: string;
  filterEmpty: string;
}

type FilterKey = "all" | "almaty" | "austria" | `cat:${string}`;

function formatCardTitle(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

function shortCategoryLabel(name: string): string {
  if (name === "Ювелирные изделия") return "Jewelry";
  if (name === "Посеребренные сервировочные аксессуары") return "Silver & Tableware";
  return name;
}

function CornerOrnament({ className }: { className: string }) {
  return (
    <svg className={`${styles.cornerOrnament} ${className}`} viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <path d="M2 34V14C2 7.37258 7.37258 2 14 2H34" stroke="#9E8350" strokeWidth="1.2" />
      <path d="M6 28V15C6 10.0294 10.0294 6 15 6H28" stroke="#B69B66" strokeWidth="0.9" />
      <path d="M6 14C9 14 11 11 11 8C11 11 14 11 14 6" stroke="#9E8350" strokeWidth="1" />
      <circle cx="9.5" cy="9.5" r="1.5" fill="#9E8350" />
    </svg>
  );
}

export function DiscoveryGrid({
  products,
  labels,
  initialLimit = 6,
}: {
  products: ProduktListItem[];
  labels: Labels;
  initialLimit?: number;
}) {
  const [active, setActive] = useState<FilterKey>("all");

  const tabs = useMemo(() => {
    const list: { key: FilterKey; label: string }[] = [
      { key: "all", label: labels.filterAll },
    ];
    if (products.some((p) => p.versandstandort === "almaty")) {
      list.push({ key: "almaty", label: labels.filterAlmaty });
    }
    if (products.some((p) => p.versandstandort === "austria")) {
      list.push({ key: "austria", label: labels.filterVienna });
    }
    const seenCats = new Set<string>();
    for (const p of products) {
      const cat = p.kategorie_name?.trim();
      if (cat && !seenCats.has(cat)) {
        seenCats.add(cat);
        list.push({ key: `cat:${cat}`, label: shortCategoryLabel(cat) });
      }
    }
    return list;
  }, [products, labels]);

  const visible = useMemo(() => {
    const filtered = products.filter((p) => {
      if (active === "all") return true;
      if (active === "almaty") return p.versandstandort === "almaty";
      if (active === "austria") return p.versandstandort === "austria";
      if (active.startsWith("cat:")) return p.kategorie_name?.trim() === active.slice(4);
      return true;
    });
    return filtered.slice(0, initialLimit);
  }, [products, active, initialLimit]);

  return (
    <section aria-labelledby="discovery-selection">
      <h2 className={styles.selectionTitle} id="discovery-selection">{labels.selection}</h2>

      {tabs.length > 1 && (
        <div className={styles.filters} role="tablist" aria-label={labels.selection}>
          {tabs.map((tab) => {
            const isSelected = active === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isSelected}
                className={isSelected ? `${styles.filterTab} ${styles.filterTabActive}` : styles.filterTab}
                onClick={() => setActive(tab.key)}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      )}

      {visible.length === 0 ? (
        <p className={styles.notice} role="status">{labels.filterEmpty}</p>
      ) : (
        <ul className={styles.grid}>
          {visible.map((p, index) => {
            const title = formatCardTitle(p.name);
            const originBadge =
              p.versandstandort === "almaty"
                ? labels.badgeAlmaty
                : p.versandstandort === "austria"
                  ? labels.badgeVienna
                  : null;
            const ribbonParts = [p.kategorie_name?.trim(), originBadge].filter(Boolean);
            const ribbonText = ribbonParts.join(" • ");
            const locationLine =
              p.versandstandort === "almaty"
                ? labels.locAlmaty
                : p.versandstandort === "austria"
                  ? labels.locVienna
                  : null;

            return (
              <li key={p.id}>
                <Link href={`/katalog/${p.slug}`} className={styles.vintageCard}>
                  <CornerOrnament className={styles.cornerTopLeft} />
                  <CornerOrnament className={styles.cornerTopRight} />
                  <CornerOrnament className={styles.cornerBottomLeft} />
                  <CornerOrnament className={styles.cornerBottomRight} />

                  <div className={styles.vintageCardInner}>
                    {ribbonText && (
                      <span className={styles.vintageBadge}>{ribbonText}</span>
                    )}

                    <span className={styles.vintagePhotoFrame}>
                      <Image
                        src={p.hauptbild_url!}
                        alt={title}
                        fill
                        sizes="(max-width: 767px) calc((100vw - 68px) / 2), (max-width: 1023px) calc((100vw - 120px) / 3), 240px"
                        loading={index < 2 ? "eager" : "lazy"}
                      />
                    </span>

                    <div className={styles.vintageCardBody}>
                      <h3 className={styles.vintageProductTitle}>{title}</h3>

                      <svg className={styles.vintageDivider} viewBox="0 0 120 14" fill="none" aria-hidden="true">
                        <path d="M10 7H46M74 7H110" stroke="#C8B182" strokeWidth="0.8" />
                        <path d="M48 7C51 3 55 3 58 7C61 11 65 11 68 7C70 4 72 5 73 7" stroke="#9E8350" strokeWidth="1.1" strokeLinecap="round" />
                        <circle cx="60" cy="7" r="1.5" fill="#9E8350" />
                      </svg>

                      <div className={styles.vintageCardFooter}>
                        {locationLine && (
                          <span className={styles.vintageLocation}>
                            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                              <circle cx="12" cy="10" r="3" />
                            </svg>
                            <span>{locationLine}</span>
                          </span>
                        )}
                        <p className={styles.vintagePrice}>
                          {formatPreis(
                            p.preis,
                            (p.waehrung as "KZT" | "EUR" | "USD" | "RUB" | undefined) ?? "USD",
                          )}
                        </p>
                      </div>
                    </div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
