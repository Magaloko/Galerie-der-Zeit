import { MapPin } from "lucide-react";
import { productLocationLabel } from "@/lib/product-location";

export function ProductLocationNote({ location, available = false, telegram = false }: { location?: unknown; available?: boolean; telegram?: boolean }) {
  const label = productLocationLabel(location, available);
  if (!label) return null;
  return <p className="mt-2 flex items-start gap-1.5 text-xs leading-relaxed [overflow-wrap:anywhere]" style={{ color: telegram ? "var(--tg-theme-hint-color)" : "var(--color-ink-soft)" }}>
    <MapPin size={14} className="mt-0.5 shrink-0" aria-hidden />
    <span>{label}</span>
  </p>;
}
