import React from "react";
import Link from "next/link";
import styles from "./product-story-passport.module.css";

export interface PassportSpec {
  label: string;
  value: string;
}

interface ProductStoryPassportProps {
  title: string;
  descriptionHtml?: string | null;
  storyContent?: React.ReactNode;
  specs: PassportSpec[];
  ctaLabel: string;
  ctaHref: string;
  ctaExternal?: boolean;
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

export function ProductStoryPassport({
  title,
  descriptionHtml,
  storyContent,
  specs,
  ctaLabel,
  ctaHref,
  ctaExternal = false,
}: ProductStoryPassportProps) {
  const formattedTitle = capitalizeFirst(title);
  const hasLeadingHeading = Boolean(descriptionHtml && /^\s*<h[1-4]\b/i.test(descriptionHtml));

  return (
    <section className={styles.section} aria-labelledby="lot-passport-title">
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
              <span>Provenance & Story</span>
              <span className={styles.eyebrowDiamond} aria-hidden="true" />
              <span className={styles.eyebrowLine} aria-hidden="true" />
            </div>

            <h2 id="lot-passport-title" className={styles.title}>{formattedTitle}</h2>

            <svg className={styles.flourish} viewBox="0 0 200 18" fill="none" aria-hidden="true">
              <path d="M12 9H72M128 9H188" stroke="#C8B182" strokeWidth="0.8" />
              <path d="M76 9C81 3 87 3 92 9C97 15 103 15 108 9C113 3 119 3 124 9" stroke="#9E8350" strokeWidth="1.15" strokeLinecap="round" />
              <circle cx="100" cy="9" r="2" fill="#9E8350" />
              <circle cx="72" cy="9" r="1.2" fill="#B69B66" />
              <circle cx="128" cy="9" r="1.2" fill="#B69B66" />
            </svg>
          </header>

          <div className={styles.body}>
            {storyContent ? (
              storyContent
            ) : descriptionHtml ? (
              <>
                {!hasLeadingHeading && (
                  <h3 className={styles.descriptionHeading}>Description</h3>
                )}
                <div
                  className={styles.prose}
                  dangerouslySetInnerHTML={{ __html: descriptionHtml }}
                />
              </>
            ) : null}
          </div>

          {specs.length > 0 && (
            <>
              <div className={styles.specsDivider} aria-hidden="true">
                <span />
              </div>

              <dl className={styles.specsGrid}>
                {specs.slice(0, 4).map((item) => (
                  <div key={item.label} className={styles.specBox}>
                    <dt>{item.label}:</dt>
                    <dd>{item.value}</dd>
                  </div>
                ))}
              </dl>
            </>
          )}

          {ctaExternal ? (
            <a href={ctaHref} target="_blank" rel="noopener noreferrer" className={styles.reserveBtn}>
              <span className={styles.reserveBtnInner}>{ctaLabel}</span>
            </a>
          ) : (
            <Link href={ctaHref} className={styles.reserveBtn}>
              <span className={styles.reserveBtnInner}>{ctaLabel}</span>
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
