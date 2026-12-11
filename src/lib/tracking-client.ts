"use client";

import type { TrackingEventName, TrackingPayload } from "./tracking";
import { trackingIdentity } from "./visitor-tracking";

export function getTrackingSessionId(): string {
  return trackingIdentity()?.session_id ?? "";
}

export function trackOperatingEvent(typ: TrackingEventName, daten: TrackingPayload = {}): void {
  if (typeof window === "undefined") return;
  const sessionId = getTrackingSessionId();
  if (!sessionId) return;

  const body = JSON.stringify({
    typ,
    daten: {
      channel: "shop",
      session_id: sessionId,
      ...daten,
    },
  });

  try {
    if (navigator.sendBeacon) {
      const blob = new Blob([body], { type: "application/json" });
      navigator.sendBeacon("/api/crm/track", blob);
      return;
    }
  } catch {
    // Fetch fallback below.
  }

  fetch("/api/crm/track", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    keepalive: true,
  }).catch(() => {});
}
