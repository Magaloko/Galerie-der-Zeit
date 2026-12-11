/**
 * Instagram bio links. Edit this file to change destinations, labels or order.
 * Only active entries with a usable URL appear. Leave unfinished URLs empty.
 * WhatsApp example: https://wa.me/77001234567 (international digits, no +).
 * Telegram uses HTTPS links so visitors can open the app or its web fallback.
 */
import { PUBLIC_WHATSAPP_NUMBER } from "./contact";

export type BioLinkType = "whatsapp" | "telegram-bot" | "telegram-channel" | "email"
  | "website" | "mini-app" | "tiktok" | "phone" | "location";

export interface BioLink {
  id: string;
  type: BioLinkType;
  label: string;
  description?: string;
  url: string;
  active: boolean;
  featured?: boolean;
}

export const linksConfig: BioLink[] = [
  {
    id: "telegram-bot", type: "telegram-bot", label: "Catalog in Telegram",
    description: "Collection, wishlist, and your personal account.",
    url: "https://t.me/galeriederzeit_bot", active: true, featured: true,
  },
  {
    id: "telegram-journal", type: "mini-app", label: "Galerie der Zeit Journal",
    description: "Guides to silver, gemstones, hallmarks, and European flea markets.",
    url: "https://t.me/galeriederzeit_bot?startapp=journal", active: true,
  },
  {
    id: "pdf-silver-guide", type: "website", label: "PDF Guide: Silver, Stones & Hallmarks",
    description: "Free 6-page collector's cheat sheet from a Viennese jeweler.",
    url: "/guides/silver-and-stones-guide.pdf", active: true,
  },
  {
    id: "whatsapp", type: "whatsapp", label: "WhatsApp",
    description: "Questions about pieces, orders, and worldwide shipping from Europe.",
    url: `https://wa.me/${PUBLIC_WHATSAPP_NUMBER}`, active: true,
  },
  {
    id: "telegram-channel", type: "telegram-channel", label: "Telegram Channel",
    description: "New arrivals, rare finds, and stories behind each piece.",
    url: "https://t.me/galeriederzeit", active: true,
  },
  {
    id: "website", type: "website", label: "Collection on Website",
    description: "Explore every piece in detail.",
    url: "/katalog", active: true,
  },
  {
    id: "email", type: "email", label: "Email Us",
    description: "For inquiries, sourcing requests, and collaborations.",
    url: "mailto:hello@galeriederzeit.com", active: true,
  },
  {
    id: "mini-app", type: "mini-app", label: "Open Mini App",
    description: "Jump straight to the collection in Telegram.",
    url: "https://t.me/galeriederzeit_bot?startapp", active: false,
  },
  { id: "tiktok", type: "tiktok", label: "TikTok", url: "", active: false },
  { id: "phone", type: "phone", label: "Call Us", url: "", active: false },
  { id: "location", type: "location", label: "How to Find Us", url: "", active: false },
];

/** Native email/phone handlers stay in this tab; web destinations get a safe new tab. */
export function bioLinkDestination(raw: string) {
  const href = raw.trim();
  if (!href) return null;
  if (/^\/(?!\/)/.test(href) && !href.includes("\\")) return { href };
  if (/^(mailto|tel):\S+$/i.test(href)) return { href };
  try {
    const url = new URL(href);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    return { href, target: "_blank" as const, rel: "noopener noreferrer" };
  } catch { return null; }
}

export function activeBioLinks(config: readonly BioLink[] = linksConfig) {
  return config.flatMap(link => {
    const destination = link.active ? bioLinkDestination(link.url) : null;
    return destination ? [{ ...link, destination }] : [];
  });
}
