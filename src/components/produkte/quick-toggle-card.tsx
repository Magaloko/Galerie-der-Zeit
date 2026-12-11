"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { formatPreis } from "@/lib/utils/preis";
import {
  Eye,
  EyeOff,
  MoreHorizontal,
  Pencil,
  Star,
  Clock,
  Table2,
  Package,
} from "lucide-react";
import type { ProduktListItem } from "@/types/produkt";
import { useProduktToggles } from "./use-produkt-toggles";

/* QuickToggleCard — kompakte, dichte Mobile-Produktkarte (4–5 Karten pro Screen):
 *  - Links: 64×64px Quadratfoto (border-radius 10px)
 *  - Mitte: Name (max. 2 Zeilen) + Preis & Status-/Закупка-Badges in einer Zeile (kein langer slug!)
 *  - Rechts: 1-Tap Auge (Sichtbarkeit) + ••• Menü (Bearbeiten, Favorit, Reservierung, Finanzen)
 *  - Tap auf die Karte öffnet direkt die Bearbeitung. */
export function QuickToggleCard({
  produkt,
  base,
}: {
  produkt: ProduktListItem;
  base: string;
}) {
  const { p, pending, toggle, toggleReservierung, statusChip } = useProduktToggles(produkt);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    function onDocClick(ev: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(ev.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [menuOpen]);

  const forest = "var(--color-vintage-forest, #2d5a3d)";
  const muted = "#8A7F74";
  const coral = "#E86F2C";

  return (
    <div
      className="relative flex items-center gap-3 p-3 transition-opacity"
      style={{
        opacity: pending ? 0.55 : 1,
        background: "#FFFFFF",
        border: "1px solid #E6DFD3",
        borderRadius: 14,
      }}
    >
      {/* Linker + Mittlerer Bereich: Tap öffnet direkt die Produkt-Bearbeitung */}
      <Link
        href={`${base}/produkte/${p.id}`}
        className="flex items-center gap-3 flex-1 min-w-0"
      >
        {/* 64x64px Quadratfoto */}
        <div
          className="relative w-16 h-16 overflow-hidden shrink-0 flex items-center justify-center"
          style={{ background: "#F3ECE1", borderRadius: 10 }}
        >
          {p.hauptbild_url ? (
            <Image
              src={p.hauptbild_url}
              alt={p.name}
              fill
              sizes="64px"
              className="object-cover"
            />
          ) : (
            <Package className="w-5 h-5" style={{ color: "#B5A89A" }} />
          )}
        </div>

        {/* Name (2 Zeilen) + Artikelnummer, Preis & Mini-Badges */}
        <div className="flex-1 min-w-0 space-y-1">
          {p.artikel_code && (
            <p className="font-mono text-[11px] leading-none tracking-wide" style={{ color: muted }}>
              {p.artikel_code}
            </p>
          )}
          <p
            className="text-[14px] font-medium leading-snug line-clamp-2"
            style={{ color: "#2C2621" }}
          >
            {p.name}
          </p>

          <div className="flex items-center gap-1.5 flex-wrap">
            <span
              className="text-[15px] font-semibold font-sans whitespace-nowrap"
              style={{ color: "#2C2621" }}
            >
              {formatPreis(p.preis, p.waehrung as "KZT" | "EUR" | "USD" | "RUB" | undefined)}
            </span>

            {statusChip ? (
              <span
                className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-medium leading-none"
                style={{
                  borderRadius: 6,
                  background: p.verkauft
                    ? "rgba(180, 48, 48, 0.10)"
                    : p.reserviert
                      ? "rgba(232, 111, 44, 0.12)"
                      : "#F3ECE1",
                  color: p.verkauft ? "#A32A2A" : p.reserviert ? coral : "#6B6158",
                }}
              >
                {statusChip.label}
              </span>
            ) : (
              <span
                className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-medium leading-none"
                style={{
                  borderRadius: 6,
                  background: "rgba(45, 90, 61, 0.10)",
                  color: forest,
                }}
              >
                Активен
              </span>
            )}

            {!p.sourcing_vollstaendig && (
              <span
                className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-medium leading-none"
                style={{
                  borderRadius: 6,
                  background: "rgba(176, 141, 87, 0.12)",
                  color: "#8A6732",
                }}
              >
                Закупка
              </span>
            )}
          </div>
        </div>
      </Link>

      {/* Rechte Spalte: 1-Tap Auge + ••• Menü (je ≥ 36×36px Touch-Area) */}
      <div className="flex items-center gap-0.5 shrink-0" ref={menuRef}>
        <button
          type="button"
          onClick={() => toggle("aktiv")}
          disabled={pending}
          aria-label={p.aktiv ? "Скрыть товар" : "Показать товар"}
          title={p.aktiv ? "Активен — скрыть" : "Скрыт — показать"}
          className="w-9 h-9 flex items-center justify-center rounded-xl transition-colors active:bg-[#F7F3EB]"
          style={{ color: p.aktiv ? forest : muted }}
        >
          {p.aktiv ? <Eye className="w-[18px] h-[18px]" /> : <EyeOff className="w-[18px] h-[18px]" />}
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-label="Ещё действия"
            aria-expanded={menuOpen}
            className="w-9 h-9 flex items-center justify-center rounded-xl transition-colors active:bg-[#F7F3EB]"
            style={{ color: menuOpen ? coral : muted }}
          >
            <MoreHorizontal className="w-[18px] h-[18px]" />
          </button>

          {menuOpen && (
            <div
              className="absolute right-0 top-10 z-30 w-48 py-1.5 shadow-lg"
              style={{
                background: "#FFFFFF",
                border: "1px solid #E6DFD3",
                borderRadius: 12,
              }}
            >
              <Link
                href={`${base}/produkte/${p.id}`}
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-medium"
                style={{ color: "#2C2621" }}
              >
                <Pencil className="w-3.5 h-3.5" style={{ color: muted }} />
                Редактировать
              </Link>

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  toggle("featured");
                }}
                disabled={pending}
                className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-medium text-left"
                style={{ color: "#2C2621" }}
              >
                <Star
                  className="w-3.5 h-3.5"
                  style={{ color: p.featured ? coral : muted }}
                  fill={p.featured ? "currentColor" : "none"}
                />
                {p.featured ? "Убрать из избранного" : "В избранное"}
              </button>

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  toggleReservierung();
                }}
                disabled={pending || p.verkauft}
                className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-medium text-left disabled:opacity-40"
                style={{ color: "#2C2621" }}
              >
                <Clock className="w-3.5 h-3.5" style={{ color: p.reserviert ? coral : muted }} />
                {p.reserviert ? "Снять резерв" : "Резерв на 48 ч"}
              </button>

              <Link
                href={`${base}/produkte/inventory`}
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-medium border-t mt-1 pt-2"
                style={{ color: "#2C2621", borderColor: "#F0EAE0" }}
              >
                <Table2 className="w-3.5 h-3.5" style={{ color: muted }} />
                Склад и финансы
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
