"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useCart } from "@/lib/cart";
import { formatPreis } from "@/lib/utils/preis";
import { confettiBurst, haptic } from "../../fx";
import { mainButtonOffClick } from "../../tg-webapp";
import type { ProduktVariantPublic } from "@/types/produkt";

type Currency = "KZT" | "EUR" | "USD" | "RUB";

interface Props {
  produktId:    string;
  slug:         string;
  name:         string;
  bildUrl:      string | null;
  preisCents:   number;
  lagerbestand: number;
  verkauft:     boolean;
  /** Aktuell reserviert (binär) — kein Kauf/keine Anfrage-Aktion möglich. */
  reserviert?:  boolean;
  waehrung:     Currency;
  /** false = Schaufenster-Modus: MainButton fragt nur an, kein Kauf. */
  kaufenAktiv?: boolean;
  anfrageOnly?: boolean;
  variants?:    ProduktVariantPublic[];
}

/** Visible primary action and native Telegram MainButton share one guarded handler.
 * Availability and inquiry-only mode apply to both. Clean up native listeners
 * and delayed navigation when leaving the product page.
 */
export function ProductMiniClient({
  produktId, slug, name, bildUrl, preisCents, lagerbestand, verkauft, reserviert = false, waehrung,
  kaufenAktiv = true, anfrageOnly = false, variants = [],
}: Props) {
  const hinzufuegen = useCart(s => s.hinzufuegen);
  const router      = useRouter();
  const triggered   = useRef(false);
  const kaufbareVariants = useMemo(() => variants.filter(v => v.aktiv), [variants]);
  const firstAvailableVariant = useMemo(
    () => kaufbareVariants.find(v => !v.manage_inventory || v.allow_backorder || v.inventory_quantity > 0) ?? kaufbareVariants[0],
    [kaufbareVariants],
  );
  const [selectedVariantId, setSelectedVariantId] = useState(firstAvailableVariant?.id ?? "");
  const selectedVariant = kaufbareVariants.find(v => v.id === selectedVariantId) ?? firstAvailableVariant ?? null;
  const activePreisCents = selectedVariant?.preis_cents ?? preisCents;
  const activeWaehrung = (selectedVariant?.waehrung ?? waehrung) as Currency;
  const activeBestand = selectedVariant?.manage_inventory && !selectedVariant.allow_backorder
    ? selectedVariant.inventory_quantity
    : lagerbestand;
  const activeName = selectedVariant ? `${name} · ${selectedVariant.title}` : name;

  const navigationTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [added, setAdded] = useState(false);
  const inquiryOnly = anfrageOnly || !kaufenAktiv;
  const unavailable = verkauft ? "Sold" : reserviert ? "Reserved" : activeBestand <= 0 ? "Out of stock" : null;
  const inquiryHref = `/tg/kontakt?produkt=${encodeURIComponent(produktId)}&slug=${encodeURIComponent(slug)}&name=${encodeURIComponent(name)}`;
  const label = unavailable ?? (inquiryOnly ? "Inquire about price & order" : `Add to Cart · ${formatPreis(activePreisCents / 100, activeWaehrung)}`);

  const onPrimary = useCallback(() => {
    if (unavailable || triggered.current) return;
    if (inquiryOnly) { haptic("medium"); router.push(inquiryHref); return; }
    triggered.current = true;
    hinzufuegen({
      produkt_id: produktId, variant_id: selectedVariant?.id ?? null,
      variant_title: selectedVariant?.title ?? null, sku: selectedVariant?.sku ?? null,
      slug, name: activeName, bild_url: bildUrl, einzelpreis_cents: activePreisCents,
      waehrung: activeWaehrung, tax_rate: 12, tax_exempt: false,
      ist_seminar: false, max_menge: activeBestand,
    });
    setAdded(true);
    confettiBurst(window.innerWidth / 2, window.innerHeight - 60, 50);
    haptic("success");
    navigationTimer.current = setTimeout(() => router.push("/tg/cart"), 350);
  }, [unavailable, inquiryOnly, inquiryHref, router, hinzufuegen, produktId, selectedVariant, slug, activeName, bildUrl, activePreisCents, activeWaehrung, activeBestand]);

  useEffect(() => () => { if (navigationTimer.current) clearTimeout(navigationTimer.current); }, []);
  useEffect(() => {
    const main = window.Telegram?.WebApp?.MainButton;
    if (!main) return;
    let active = true;
    const onClick = () => { if (active) onPrimary(); };
    main.setText(added ? "Added to cart" : label);
    main.show();
    if (!unavailable) main.onClick(onClick);
    return () => { active = false; mainButtonOffClick(main, onClick); main.hide(); };
  }, [label, added, unavailable, onPrimary]);

  return (
    <div className="mt-4 space-y-3">
      {kaufbareVariants.length > 0 && <>
      <p className="text-[10px] uppercase font-medium" style={{ letterSpacing: "0.22em", color: "var(--tg-theme-hint-color, var(--color-ink-mute))" }}>
        Variant
      </p>
      <div className="grid gap-2">
        {kaufbareVariants.map(variant => {
          const variantPreis = variant.preis_cents ?? preisCents;
          const variantWaehrung = (variant.waehrung ?? waehrung) as Currency;
          const variantBestand = variant.manage_inventory && !variant.allow_backorder ? variant.inventory_quantity : lagerbestand;
          const selected = selectedVariant?.id === variant.id;
          return (
            <button
              key={variant.id}
              type="button"
              onClick={() => {
                triggered.current = false;
                setAdded(false);
                setSelectedVariantId(variant.id);
                haptic("light");
              }}
              disabled={variantBestand <= 0}
              className="flex items-center justify-between gap-3 px-3 py-2 text-left disabled:opacity-45"
              style={{
                background: selected ? "rgba(232,112,58,0.10)" : "var(--tg-theme-section-bg-color, #fff)",
                border:     `1px solid ${selected ? "var(--color-coral)" : "var(--color-line)"}`,
              }}
            >
              <span>
                <span className="block text-sm" style={{ color: "var(--tg-theme-text-color, var(--color-ink))" }}>{variant.title}</span>
                {variant.sku && <span className="block text-[11px] font-mono" style={{ color: "var(--tg-theme-hint-color, var(--color-ink-mute))" }}>{variant.sku}</span>}
              </span>
              <span className="text-right text-xs" style={{ color: "var(--tg-theme-hint-color, var(--color-ink-mute))" }}>
                <span className="block">{inquiryOnly ? "Price on request" : formatPreis(variantPreis / 100, variantWaehrung)}</span>
                <span>{variantBestand > 0 ? "Available" : "Sold out"}</span>
              </span>
            </button>
          );
        })}
      </div>
      </>}
      <button type="button" onClick={onPrimary} disabled={!!unavailable || added}
        className="flex min-h-11 w-full items-center justify-center rounded-lg px-4 py-3 text-sm font-semibold disabled:opacity-60"
        style={{ background: "var(--color-coral)", color: "#171c19", touchAction: "manipulation" }}>
        {added ? "Added to cart" : label}
      </button>
      {unavailable && <a href="/tg/dostupnye" className="flex min-h-11 items-center justify-center text-sm underline" style={{ color: "var(--tg-theme-link-color)" }}>Browse available pieces</a>}
      {!unavailable && <p className="text-xs leading-relaxed" style={{ color: "var(--tg-theme-hint-color)" }}>
        {inquiryOnly ? "Send an inquiry to our curator — we will confirm price and delivery details in our reply. An inquiry does not automatically reserve a piece." : "Adding to cart does not reserve the piece. Availability and final total are confirmed at checkout."}
      </p>}
    </div>
  );
}
