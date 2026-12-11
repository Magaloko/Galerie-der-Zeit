import Link from "next/link";
import { AddToCartButton } from "./add-to-cart-button";
import type { ProduktVariantPublic } from "@/types/produkt";

interface Props {
  produkt: {
    id: string; slug: string; name: string; preis: number;
    waehrung: "KZT" | "EUR" | "USD" | "RUB"; hauptbildUrl: string | null;
    lagerbestand: number; verkauft: boolean; reserviert?: boolean;
    b2c_mode?: "visible" | "teaser" | "hidden"; variants?: ProduktVariantPublic[];
  };
  kaufenAktiv: boolean;
}

export function ProductOrderActions({ produkt: p, kaufenAktiv }: Props) {
  const unavailable = p.verkauft ? "Sold" : p.reserviert ? "Reserved" : p.lagerbestand <= 0 ? "Out of stock" : null;
  const inquiryOnly = !kaufenAktiv || p.b2c_mode === "teaser";
  const query = new URLSearchParams({ produkt: p.id, name: p.name, url: `/katalog/${p.slug}`, intent: "reserve" });
  const similarQuery = new URLSearchParams({ produkt: p.id, name: p.name, url: `/katalog/${p.slug}`, intent: "find_similar" });
  return (
    <div className="space-y-3" data-product-order-actions>
      {unavailable ? <>
        <p role="status" className="text-sm font-semibold">{unavailable}</p>
        {p.verkauft && <>
          <Link
            href={`/kontakt?${similarQuery}`}
            className="flex min-h-11 items-center justify-center px-4 py-3 text-center text-sm font-semibold transition-opacity hover:opacity-90"
            style={{ background: "var(--color-coral)", color: "#171c19" }}
          >
            Find the Same or Similar Piece
          </Link>
          <p className="text-xs leading-relaxed" style={{ color: "var(--color-ink-soft)" }}>
            This piece has already found a home, but we can source a matching or similar piece in Europe. Send us a request and our curator will get in touch.
          </p>
        </>}
        <Link href="/dostupnye" className="inline-flex min-h-11 items-center text-sm underline">Browse available pieces</Link>
      </> : inquiryOnly ? <>
        <Link href={`/kontakt?${query}`} className="flex min-h-11 items-center justify-center px-4 py-3 text-center text-sm font-semibold" style={{ background: "var(--color-coral)", color: "#171c19" }}>Inquire & Reserve</Link>
        <p className="text-xs leading-relaxed" style={{ color: "var(--color-ink-soft)" }}>Send an inquiry to the gallery — we will confirm price and shipping terms in our reply. Inquiries do not automatically reserve a piece.</p>
      </> : <>
        <AddToCartButton produktId={p.id} slug={p.slug} name={p.name} waehrung={p.waehrung} bildUrl={p.hauptbildUrl} preisCents={Math.round(p.preis * 100)} taxRate={12} lagerbestand={p.lagerbestand} verkauft={p.verkauft} variants={p.variants ?? []} />
        <p className="text-xs leading-relaxed" style={{ color: "var(--color-ink-soft)" }}>Adding to bag does not reserve a piece. Availability and final total are confirmed at checkout.</p>
      </>}
    </div>
  );
}
