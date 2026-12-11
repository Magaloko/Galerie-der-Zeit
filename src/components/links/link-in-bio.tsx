import React from "react";
import { BookOpen, Bot, FileText, Globe2, Info, Mail, MapPin, Music2, Phone } from "lucide-react";
import { TelegramIcon, WhatsAppIcon } from "@/components/icons/social-icons";
import { activeBioLinks, linksConfig, type BioLink } from "@/config/links";
import styles from "./links.module.css";

function CornerOrnament({ className }: { className: string }) {
  return (
    <svg className={`${styles.corner} ${className}`} viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <path d="M2 34V14C2 7.37258 7.37258 2 14 2H34" stroke="#B69B66" strokeWidth="1.2" />
      <path d="M6 28V15C6 10.0294 10.0294 6 15 6H28" stroke="#9E8350" strokeWidth="0.85" />
      <path d="M6 14C9 14 11 11 11 8C11 11 14 11 14 6" stroke="#B69B66" strokeWidth="1" />
      <circle cx="9.5" cy="9.5" r="1.4" fill="#B69B66" />
    </svg>
  );
}

function tileMeta(link: BioLink): { label: string; shortDesc: string; Icon: React.ElementType } {
  if (link.id === "telegram-journal") {
    return { label: "Gallery Journal", shortDesc: "Guides & flea markets", Icon: BookOpen };
  }
  if (link.id === "pdf-silver-guide") {
    return { label: "PDF Guide: Silver", shortDesc: "Hallmark cheat sheet", Icon: FileText };
  }
  if (link.id === "telegram-channel") {
    return { label: "Telegram Channel", shortDesc: "New finds & arrivals", Icon: TelegramIcon };
  }
  if (link.type === "tiktok") return { label: link.label, shortDesc: link.description ?? "", Icon: Music2 };
  if (link.type === "phone") return { label: link.label, shortDesc: link.description ?? "", Icon: Phone };
  if (link.type === "location") return { label: link.label, shortDesc: link.description ?? "", Icon: MapPin };
  return { label: link.label, shortDesc: link.description ?? "", Icon: Globe2 };
}

export function LinkInBio({
  config = linksConfig,
  footerSlot,
}: {
  config?: readonly BioLink[];
  footerSlot?: React.ReactNode;
}) {
  const links = activeBioLinks(config);

  const websiteLink = links.find((l) => l.id === "website");
  const tgBotLink = links.find((l) => l.id === "telegram-bot");
  const primaryIds = new Set([websiteLink?.id, tgBotLink?.id].filter(Boolean));

  const primaryLinks = [
    websiteLink && { ...websiteLink, isGold: true, Icon: Globe2 },
    tgBotLink && { ...tgBotLink, isGold: false, Icon: Bot },
  ].filter((x): x is NonNullable<typeof x> => Boolean(x));

  const whatsappLink = links.find((l) => l.type === "whatsapp");
  const emailLink = links.find((l) => l.type === "email");
  const contactIds = new Set([whatsappLink?.id, emailLink?.id].filter(Boolean));

  const tileLinks = links.filter((l) => !primaryIds.has(l.id) && !contactIds.has(l.id));

  // Build Tier 3 contact medallions: WhatsApp, direct TG (if bot/channel configured), Email
  const medallions = [
    whatsappLink && {
      key: whatsappLink.id,
      destination: whatsappLink.destination,
      label: "WhatsApp",
      Icon: WhatsAppIcon,
    },
    (tgBotLink || links.find((l) => l.id === "telegram-channel")) && {
      key: "tg-direct",
      destination: (tgBotLink ?? links.find((l) => l.id === "telegram-channel")!).destination,
      label: "Message on TG",
      Icon: TelegramIcon,
    },
    emailLink && {
      key: emailLink.id,
      destination: emailLink.destination,
      label: "Email",
      Icon: Mail,
    },
  ].filter((x): x is NonNullable<typeof x> => Boolean(x));

  return (
    <main className={styles.page}>
      <a className={styles.skipLink} href="#bio-links">Skip to links</a>
      <div className={styles.frame}>
        <CornerOrnament className={styles.cornerTopLeft} />
        <CornerOrnament className={styles.cornerTopRight} />
        <CornerOrnament className={styles.cornerBottomLeft} />
        <CornerOrnament className={styles.cornerBottomRight} />

        {/* Compact Header */}
        <header className={styles.header}>
          <svg className={styles.emblem} viewBox="0 0 36 52" fill="none" aria-hidden="true">
            <rect x="2" y="2" width="32" height="48" rx="2" stroke="#B69B66" strokeWidth="1.2" />
            <path d="M10 11H26M10 41H26" stroke="#CFA063" strokeWidth="1.2" strokeLinecap="round" />
            <path d="M11 11C11 19 18 22 18 26C18 30 11 33 11 41M25 11C25 19 18 22 18 26C18 30 25 33 25 41" stroke="#CFA063" strokeWidth="1.1" />
            <path d="M13 39C15 36.5 21 36.5 23 39H13Z" fill="#CFA063" />
          </svg>

          <div className={styles.wordmark}>
            <span className={styles.wmMain}>GALERIE</span>
            <span className={styles.wmSub}>DER ZEIT</span>
          </div>

          <p className={styles.kicker}>Vintage • Jewelry • Antiques</p>
          <h1 className={styles.title}>Vintage finds with history.</h1>
          <p className={styles.subtitle}>Collection and contacts in one place.</p>
        </header>

        <nav id="bio-links" aria-label="Collection and contacts" tabIndex={-1} className={styles.nav}>
          {/* Tier 1: 2 Primary Full-Width Cards */}
          {primaryLinks.length > 0 && (
            <div className={styles.primary}>
              {primaryLinks.map((link) => {
                const Icon = link.Icon;
                const external = "target" in link.destination;
                return (
                  <a
                    key={link.id}
                    {...link.destination}
                    className={`${styles.banner} ${link.isGold ? styles.bannerGold : styles.bannerParchment}`}
                  >
                    <span className={styles.bannerIcon}>
                      <Icon className="w-5 h-5" aria-hidden="true" />
                    </span>
                    <span className={styles.bannerText}>
                      <strong>{link.label}</strong>
                      {link.description && <small>{link.description}</small>}
                      {external && <span className="sr-only"> (opens in a new tab)</span>}
                    </span>
                    <span className={styles.bannerArrow} aria-hidden="true">→</span>
                  </a>
                );
              })}
            </div>
          )}

          {/* Tier 2: 2x2 Compact Vintage Tiles */}
          {tileLinks.length > 0 && (
            <div className={styles.grid}>
              {tileLinks.map((link) => {
                const { label, shortDesc, Icon } = tileMeta(link);
                const external = "target" in link.destination;
                return (
                  <a key={link.id} {...link.destination} className={styles.miniTile}>
                    <div className={styles.tileTop}>
                      <Icon className="w-[15px] h-[15px]" aria-hidden="true" />
                      <strong>{label}</strong>
                    </div>
                    {shortDesc && <small>{shortDesc}</small>}
                    {external && <span className="sr-only"> (opens in a new tab)</span>}
                  </a>
                );
              })}
              <a href="/about" className={styles.miniTile}>
                <div className={styles.tileTop}>
                  <Info className="w-[15px] h-[15px]" aria-hidden="true" />
                  <strong>About the Gallery</strong>
                </div>
                <small>Our story & mission</small>
              </a>
            </div>
          )}

          {/* Diamond Divider */}
          {medallions.length > 0 && (
            <>
              <div className={styles.divider} aria-hidden="true">
                <span />
              </div>

              {/* Tier 3: Circular Gold Contact Medallions */}
              <div className={styles.medallions}>
                {medallions.map((m) => {
                  const Icon = m.Icon;
                  const external = "target" in m.destination;
                  return (
                    <a key={m.key} {...m.destination} className={styles.medallion}>
                      <span className={styles.medallionCircle}>
                        <Icon className="w-5 h-5" aria-hidden="true" />
                      </span>
                      <span>{m.label}</span>
                      {external && <span className="sr-only"> (opens in a new tab)</span>}
                    </a>
                  );
                })}
              </div>
            </>
          )}
        </nav>

        {/* Minimal Legal Footer */}
        <footer className={styles.legal}>
          <a href="/datenschutz">Privacy Policy</a>
          {footerSlot ? (
            <>
              <span aria-hidden="true">•</span>
              {footerSlot}
            </>
          ) : (
            <>
              <span aria-hidden="true">•</span>
              <a href="/impressum">Imprint</a>
            </>
          )}
        </footer>
      </div>
    </main>
  );
}
