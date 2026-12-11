"use client";

import { useEffect } from "react";
import { getTrackingSessionId, trackOperatingEvent } from "@/lib/tracking-client";
import { useCookieConsent } from "@/hooks/use-cookie-consent";
import { referrerSource } from "@/lib/visitor-tracking";

interface ProductViewTrackerProps {
  productId: string;
  source?: "website" | "telegram" | "instagram" | "whatsapp" | "other";
}

export function ProductViewTracker({ productId, source = "website" }: ProductViewTrackerProps) {
  const { hydrated, analyticsErlaubt } = useCookieConsent();
  useEffect(() => {
    if (!hydrated || !analyticsErlaubt) return;
    const sessionId = getTrackingSessionId();
    if (!sessionId) return;
    const payload = JSON.stringify({
      product_id: productId,
      source,
      session_id: sessionId,
      referrer: referrerSource(document.referrer),
    });

    trackOperatingEvent("product_viewed", {
      product_id: productId,
      source,
      channel: source === "telegram" ? "telegram" : "shop",
    });

    if (navigator.sendBeacon) {
      const blob = new Blob([payload], { type: "application/json" });
      navigator.sendBeacon("/api/product-views", blob);
      return;
    }

    fetch("/api/product-views", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      keepalive: true,
    }).catch(() => {});
  }, [productId, source, hydrated, analyticsErlaubt]);

  return null;
}
