import { TelegramAuthGate } from "../auth-gate";
import { KontaktClient } from "./kontakt-client";
import { extractInstagramUrl } from "@/lib/utils/instagram";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title:  "Contact · Galerie der Zeit",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

/* ──────────────────────────────────────────────────────────────────────────
 * /tg/kontakt?produkt=<uuid>&name=<name>
 * /tg/kontakt?intent=ig&ig_url=<permalink>&ig_title=<title>
 *
 * Direkt-Nachricht aus der Mini-App an den Kurator. Wenn ?produkt-Param
 * gesetzt → Form vorausgefüllt mit „Вопрос о товаре: ..." Betreff und
 * produkt_id mitgeschickt. Bei ?intent=ig&ig_url=... → vorausgefüllte
 * Anfrage zu einem Instagram-Beitrag („Хочу похожее").
 * ────────────────────────────────────────────────────────────────────────── */
export default async function TgKontaktPage({
  searchParams,
}: {
  searchParams: Promise<{
    produkt?: string;
    name?: string;
    slug?: string;
    intent?: string;
    ig_url?: string;
    ig_title?: string;
  }>;
}) {
  const sp = await searchParams;
  const igUrl = sp.ig_url ? extractInstagramUrl(sp.ig_url) : null;
  const igTitle = sp.ig_title?.trim().slice(0, 180) || null;
  return (
    <TelegramAuthGate optional>
      <KontaktClient
        key={`${sp.intent ?? ""}:${sp.produkt ?? ""}:${igUrl ?? ""}`}
        produktId={sp.produkt ?? null}
        produktName={sp.name ?? null}
        produktSlug={sp.slug ?? null}
        intent={sp.intent ?? null}
        igUrl={igUrl}
        igTitle={igTitle}
      />
    </TelegramAuthGate>
  );
}
