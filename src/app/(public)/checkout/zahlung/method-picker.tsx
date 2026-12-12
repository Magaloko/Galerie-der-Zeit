"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, AlertCircle, ArrowRight } from "lucide-react";
import { formatPreis } from "@/lib/utils/preis";
import type { Locale } from "@/i18n/types";

interface MethodItem {
  method:   string;
  icon:     string;
  endpoint: string;
  title:    string;
  sub:      string;
}

interface Props {
  orderId:    string;
  totalCents: number;
  waehrung:   string;
  methods:    MethodItem[];
  locale:     Locale;
  loyalty?:   {
    availablePoints: number;
    pendingPoints: number;
    minRedeem: number;
    pointValueCents: number;
    maxPointsByTotal: number;
  } | null;
}

/* ──────────────────────────────────────────────────────────────────────────
 * MethodPicker
 *
 * Liste von Karten — User wählt eine, klickt Submit. Submit POSTet zur
 * methode-spezifischen Endpoint, der entweder:
 *  a) eine Redirect-URL liefert (Stripe Checkout, PayPal, Crypto)
 *  b) eine interne Confirm-Page liefert (Bank, Vor-Ort)
 * ────────────────────────────────────────────────────────────────────────── */
export function MethodPicker({ orderId, totalCents, waehrung, methods, locale, loyalty }: Props) {
  const [selected, setSelected] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  // Loyalty-Formular-State
  const [loyaltyOpen, setLoyaltyOpen] = useState(false);
  const [loyaltyPoints, setLoyaltyPoints] = useState(loyalty?.pendingPoints ?? 0);
  const [loyaltyResult, setLoyaltyResult] = useState<{ ok: true; rabattCents: number; points: number; remaining: number; totalCents: number } | null>(null);
  const [loyaltyPending, setLoyaltyPending] = useState(false);
  const [loyaltyError, setLoyaltyError] = useState<string | null>(null);

  const submit = () => {
    if (!selected) return;
    const m = methods.find(x => x.method === selected);
    if (!m) return;
    setError(null);
    startTransition(async () => {
      try {
        const r = await fetch(m.endpoint, {
          method:  "POST",
          headers: { "Content-Type": "application/json" },
          body:    JSON.stringify({ order_id: orderId }),
          credentials: "include",   // Checkout-Cookie mitsenden (IDOR-Gate)
        });
        if (!r.ok) {
          const j = await r.json().catch(() => ({}));
          throw new Error(j.error ?? `HTTP ${r.status}`);
        }
        const j = await r.json();
        // Provider gibt entweder externe URL (Stripe Hosted, PayPal Approval)
        // ODER internen Pfad (Bank-Details, Vor-Ort-Bestätigung).
        const target = j.checkout_url || j.redirect_to;
        if (!target) throw new Error("Payment provider did not return a redirect URL");
        if (target.startsWith("http")) {
          window.location.assign(target);
        } else {
          router.push(target);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    });
  };

  const applyLoyalty = async () => {
    if (!loyalty) return;
    setLoyaltyError(null);
    setLoyaltyPending(true);
    try {
      const r = await fetch("/api/checkout/loyalty", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ order_id: orderId, points: loyaltyPoints }),
        credentials: "include",
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) throw new Error(j.error ?? `HTTP ${r.status}`);
      setLoyaltyResult(j);
      setLoyaltyOpen(false);
      // Preis im UI aktualisieren
      window.location.reload(); // einfachste Art, totalCents neu zu laden
    } catch (err) {
      setLoyaltyError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoyaltyPending(false);
    }
  };

  void locale;  // Reserved für zukünftige Sprach-Anpassungen pro Methode

  const displayTotal = loyaltyResult?.totalCents ?? totalCents;

  return (
    <div className="space-y-3">
      {/* Total-Summary oben */}
      <div
        className="flex items-center justify-between p-4 mb-4"
        style={{ background: "var(--color-bone)", border: "1px solid var(--color-line)" }}
      >
        <span
          className="text-[11px] uppercase font-medium"
          style={{ letterSpacing: "0.22em", color: "var(--color-ink-soft)" }}
        >
          Total Due
        </span>
        <span
          style={{
            fontFamily: "var(--font-display)",
            fontSize:   28,
            color:      "var(--color-ink)",
          }}
        >
          {formatPreis(displayTotal / 100, waehrung as "KZT"|"EUR"|"USD"|"RUB")}
        </span>
      </div>

      {/* Loyalty-Block */}
      {loyalty && (
        <div
          className="p-4 mb-4"
          style={{ background: "#fff", border: "1px solid var(--color-line)" }}
        >
          <div className="flex items-center justify-between mb-3">
            <div>
              <p
                className="text-[11px] uppercase font-medium"
                style={{ letterSpacing: "0.22em", color: "var(--color-coral)" }}
              >
                ✦ Loyalty Points
              </p>
              <p className="text-sm mt-1" style={{ color: "var(--color-ink)" }}>
                You have <strong>{loyalty.availablePoints}</strong> points
                {loyalty.pendingPoints > 0 && (
                  <span>, <strong>{loyalty.pendingPoints}</strong> applied</span>
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLoyaltyOpen(o => !o)}
              className="text-sm underline"
              style={{ color: "var(--color-coral)" }}
            >
              {loyaltyOpen ? "Hide" : "Redeem"}
            </button>
          </div>

          {loyaltyOpen && (
            <div className="space-y-3">
              <label className="block text-sm" style={{ color: "var(--color-ink-soft)" }}>
                Points (min. {loyalty.minRedeem}, max. {loyalty.maxPointsByTotal}):
              </label>
              <input
                type="number"
                min={loyalty.minRedeem}
                max={loyalty.maxPointsByTotal}
                value={loyaltyPoints}
                onChange={(e) => setLoyaltyPoints(Number(e.target.value))}
                className="w-full p-2 border"
                style={{ borderColor: "var(--color-line)" }}
              />
              <p className="text-xs" style={{ color: "var(--color-ink-soft)" }}>
                1 point = {formatPreis(loyalty.pointValueCents / 100, waehrung as "KZT"|"EUR"|"USD"|"RUB")}
              </p>
              {loyaltyError && (
                <div className="text-sm text-red-600">{loyaltyError}</div>
              )}
              <button
                type="button"
                onClick={applyLoyalty}
                disabled={loyaltyPending || loyaltyPoints < loyalty.minRedeem}
                className="btn-coral w-full"
              >
                {loyaltyPending ? "Applying…" : "Apply Points"}
              </button>
            </div>
          )}

          {loyaltyResult && (
            <div className="mt-2 p-3 text-sm" style={{ background: "rgba(127,140,90,0.10)" }}>
              Applied <strong>{loyaltyResult.points}</strong> points → discount{" "}
              {formatPreis(loyaltyResult.rabattCents / 100, waehrung as "KZT"|"EUR"|"USD"|"RUB")}
            </div>
          )}
        </div>
      )}

      {/* Method-Liste */}
      {methods.map(m => {
        const isActive = selected === m.method;
        return (
          <label
            key={m.method}
            className="block cursor-pointer transition-shadow hover:shadow-soft"
            style={{
              background:   "#fff",
              border:       `1px solid ${isActive ? "var(--color-coral)" : "var(--color-line)"}`,
              borderLeftWidth: isActive ? 4 : 1,
              padding:      "16px 18px",
              touchAction:  "manipulation",
            }}
          >
            <input
              type="radio"
              name="payment_method"
              value={m.method}
              checked={isActive}
              onChange={() => setSelected(m.method)}
              className="sr-only"
            />
            <div className="flex items-start gap-4">
              <span
                className="text-2xl shrink-0"
                style={{ width: 32, textAlign: "center" }}
                aria-hidden
              >
                {m.icon}
              </span>
              <div className="flex-1 min-w-0">
                <p
                  style={{
                    fontFamily: "var(--font-display)",
                    fontSize:   17,
                    color:      "var(--color-ink)",
                    lineHeight: 1.2,
                  }}
                >
                  {m.title}
                </p>
                <p
                  className="mt-1 text-[13px]"
                  style={{
                    fontFamily: "var(--font-italic)",
                    fontStyle:  "italic",
                    color:      "var(--color-ink-soft)",
                  }}
                >
                  {m.sub}
                </p>
              </div>
              <span
                aria-hidden
                style={{
                  width: 18, height: 18,
                  border: `2px solid ${isActive ? "var(--color-coral)" : "var(--color-line)"}`,
                  borderRadius: "50%",
                  marginTop: 4,
                  position: "relative",
                }}
              >
                {isActive && (
                  <span
                    aria-hidden
                    style={{
                      position: "absolute",
                      top: 3, left: 3,
                      width: 8, height: 8,
                      background: "var(--color-coral)",
                      borderRadius: "50%",
                    }}
                  />
                )}
              </span>
            </div>
          </label>
        );
      })}

      {methods.length === 0 && (
        <div
          className="p-4 text-sm"
          style={{
            background: "var(--color-bone)",
            border:     "1px solid var(--color-line)",
            color:      "var(--color-ink-soft)",
          }}
        >
          No payment methods are currently available. Please contact the gallery or check payment provider settings.
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="p-3 text-sm flex items-start gap-2"
          style={{
            background: "rgba(232,112,58,0.08)",
            border:     "1px solid rgba(232,112,58,0.35)",
            color:      "var(--color-coral-deep)",
          }}
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          {error}
        </div>
      )}

      <button
        type="button"
        onClick={submit}
        disabled={!selected || pending}
        className="btn-coral btn-coral-lg w-full mt-4"
        style={{ minHeight: 52, touchAction: "manipulation" }}
      >
        {pending && <Loader2 className="w-4 h-4 animate-spin" />}
        {pending ? "Connecting…" : "Continue"}
        {!pending && <ArrowRight className="w-4 h-4" />}
      </button>
    </div>
  );
}
