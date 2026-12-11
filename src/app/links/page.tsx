import type { Metadata, Viewport } from "next";
import { LinkInBio } from "@/components/links/link-in-bio";
import { CookieBanner } from "@/components/cookie-banner";
import { loadBioContacts } from "@/lib/db/bio-contact";
import { bioLinksWithContacts } from "@/lib/bio-contact";

export const dynamic = "force-dynamic";

const title = "Galerie der Zeit — Collection & Links";
const description = "Vintage finds with history. Explore the Galerie der Zeit catalog, Telegram channel, journal, and direct contacts in one place.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "/links" },
  openGraph: {
    type: "website", locale: "en_US", siteName: "Galerie der Zeit",
    title, description, url: "/links",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "Galerie der Zeit — Vintage finds with history" }],
  },
  twitter: { card: "summary_large_image", title, description, images: ["/opengraph-image"] },
};

export const viewport: Viewport = { themeColor: "#161E46", colorScheme: "dark" };

export default async function LinksPage() {
  const contacts = await loadBioContacts().catch(() => ({ whatsapp: "", "telegram-bot": "", "telegram-channel": "", website: "", email: "" }));
  return (
    <>
      <LinkInBio
        config={bioLinksWithContacts(contacts)}
        footerSlot={<button type="button" data-cookie-settings>Cookie settings</button>}
      />
      <CookieBanner />
    </>
  );
}
