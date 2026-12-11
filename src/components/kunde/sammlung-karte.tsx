"use client";

import { useState } from "react";
import Link from "next/link";
import { formatPreis, type Currency } from "@/lib/utils/preis";
import type { OwnedItem } from "@/lib/db/owned-items";

/** Read-only Karte für einen besessenen Artikel (Snapshot-Daten). */
export function SammlungKarte({ item, datumLabel }: { item: OwnedItem; datumLabel: string }) {
  const [bildFehler, setBildFehler] = useState(false);
  const zeigeBild = item.produkt_bild_url && !bildFehler;

  const inner = (
    <div style={{ background: "#fff", border: "1px solid var(--color-line)" }}>
      <div className="relative aspect-square overflow-hidden" style={{ background: "var(--color-bone)" }}>
        {zeigeBild ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={item.produkt_bild_url!}
            alt={item.produkt_name}
            className="w-full h-full object-cover"
            onError={() => setBildFehler(true)}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-[10px] uppercase tracking-widest"
               style={{ color: "var(--color-ink-mute)" }}>
            Без фото
          </div>
        )}
      </div>
      <div className="p-3">
        <p className="text-sm truncate" style={{ color: "var(--color-ink)" }}>{item.produkt_name}</p>
        <p className="text-sm mt-1" style={{ fontFamily: "var(--font-display)", color: "var(--color-ink)" }}>
          {formatPreis(item.einzelpreis_cents / 100, (item.waehrung as Currency) ?? "KZT")}
        </p>
        <p className="text-[11px] mt-0.5" style={{ color: "var(--color-ink-mute)" }}>{datumLabel}</p>
      </div>
    </div>
  );

  return item.produkt_slug
    ? <Link href={`/katalog/${item.produkt_slug}`} className="block transition-shadow hover:shadow-soft">{inner}</Link>
    : inner;
}
