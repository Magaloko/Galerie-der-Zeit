"use client";

import { useState, useTransition } from "react";
import {
  produktQuickToggleAction,
  produktReservierenAction,
  produktReservierungAufhebenAction,
} from "@/app/(admin)/admin/produkte/actions";
import { useToast } from "@/components/ui/toast-provider";
import type { ProduktListItem } from "@/types/produkt";

export interface StatusChip { klasse: string; label: string }

/**
 * Geteilte Schnell-Toggle-Logik für eine Produktzeile/-karte
 * (optimistische Updates via useTransition, Revert + Toast bei Fehler).
 * Wird von QuickToggleRow (Desktop-Tabelle) und QuickToggleCard (Mobile)
 * gemeinsam genutzt — eine Quelle der Wahrheit, kein Logik-Duplikat.
 */
export function useProduktToggles(produkt: ProduktListItem) {
  const [p, setP] = useState(produkt);
  const [pending, start] = useTransition();
  const toast = useToast();

  const toggle = (feld: "aktiv" | "featured" | "verkauft") => {
    const next = !p[feld];
    setP(prev => ({ ...prev, [feld]: next }));
    start(async () => {
      const r = await produktQuickToggleAction(p.id, feld, next);
      if (!r.ok) {
        setP(prev => ({ ...prev, [feld]: !next }));
        toast.error(r.error ?? "Ошибка");
      } else if (r.warning) toast.error(r.warning);
    });
  };

  const toggleReservierung = () => {
    const willReserve = !p.reserviert;
    setP(prev => ({ ...prev, reserviert: willReserve }));
    start(async () => {
      const r = willReserve
        ? await produktReservierenAction(p.id, 48)
        : await produktReservierungAufhebenAction(p.id);
      if (!r.ok) {
        setP(prev => ({ ...prev, reserviert: !willReserve }));
        toast.error(r.error ?? "Ошибка");
      }
    });
  };

  const statusChip: StatusChip | null =
    p.verkauft   ? { klasse: "chip chip-danger", label: "Продан" } :
    p.reserviert ? { klasse: "chip chip-coral",  label: "Резерв" } :
    !p.aktiv     ? { klasse: "chip chip-muted",  label: "Скрыт"  } :
    null;

  return { p, pending, toggle, toggleReservierung, statusChip };
}
