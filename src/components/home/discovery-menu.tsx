"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import styles from "./discovery-home.module.css";

interface DiscoveryMenuProps {
  menuLabel: string;
  accountHref: string;
  labels: {
    dostupnye: string;
    katalog: string;
    instagram: string;
    about: string;
    kontakt: string;
    journal: string;
    wunschliste: string;
    konto: string;
  };
}

function MenuCorner({ className }: { className: string }) {
  return (
    <svg className={`${styles.menuCorner} ${className}`} viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <path d="M2 34V14C2 7.37258 7.37258 2 14 2H34" stroke="#9E8350" strokeWidth="1.1" />
      <path d="M6 28V15C6 10.0294 10.0294 6 15 6H28" stroke="#B69B66" strokeWidth="0.8" />
      <path d="M6 14C9 14 11 11 11 8C11 11 14 11 14 6" stroke="#9E8350" strokeWidth="0.9" />
      <circle cx="9.5" cy="9.5" r="1.4" fill="#9E8350" />
    </svg>
  );
}

export function DiscoveryMenu({ menuLabel, accountHref, labels }: DiscoveryMenuProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const primaryLinks = [
    { href: "/dostupnye", label: labels.dostupnye },
    { href: "/katalog", label: labels.katalog },
    { href: "/instagram", label: labels.instagram },
    { href: "/journal", label: labels.journal },
    { href: "/about", label: labels.about },
    { href: "/kontakt", label: labels.kontakt },
  ];

  return (
    <div ref={wrapRef} className={styles.menu}>
      <button
        type="button"
        className={styles.menuToggle}
        aria-label={menuLabel}
        aria-expanded={open}
        aria-controls="vintage-discovery-menu"
        onClick={() => setOpen((prev) => !prev)}
      >
        <svg className={styles.iconBurger} width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
          <line x1="3" y1="7" x2="21" y2="7" />
          <line x1="3" y1="12" x2="21" y2="12" />
          <line x1="3" y1="17" x2="21" y2="17" />
        </svg>
        <svg className={styles.iconClose} width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
          <line x1="5" y1="5" x2="19" y2="19" />
          <line x1="19" y1="5" x2="5" y2="19" />
        </svg>
        <span className={styles.visuallyHidden}>{menuLabel}</span>
      </button>

      <nav
        id="vintage-discovery-menu"
        aria-label={menuLabel}
        aria-hidden={!open}
        className={open ? `${styles.vintageDropdown} ${styles.vintageDropdownOpen}` : styles.vintageDropdown}
      >
        <div className={styles.menuInner}>
          <MenuCorner className={styles.menuCornerTopLeft} />
          <MenuCorner className={styles.menuCornerTopRight} />
          <MenuCorner className={styles.menuCornerBottomLeft} />
          <MenuCorner className={styles.menuCornerBottomRight} />

          <ul className={styles.menuList}>
            {primaryLinks.map((item, idx) => (
              <React.Fragment key={item.href}>
                <li>
                  <Link href={item.href} tabIndex={open ? 0 : -1} onClick={() => setOpen(false)}>
                    {item.label}
                  </Link>
                </li>
                {idx < primaryLinks.length - 1 && (
                  <li className={styles.diamondDivider} aria-hidden="true"><span /></li>
                )}
              </React.Fragment>
            ))}
          </ul>

          <div className={styles.ornateDivider} aria-hidden="true">
            <svg viewBox="0 0 180 16" fill="none">
              <path d="M8 8H66M114 8H172" stroke="#C8B182" strokeWidth="0.8" />
              <path d="M70 8C74 3 79 3 83 8C87 13 93 13 97 8C101 3 106 3 110 8" stroke="#9E8350" strokeWidth="1.1" strokeLinecap="round" />
              <circle cx="90" cy="8" r="1.8" fill="#9E8350" />
              <circle cx="66" cy="8" r="1.2" fill="#B69B66" />
              <circle cx="114" cy="8" r="1.2" fill="#B69B66" />
            </svg>
          </div>

          <ul className={styles.menuList}>
            <li>
              <Link href="/wunschliste" tabIndex={open ? 0 : -1} onClick={() => setOpen(false)}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#9E8350" strokeWidth="1.6" aria-hidden="true">
                  <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                </svg>
                <span>{labels.wunschliste}</span>
              </Link>
            </li>
            <li className={styles.diamondDivider} aria-hidden="true"><span /></li>
            <li>
              <Link href={accountHref} tabIndex={open ? 0 : -1} onClick={() => setOpen(false)}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#9E8350" strokeWidth="1.6" aria-hidden="true">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
                <span>{labels.konto}</span>
              </Link>
            </li>
          </ul>
        </div>
      </nav>
    </div>
  );
}
