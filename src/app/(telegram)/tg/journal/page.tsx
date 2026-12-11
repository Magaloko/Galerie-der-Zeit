import { veroeffentlichtePosts } from "@/lib/db/journal";
import { TelegramAuthGate } from "../auth-gate";
import { TelegramJournalListClient } from "./journal-list-client";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Journal · Galerie der Zeit",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function TelegramJournalPage() {
  const posts = await veroeffentlichtePosts(50).catch(() => []);

  const items = posts.map(p => {
    const words = (p.markdown ?? "").split(/\s+/).filter(Boolean).length;
    return {
      id: p.id,
      slug: p.slug,
      titel: p.titel,
      excerpt: p.excerpt ?? null,
      cover_bild_url: p.cover_bild_url ?? null,
      tags: Array.isArray(p.tags) ? p.tags : [],
      veroeffentlicht_am: p.veroeffentlicht_am ? String(p.veroeffentlicht_am) : null,
      aufrufe: p.aufrufe ?? 0,
      readMin: Math.max(2, Math.round(words / 200)),
    };
  });

  return (
    <TelegramAuthGate optional browserHref="/journal" browserLabel="Open journal on website">
      <TelegramJournalListClient posts={items} />
    </TelegramAuthGate>
  );
}
