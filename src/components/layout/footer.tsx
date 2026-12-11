import Link from "next/link";
import { InstagramIcon, TelegramIcon, WhatsAppIcon } from "@/components/icons/social-icons";
import type { Dictionary } from "@/i18n";
import {
  type KontaktKanaele,
  whatsappUrl,
  telegramUrl,
  instagramUrl,
} from "@/lib/db/kontakt-kanaele";
import styles from "./footer.module.css";

function formatPhoneDisplay(raw: string): { display: string; telHref: string } {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return { display: raw.trim(), telHref: `tel:${raw.trim()}` };
  // Format Austrian (+43 XXX XXX XX XX) or generic international number cleanly
  if (digits.startsWith("43") && digits.length === 12) {
    return {
      display: `+${digits.slice(0, 2)} ${digits.slice(2, 5)} ${digits.slice(5, 8)} ${digits.slice(8, 10)} ${digits.slice(10, 12)}`,
      telHref: `tel:+${digits}`,
    };
  }
  if (digits.startsWith("7") && digits.length === 11) {
    return {
      display: `+${digits.slice(0, 1)} ${digits.slice(1, 4)} ${digits.slice(4, 7)} ${digits.slice(7, 9)} ${digits.slice(9, 11)}`,
      telHref: `tel:+${digits}`,
    };
  }
  return {
    display: raw.trim().startsWith("+") ? raw.trim() : `+${digits}`,
    telHref: `tel:+${digits}`,
  };
}

export function Footer({
  t,
  kontakt,
  kontaktEmail,
  jahr,
}: {
  t:            Dictionary;
  kontakt:      KontaktKanaele;
  kontaktEmail: string;
  jahr:         number;
}) {
  const wa = whatsappUrl(kontakt.whatsapp_nummer);
  const tg = telegramUrl(kontakt.telegram_channel);
  const ig = instagramUrl(kontakt.instagram_handle);
  const email = kontaktEmail.trim() || "bonjour@galeriederzeit.com";
  const phone = kontakt.whatsapp_nummer ? formatPhoneDisplay(kontakt.whatsapp_nummer) : null;

  return (
    <footer className={styles.footer}>
      {/* Top Double Gold Border with Center Diamond */}
      <div className={styles.topRule} aria-hidden="true">
        <span className={styles.ruleDiamond} />
      </div>

      <div className={styles.container}>
        {/* Brand Identity Block */}
        <div className={styles.brand}>
          <Link href="/" className={styles.brandLink}>
            <svg className={styles.emblem} viewBox="0 0 36 52" fill="none" aria-hidden="true">
              <rect x="2" y="2" width="32" height="48" rx="2" stroke="#B69B66" strokeWidth="1.2" />
              <rect x="5" y="5" width="26" height="42" rx="1" stroke="#C8B182" strokeWidth="0.7" />
              <path d="M10 11H26M10 41H26" stroke="#9E6240" strokeWidth="1.2" strokeLinecap="round" />
              <path d="M11 11C11 19 18 22 18 26C18 30 11 33 11 41M25 11C25 19 18 22 18 26C18 30 25 33 25 41" stroke="#9E6240" strokeWidth="1.1" />
              <path d="M13 39C15 36.5 21 36.5 23 39H13Z" fill="#9E6240" />
            </svg>

            <div className={styles.wordmark}>
              <span className={styles.wordmarkMain}>GALERIE</span>
              <span className={styles.wordmarkSub}>DER ZEIT</span>
            </div>
          </Link>

          <p className={styles.tagline}>Vienna · Worldwide Shipping</p>
          <p className={styles.desc}>{t.footer.tagline}</p>
        </div>

        {/* Ornate Divider */}
        <div className={styles.flourish} aria-hidden="true">
          <svg viewBox="0 0 220 16" fill="none">
            <path d="M8 8H82M138 8H212" stroke="#DFD1B5" strokeWidth="0.9" />
            <path d="M86 8C90 3 95 3 99 8C103 13 107 13 110 8" stroke="#C8B182" strokeWidth="1" strokeLinecap="round" />
            <path d="M134 8C130 3 125 3 121 8C117 13 113 13 110 8" stroke="#C8B182" strokeWidth="1" strokeLinecap="round" />
            <rect x="107.5" y="5.5" width="5" height="5" transform="rotate(45 110 8)" fill="#B69B66" />
          </svg>
        </div>

        {/* 2-Column Upright Navigation (no duplicate legal links) */}
        <nav className={styles.nav} aria-label="Footer navigation">
          <div className={styles.col}>
            <h3>{t.footer.shop}</h3>
            <ul>
              {[
                { href: "/dostupnye",         label: "Available Now" },
                { href: "/katalog",           label: t.footer.alle_produkte },
                { href: "/katalog?sort=neue", label: t.footer.neue_eingaenge },
                { href: "/wunschliste",       label: t.footer.meine_wunschliste },
                { href: "/quiz",              label: t.nav.quiz },
              ].map(({ href, label }) => (
                <li key={href}>
                  <Link href={href}>{label}</Link>
                </li>
              ))}
            </ul>
          </div>

          <div className={styles.col}>
            <h3>{t.footer.info}</h3>
            <ul>
              {[
                { href: "/dostavka",                label: "Shipping & Payment" },
                { href: "/kontakt?intent=sourcing", label: "Bespoke Sourcing" },
                { href: "/about",                   label: t.footer.ueber_uns },
                { href: "/journal",                 label: t.nav.journal },
                { href: "/impressum",               label: t.footer.impressum },
                { href: "/datenschutz",             label: t.footer.datenschutz },
              ].map(({ href, label }) => (
                <li key={href}>
                  <Link href={href}>{label}</Link>
                </li>
              ))}
            </ul>
          </div>
        </nav>

        {/* Diamond Divider */}
        <div className={styles.diamondRule} aria-hidden="true">
          <span />
        </div>

        {/* Calling-Card Contact Block */}
        <div className={styles.contact}>
          <span className={styles.contactEyebrow}>{t.footer.schreiben_sie}</span>
          <a href={`mailto:${email}`} className={styles.contactEmail}>
            {email}
          </a>
          {phone && (
            <a href={phone.telHref} className={styles.contactPhone}>
              {phone.display}
            </a>
          )}

          {(ig || tg || wa) && (
            <div className={styles.socials}>
              {ig && (
                <a href={ig} target="_blank" rel="noopener noreferrer" aria-label="Instagram" className={styles.socialCircle}>
                  <InstagramIcon className="w-[17px] h-[17px]" />
                </a>
              )}
              {tg && (
                <a href={tg} target="_blank" rel="noopener noreferrer" aria-label="Telegram" className={styles.socialCircle}>
                  <TelegramIcon className="w-[17px] h-[17px]" />
                </a>
              )}
              {wa && (
                <a href={wa} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp" className={styles.socialCircle}>
                  <WhatsAppIcon className="w-[17px] h-[17px]" />
                </a>
              )}
            </div>
          )}

          <div className={styles.bottomMeta}>
            <span>© {jahr} Galerie der Zeit</span>
            <button type="button" data-cookie-settings className={styles.cookieBtn}>
              {t.footer.cookies}
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
