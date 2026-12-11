"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { X, ArrowRight } from "lucide-react";
import { useFocusTrap } from "@/hooks/use-focus-trap";
import type { Dictionary } from "@/i18n";
import type { Kategorie } from "@/types/produkt";
import styles from "./mobile-drawer.module.css";

type Nav = { href: string; label: string; badge?: string };

type MobileDrawerProps = {
  open:            boolean;
  onClose:         () => void;
  t:               Dictionary;
  navLinks:        Nav[];
  kategorien?:     Kategorie[];
  wunschCount:     number;
  userHref?:       string;
  userEingeloggt?: boolean;
};

function CornerOrnament({ className }: { className: string }) {
  return (
    <svg className={`${styles.corner} ${className}`} viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <path d="M2 34V14C2 7.37258 7.37258 2 14 2H34" stroke="#9E8350" strokeWidth="1.1" />
      <path d="M6 28V15C6 10.0294 10.0294 6 15 6H28" stroke="#B69B66" strokeWidth="0.8" />
      <path d="M6 14C9 14 11 11 11 8C11 11 14 11 14 6" stroke="#9E8350" strokeWidth="0.9" />
      <circle cx="9.5" cy="9.5" r="1.4" fill="#9E8350" />
    </svg>
  );
}

export function MobileDrawer({
  open, onClose, t, navLinks, kategorien = [], wunschCount,
  userHref = "/kunde/anmelden", userEingeloggt = false,
}: MobileDrawerProps) {
  const pathname = usePathname();
  const closeRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useFocusTrap<HTMLDivElement>(open, { initialFocus: () => closeRef.current });

  useEffect(() => {
    if (!open) return;
    const onEsc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onEsc);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onEsc);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div ref={drawerRef} tabIndex={-1} className="fixed inset-0 z-[60] lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
      {/* Dim layer */}
      <button
        type="button"
        aria-label="Close menu"
        className={styles.backdrop}
        onClick={onClose}
      />

      {/* Vintage Framed Drawer Panel */}
      <div className={styles.panel}>
        <div className={styles.inner}>
          <CornerOrnament className={styles.cornerTopLeft} />
          <CornerOrnament className={styles.cornerTopRight} />
          <CornerOrnament className={styles.cornerBottomLeft} />
          <CornerOrnament className={styles.cornerBottomRight} />

          {/* Top: Wordmark + Close */}
          <div className={styles.topBar}>
            <Link href="/" onClick={onClose} className={styles.brandLink}>
              <span className={styles.wordmark}>GALERIE</span>
              <span className={styles.wordmarkSub}>der Zeit</span>
            </Link>
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              className={styles.closeBtn}
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Antique Account Card */}
          <Link href={userHref} onClick={onClose} className={styles.accountCard}>
            <span className={styles.avatar} aria-hidden="true">G</span>
            <div className={styles.accountText}>
              <p className={styles.accountEyebrow}>{t.nav.kunde_account}</p>
              <p className={styles.accountSub}>
                {userEingeloggt ? "Open Account" : t.nav.anmelden}
              </p>
            </div>
            <ArrowRight className={`w-4 h-4 ${styles.accountArrow}`} aria-hidden="true" />
          </Link>

          <div className={styles.divider} aria-hidden="true"><span /></div>

          {/* Nav list (scrollbar hidden) */}
          <nav className={styles.navScroll} aria-label="Site sections">
            <ul className={styles.navList}>
              {navLinks.map(({ href, label, badge }) => {
                const active = pathname.startsWith(href);
                return (
                  <li key={href} className={styles.navItem}>
                    <Link
                      href={href}
                      className={active ? `${styles.navLink} ${styles.navLinkActive}` : styles.navLink}
                      onClick={onClose}
                    >
                      <span>{label}</span>
                      {badge ? (
                        <span className={styles.badge}>{badge}</span>
                      ) : active ? (
                        <span className={styles.activeDiamond} aria-hidden="true" />
                      ) : null}
                    </Link>
                  </li>
                );
              })}

              <li className={styles.navItem}>
                <Link
                  href="/wunschliste"
                  className={pathname.startsWith("/wunschliste") ? `${styles.navLink} ${styles.navLinkActive}` : styles.navLink}
                  onClick={onClose}
                >
                  <span>{t.nav.wunschliste}</span>
                  {wunschCount > 0 && <span className={styles.badge}>{wunschCount}</span>}
                </Link>
              </li>
            </ul>

            {/* Categories */}
            {kategorien.length > 0 && (
              <>
                <div className={styles.divider} aria-hidden="true"><span /></div>
                <p className={styles.catHeading}>{t.nav.kategorien}</p>
                <ul className={styles.catList}>
                  {kategorien.slice(0, 6).map((k) => (
                    <li key={k.id} className={styles.catRow}>
                      <Link
                        href={`/kategorien/${k.slug}`}
                        onClick={onClose}
                        className={styles.catLink}
                      >
                        <span>{k.name}</span>
                        {k.anzahl !== undefined && k.anzahl > 0 && (
                          <span className={styles.catCount}>{k.anzahl}</span>
                        )}
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </nav>
        </div>
      </div>
    </div>
  );
}
