import React from "react";
import Link from "next/link";
import styles from "./product-specs-passport.module.css";

export interface SpecItem {
  label: string;
  value: string;
}

interface ProductSpecsPassportProps {
  specs: SpecItem[];
  zustand?: string | null;
  tags?: string[] | null;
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

function formatTagLabel(raw: string): string {
  const clean = raw.trim().replace(/^#+/, "");
  if (!clean) return "";
  return clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase();
}

function conditionMeta(zustand?: string | null): { label: string; score: number; note: string } {
  switch ((zustand ?? "").toLowerCase()) {
    case "neu":
    case "mint":
    case "wie_neu":
      return { label: "Mint", score: 4, note: "No visible signs of age" };
    case "sehr_gut":
      return { label: "Excellent Vintage", score: 4, note: "Minimal signs of age" };
    case "gebraucht":
    case "akzeptabel":
      return { label: "Vintage", score: 2, note: "Noticeable patina and signs of age" };
    case "gut":
    default:
      return { label: "Good", score: 3, note: "Light signs of age" };
  }
}

export function ProductSpecsPassport({ specs, zustand, tags }: ProductSpecsPassportProps) {
  const materialRow = specs.find((s) => s.label === "Material" || s.label === "Материал");
  const dedupedSpecs = specs.filter((row) => {
    if ((row.label === "Metal" || row.label === "Металл") && materialRow) {
      return !materialRow.value.toLowerCase().includes(row.value.trim().toLowerCase());
    }
    return true;
  });

  const cond = conditionMeta(zustand);
  const cleanTags = (tags ?? [])
    .map((t) => ({ raw: t.trim().replace(/^#+/, ""), label: formatTagLabel(t) }))
    .filter((t) => Boolean(t.label));

  return (
    <section className={styles.section} aria-labelledby="specs-passport-title">
      <div className={styles.frame}>
        <div className={styles.inner}>
          <CornerOrnament className={styles.cornerTopLeft} />
          <CornerOrnament className={styles.cornerTopRight} />
          <CornerOrnament className={styles.cornerBottomLeft} />
          <CornerOrnament className={styles.cornerBottomRight} />

          <header className={styles.header}>
            <div className={styles.eyebrow}>
              <span className={styles.eyebrowLine} aria-hidden="true" />
              <span className={styles.eyebrowDiamond} aria-hidden="true" />
              <span>Piece Passport</span>
              <span className={styles.eyebrowDiamond} aria-hidden="true" />
              <span className={styles.eyebrowLine} aria-hidden="true" />
            </div>

            <h2 id="specs-passport-title" className={styles.title}>Specifications</h2>

            <svg className={styles.flourish} viewBox="0 0 200 18" fill="none" aria-hidden="true">
              <path d="M12 9H72M128 9H188" stroke="#C8B182" strokeWidth="0.8" />
              <path d="M76 9C81 3 87 3 92 9C97 15 103 15 108 9C113 3 119 3 124 9" stroke="#9E8350" strokeWidth="1.15" strokeLinecap="round" />
              <circle cx="100" cy="9" r="2" fill="#9E8350" />
              <circle cx="72" cy="9" r="1.2" fill="#B69B66" />
              <circle cx="128" cy="9" r="1.2" fill="#B69B66" />
            </svg>
          </header>

          {dedupedSpecs.length > 0 && (
            <>
              <dl className={styles.specList}>
                {dedupedSpecs.map(({ label, value }) => (
                  <div key={label} className={styles.specRow}>
                    <dt>{label}</dt>
                    <dd className={label === "SKU" || label === "Артикул" ? styles.sku : undefined}>{value}</dd>
                  </div>
                ))}
              </dl>
              <div className={styles.divider} aria-hidden="true">
                <span />
              </div>
            </>
          )}

          <div>
            <h3 className={styles.subheading}>Condition</h3>
            <div className={styles.conditionStatus}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                <circle cx="12" cy="8" r="6" />
                <path d="M15.477 12.89L17 22l-5-3-5 3 1.523-9.11" />
              </svg>
              <span>{cond.label}</span>
            </div>

            <div className={styles.diamondScale} role="img" aria-label={`Condition rating: ${cond.score} of 4`}>
              {[1, 2, 3, 4].map((idx) => (
                <span
                  key={idx}
                  className={idx <= cond.score ? `${styles.scaleDiamond} ${styles.scaleDiamondFilled}` : styles.scaleDiamond}
                />
              ))}
            </div>

            <p className={styles.conditionNote}>{cond.note}</p>
          </div>

          {cleanTags.length > 0 && (
            <>
              <hr className={styles.thinRule} />
              <div>
                <h3 className={styles.subheading}>Tags</h3>
                <div className={styles.tagPills}>
                  {cleanTags.map((tag) => (
                    <Link
                      key={tag.raw}
                      href={`/katalog?suche=${encodeURIComponent(tag.raw)}`}
                      className={styles.tagPill}
                    >
                      {tag.label}
                    </Link>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
