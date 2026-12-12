"use client";

import { useRef, useState } from "react";
import { Download, Star, Gift, Crown, Sparkles, Wallet } from "lucide-react";
import { formatPreis } from "@/lib/utils/preis";
import type { Customer } from "@/types/commerce";

const LEVEL_CONFIG: Record<NonNullable<Customer["loyalty_level"]>, { label: string; icon: typeof Star; min: number; color: string; next?: number }> = {
  silver:   { label: "Silver", icon: Star,     min: 100, color: "#A8A8A8" },
  gold:     { label: "Gold",   icon: Crown,    min: 150, color: "#C9A84C", next: 200 },
  platinum: { label: "Platinum", icon: Sparkles, min: 200, color: "#4A5568" },
};

interface Props {
  customer: Customer;
}

function escapeXml(unsafe: string): string {
  return unsafe
    .replace(/\u0026/g, "\u0026amp;")
    .replace(/\u003c/g, "\u0026lt;")
    .replace(/\u003e/g, "\u0026gt;")
    .replace(/"/g, "\u0026quot;")
    .replace(/'/g, "\u0026apos;");
}

export function LoyaltyCard({ customer }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const level = customer.loyalty_level ?? "silver";
  const cfg = LEVEL_CONFIG[level];
  const Icon = cfg.icon;
  const nextMin = cfg.next;
  const progressToNext = nextMin
    ? Math.min(100, Math.round(((customer.loyalty_points_lifetime ?? 0) - cfg.min) / (nextMin - cfg.min) * 100))
    : 100;

  const pointsToNext = nextMin ? Math.max(0, nextMin - (customer.loyalty_points_lifetime ?? 0)) : 0;

  const generateSvgDownload = () => {
    if (!svgRef.current) return;
    setIsGenerating(true);
    const svgData = new XMLSerializer().serializeToString(svgRef.current);
    const blob = new Blob([svgData], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `gdt-membercard-${customer.id.slice(0, 8)}.svg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setIsGenerating(false);
  };

  const generatePngDownload = async () => {
    if (!svgRef.current) return;
    setIsGenerating(true);
    const svgData = new XMLSerializer().serializeToString(svgRef.current);
    const svgBlob = new Blob([svgData], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(svgBlob);

    const img = new Image();
    const canvas = document.createElement("canvas");
    const w = 900;
    const h = 540;
    canvas.width = w * 2;
    canvas.height = h * 2;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      URL.revokeObjectURL(url);
      setIsGenerating(false);
      return;
    }

    img.onload = () => {
      ctx.fillStyle = "#2C2420";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      canvas.toBlob((blob) => {
        if (!blob) return;
        const pngUrl = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = pngUrl;
        link.download = `gdt-membercard-${customer.id.slice(0, 8)}.png`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(pngUrl);
        setIsGenerating(false);
      }, "image/png");
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setIsGenerating(false);
    };
    img.src = url;
  };

  const name = `${customer.vorname ?? ""} ${customer.nachname ?? ""}`.trim() || customer.email || "Member";
  const safeName = escapeXml(name);
  const points = (customer.loyalty_points ?? 0).toLocaleString("en-US");
  const memberId = customer.id.toUpperCase();
  const levelLabel = cfg.label.toUpperCase();

  return (
    <div className="space-y-6">
      {/* Hidden SVG template for export */}
      <svg
        ref={svgRef}
        xmlns="http://www.w3.org/2000/svg"
        width="900"
        height="540"
        viewBox="0 0 900 540"
        className="hidden"
      >
        <defs>
          <linearGradient id="bg" x1="0" y1="0" x2="900" y2="540" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#2C2420" />
            <stop offset="1" stopColor="#4A3B32" />
          </linearGradient>
        </defs>
        <rect width="900" height="540" fill="url(#bg)" />
        <circle cx="900" cy="0" r="260" fill="rgba(201,168,76,0.12)" />
        <rect x="32" y="32" width="836" height="476" fill="none" stroke="#C9A84C" strokeWidth="3" />
        <text x="72" y="100" fill="#C9A84C" fontFamily="Georgia, serif" fontSize="32" fontWeight="600">
          GALERIE DER ZEIT
        </text>
        <text x="72" y="140" fill="#F5F1EA" fontFamily="Georgia, serif" fontSize="18" fontWeight="300">
          MEMBERSHIP
        </text>
        <rect x="660" y="84" width="180" height="44" fill={cfg.color} />
        <text x="750" y="112" fill="#2C2420" fontFamily="system-ui, sans-serif" fontSize="14" fontWeight="700" textAnchor="middle">
          {levelLabel}
        </text>
        <text x="72" y="240" fill="#F5F1EA" fontFamily="Georgia, serif" fontSize="40" fontWeight="500">
          {safeName}
        </text>
        <text x="72" y="300" fill="#F5F1EA" fontFamily="Georgia, serif" fontSize="20" fontWeight="300">
          Points Balance
        </text>
        <text x="72" y="370" fill="#C9A84C" fontFamily="Georgia, serif" fontSize="56" fontWeight="700">
          {points}
        </text>
        <text x="72" y="468" fill="rgba(245,241,234,0.6)" fontFamily="system-ui, sans-serif" fontSize="14" fontWeight="400">
          ID: {memberId}
        </text>
      </svg>

      <div
        className="p-6"
        style={{
          background: "#fff",
          border:     "1px solid var(--color-line)",
        }}
      >
        <div className="flex items-start justify-between">
          <div>
            <p
              className="text-[11px] uppercase font-medium mb-2"
              style={{ letterSpacing: "0.28em", color: "var(--color-coral)" }}
            >
              ✦ Collector Membership
            </p>
            <h2
              style={{
                fontFamily: "var(--font-display)",
                fontSize:   28,
                color:      "var(--color-ink)",
              }}
            >
              {cfg.label}
            </h2>
            <p
              className="text-sm mt-1"
              style={{ fontFamily: "var(--font-italic)", fontStyle: "italic", color: "var(--color-ink-soft)" }}
            >
              {pointsToNext > 0
                ? `${pointsToNext} points to reach ${LEVEL_CONFIG[level === "silver" ? "gold" : "platinum"].label} tier`
                : "You have reached our highest collector tier"}
            </p>
          </div>
          <div
            className="flex items-center justify-center shrink-0"
            style={{
              width: 64,
              height: 64,
              borderRadius: "50%",
              background: cfg.color,
              color: "#fff",
            }}
          >
            <Icon className="w-7 h-7" />
          </div>
        </div>

        {nextMin && (
          <div className="mt-5">
            <div
              className="h-2 w-full"
              style={{ background: "var(--color-bone)", borderRadius: 2 }}
            >
              <div
                className="h-2"
                style={{
                  width: `${progressToNext}%`,
                  background: cfg.color,
                  borderRadius: 2,
                  transition: "width 0.5s ease",
                }}
              />
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-4 mt-6">
          <div className="p-4" style={{ background: "var(--color-bone)" }}>
            <Wallet className="w-5 h-5 mb-2" style={{ color: "var(--color-coral)" }} />
            <p className="text-[11px] uppercase font-medium" style={{ letterSpacing: "0.18em", color: "var(--color-ink-mute)" }}>Balance</p>
            <p
              className="mt-1"
              style={{ fontFamily: "var(--font-display)", fontSize: 24, color: "var(--color-ink)" }}
            >
              {(customer.loyalty_points ?? 0).toLocaleString("en-US")}
            </p>
            <p className="text-xs" style={{ color: "var(--color-ink-soft)" }}>points</p>
          </div>

          <div className="p-4" style={{ background: "var(--color-bone)" }}>
            <Gift className="w-5 h-5 mb-2" style={{ color: "var(--color-coral)" }} />
            <p className="text-[11px] uppercase font-medium" style={{ letterSpacing: "0.18em", color: "var(--color-ink-mute)" }}>Credit Value</p>
            <p
              className="mt-1"
              style={{ fontFamily: "var(--font-display)", fontSize: 24, color: "var(--color-ink)" }}
            >
              {formatPreis((customer.loyalty_points ?? 0) / 100, "USD")}
            </p>
            <p className="text-xs" style={{ color: "var(--color-ink-soft)" }}>toward your next acquisition</p>
          </div>
        </div>

        <div className="mt-6 flex gap-3">
          <button
            type="button"
            onClick={generateSvgDownload}
            disabled={isGenerating}
            className="flex-1 flex items-center justify-center gap-2 py-3 text-[11px] uppercase font-medium transition-colors hover:opacity-90 disabled:opacity-60"
            style={{
              letterSpacing: "0.22em",
              background:    "var(--color-coral)",
              color:         "#fff",
            }}
          >
            <Download className="w-4 h-4" />
            SVG
          </button>
          <button
            type="button"
            onClick={generatePngDownload}
            disabled={isGenerating}
            className="flex-1 flex items-center justify-center gap-2 py-3 text-[11px] uppercase font-medium transition-colors hover:opacity-90 disabled:opacity-60"
            style={{
              letterSpacing: "0.22em",
              background:    "var(--color-ink)",
              color:         "#fff",
            }}
          >
            <Download className="w-4 h-4" />
            PNG
          </button>
        </div>
      </div>

      <div className="p-4 text-sm" style={{ background: "var(--color-bone)", color: "var(--color-ink-soft)" }}>
        <strong>How it works:</strong> Earn loyalty points with every paid order. Points can
        be redeemed at checkout toward your next acquisition — up to 50% of the order subtotal.
        Points are credited automatically once payment is confirmed.
      </div>
    </div>
  );
}
