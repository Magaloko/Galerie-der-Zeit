"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ShoppingBag, Check, Loader2 } from "lucide-react";
import { useCart } from "@/lib/cart";
import { trackOperatingEvent } from "@/lib/tracking-client";
import { formatPreis } from "@/lib/utils/preis";
import type { ProduktVariantPublic } from "@/types/produkt";

interface Props {
  produktId:         string;
  slug:              string;
  name:              string;
  waehrung?:         string;
  bildUrl:           string | null;
  preisCents:        number;
  taxRate?:          number;
  taxExempt?:        boolean;
  istSeminar?:       boolean;
  lagerbestand:      number;
  verkauft?:         boolean;
  variants?:         ProduktVariantPublic[];
}

export function AddToCartButton({
  produktId, slug, name, waehrung = "USD", bildUrl, preisCents,
  taxRate = 12, taxExempt = false, istSeminar = false,
  lagerbestand, verkauft = false, variants = [],
}: Props) {
  const hinzufuegen = useCart(s => s.hinzufuegen);
  const router      = useRouter();
  const [hinzugefuegt, setHinzugefuegt] = useState(false);
  const [loading, setLoading] = useState(false);
  const kaufbareVariants = variants.filter(v => v.aktiv);
  const firstAvailableVariant = kaufbareVariants.find(v => !v.manage_inventory || v.allow_backorder || v.inventory_quantity > 0) ?? kaufbareVariants[0];
  const [selectedVariantId, setSelectedVariantId] = useState(firstAvailableVariant?.id ?? "");
  const selectedVariant = kaufbareVariants.find(v => v.id === selectedVariantId) ?? firstAvailableVariant ?? null;
  const activePreisCents = selectedVariant?.preis_cents ?? preisCents;
  const activeWaehrung = selectedVariant?.waehrung ?? waehrung;
  const activeBestand = selectedVariant?.manage_inventory && !selectedVariant.allow_backorder
    ? selectedVariant.inventory_quantity
    : lagerbestand;
  const activeName = selectedVariant ? `${name} · ${selectedVariant.title}` : name;

  if (verkauft || activeBestand <= 0) {
    return (
      <button
        disabled
        className="w-full inline-flex items-center justify-center gap-2 px-6 py-3 bg-vintage-sand/20 border border-vintage-sand/40 text-vintage-dust font-sans text-xs tracking-[0.25em] uppercase cursor-not-allowed"
        style={{ borderRadius: "var(--radius-button)" }}
      >
        {verkauft ? "Already Sold" : "Out of Stock"}
      </button>
    );
  }

  const handleClick = () => {
    setLoading(true);
    hinzufuegen({
      produkt_id:        produktId,
      variant_id:        selectedVariant?.id ?? null,
      variant_title:     selectedVariant?.title ?? null,
      sku:               selectedVariant?.sku ?? null,
      slug,
      name:              activeName,
      waehrung:          activeWaehrung,
      bild_url:          bildUrl,
      einzelpreis_cents: activePreisCents,
      tax_rate:          taxRate,
      tax_exempt:        taxExempt,
      ist_seminar:       istSeminar,
      max_menge:         activeBestand,
    });
    trackOperatingEvent("cart_item_added", {
      product_id: produktId,
      value: activePreisCents,
      currency: activeWaehrung as "KZT" | "EUR" | "USD" | "RUB",
      source: "product-detail",
    });
    setHinzugefuegt(true);
    setLoading(false);
    setTimeout(() => setHinzugefuegt(false), 2500);
  };

  return (
    <div className="w-full space-y-3">
      {kaufbareVariants.length > 0 && (
        <div className="space-y-2">
          <label className="block text-[11px] uppercase tracking-[0.22em] text-vintage-dust">
            Option
          </label>
          <div className="grid gap-2">
            {kaufbareVariants.map(variant => {
              const variantPreis = variant.preis_cents ?? preisCents;
              const variantWaehrung = variant.waehrung ?? waehrung;
              const variantBestand = variant.manage_inventory && !variant.allow_backorder
                ? variant.inventory_quantity
                : lagerbestand;
              const selected = selectedVariant?.id === variant.id;
              return (
                <button
                  key={variant.id}
                  type="button"
                  onClick={() => setSelectedVariantId(variant.id)}
                  disabled={variantBestand <= 0}
                  className="flex items-center justify-between gap-3 border px-3 py-2 text-left text-sm disabled:opacity-45 disabled:cursor-not-allowed"
                  style={{
                    borderColor: selected ? "var(--color-coral)" : "var(--color-line)",
                    background: selected ? "rgba(232,112,58,0.06)" : "#fff",
                  }}
                >
                  <span>
                    <span className="block font-medium">{variant.title}</span>
                    {variant.sku && <span className="block text-[11px] font-mono text-vintage-dust">{variant.sku}</span>}
                  </span>
                  <span className="text-right text-xs">
                    <span className="block">{formatPreis(variantPreis / 100, variantWaehrung as "KZT" | "EUR" | "USD" | "RUB")}</span>
                    <span className="text-vintage-dust">{variantBestand > 0 ? "In stock" : "Sold out"}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
      <div className="flex gap-2 w-full">
      <button
        onClick={handleClick}
        disabled={loading}
        className={`flex-1 inline-flex min-h-11 items-center justify-center gap-2 px-6 py-3 font-sans text-xs tracking-[0.25em] uppercase transition-colors disabled:opacity-50 ${
          hinzugefuegt
            ? "bg-vintage-sage text-vintage-ink"
            : "bg-coral text-[#171c19] hover:bg-coral-bright"
        }`}
        style={{ borderRadius: "var(--radius-button)" }}
      >
        {loading ? <Loader2 className="w-4 h-4 animate-spin" />
          : hinzugefuegt ? <><Check className="w-4 h-4" /> Added!</>
          : <><ShoppingBag className="w-4 h-4" /> Add to Bag</>
        }
      </button>
      {hinzugefuegt && (
        <button
          onClick={() => router.push("/warenkorb")}
          className="px-5 py-3 border border-coral/40 text-coral font-sans text-xs tracking-[0.25em] uppercase hover:bg-coral hover:text-white transition-colors"
          style={{ borderRadius: "var(--radius-button)" }}
        >
          View Bag
        </button>
      )}
      </div>
    </div>
  );
}
