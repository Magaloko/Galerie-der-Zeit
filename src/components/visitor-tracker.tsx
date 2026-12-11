"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { useCookieConsent } from "@/hooks/use-cookie-consent";
import { analyticsPath, hasAnalyticsConsent, trackingIdentity } from "@/lib/visitor-tracking";
import { updateGoogleTagManager } from "@/lib/google-tag-manager";

export function VisitorTracker({ googleEnabled = false }: { googleEnabled?: boolean }) {
  const pathname = usePathname();
  const { hydrated, analyticsErlaubt } = useCookieConsent();
  const last = useRef("");
  useEffect(() => {
    if (!hydrated) return;
    updateGoogleTagManager(googleEnabled);
    if (!analyticsErlaubt || !analyticsPath(pathname)) { last.current = ""; return; }
    const send = () => {
      const path = analyticsPath(pathname);
      if (!path || !hasAnalyticsConsent()) return;
      const initData = window.Telegram?.WebApp?.initData;
      const tg = path === "/tg" || path.startsWith("/tg/");
      // Wait for the SDK rather than attributing a Telegram visitor to a stale cookie.
      if (tg && !initData) return;
      const identity = trackingIdentity();
      if (!identity) return;
      const currentTelegram = path.startsWith("/tg") && initData ? new URLSearchParams(initData).get("hash") : "";
      const key = `${path}:${identity.session_id}:${currentTelegram}`;
      if (last.current === key) return;
      last.current = key;
      void fetch("/api/visits", {
        method: "POST", credentials: "same-origin", keepalive: true,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path, ...identity, source: document.referrer, ...(tg ? { initData } : {}) }),
      }).then(response => { if (!response.ok && last.current === key) last.current = ""; })
        .catch(() => { if (last.current === key) last.current = ""; });
    };
    send();
    window.addEventListener("gdt:tg-authenticated", send);
    return () => window.removeEventListener("gdt:tg-authenticated", send);
  }, [pathname, hydrated, analyticsErlaubt, googleEnabled]);
  return null;
}
