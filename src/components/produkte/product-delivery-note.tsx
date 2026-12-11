import Link from "next/link";
import { normalizeProductLocation } from "@/lib/product-location";
import { Truck } from "lucide-react";

export function ProductDeliveryNote({ href = "/dostavka", telegram = false, location }: { href?: string; telegram?: boolean; location?: unknown }) {
  const place = normalizeProductLocation(location);
  const detail = place === "almaty"
    ? "This piece is in stock and ready to ship. We will confirm your shipping option, cost, and delivery timeframe before checkout."
    : place === "austria"
      ? "This piece ships from Vienna, Austria. We will confirm international shipping cost and delivery timeframe before checkout."
      : "Our collection includes pieces ready to ship and pieces dispatched from Vienna. We will confirm location and shipping details before checkout.";
  return (
    <div className="mt-4 border-t pt-3 text-sm leading-relaxed" style={{ borderColor: "var(--color-line)", color: telegram ? "var(--tg-theme-text-color)" : "var(--color-ink-soft)" }}>
      <p className="flex items-center gap-2 font-semibold"><Truck size={16} aria-hidden />Worldwide Shipping</p>
      <p className="mt-1">{detail} A tracking number is provided upon dispatch.</p>
      <Link href={href} className="inline-flex min-h-11 items-center underline underline-offset-4" style={{ color: telegram ? "var(--tg-theme-link-color)" : "var(--color-coral-deep)" }}>{telegram ? "Shipping details" : "More about shipping"}</Link>
    </div>
  );
}
