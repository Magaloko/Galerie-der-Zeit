"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Ticket } from "lucide-react";
import { couponToggleAction } from "../actions";
import { haptic } from "../../fx";

export function CouponRow(p: {
  id: string; code: string; wertLabel: string; beschreibung: string | null; aktiv: boolean;
}) {
  const router = useRouter();
  const [aktiv, setAktiv] = useState(p.aktiv);
  const [pending, start]  = useTransition();

  const toggle = () => {
    const next = !aktiv;
    setAktiv(next);
    start(async () => {
      const r = await couponToggleAction(p.id, next);
      if (r.ok) { haptic("light"); router.refresh(); }
      else { setAktiv(!next); haptic("error"); }
    });
  };

  return (
    <div className="flex items-center gap-3 rounded-2xl p-3" style={{ background: "var(--tg-app-surface)", border: "1px solid var(--tg-app-border)" }}>
      <Ticket className="w-4 h-4 shrink-0" style={{ color: aktiv ? "var(--color-coral)" : "var(--tg-app-label)" }} />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-mono" style={{ color: "var(--tg-app-text)" }}>
          {p.code} <span style={{ color: "var(--tg-admin-accent-text)" }}>{p.wertLabel}</span>
        </p>
        {p.beschreibung && <p className="text-sm truncate" style={{ color: "var(--tg-app-label)" }}>{p.beschreibung}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-label={`Купон ${p.code}`}
        aria-checked={aktiv}
        disabled={pending}
        onClick={toggle}
        className="relative shrink-0"
        style={{ width: 48, height: 44, background: aktiv ? "var(--color-coral)" : "var(--tg-app-border)", borderRadius: 999 }}
      >
        {pending
          ? <Loader2 className="w-3 h-3 animate-spin absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" style={{ color: "var(--tg-app-on-accent)" }} />
          : <span className="absolute transition-transform" style={{ top: 12, left: 0, width: 20, height: 20, background: "#fff", borderRadius: "50%", transform: aktiv ? "translateX(24px)" : "translateX(4px)", boxShadow: "0 1px 3px rgba(0,0,0,0.2)" }} />}
      </button>
    </div>
  );
}
