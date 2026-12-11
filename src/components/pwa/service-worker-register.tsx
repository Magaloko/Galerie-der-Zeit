"use client";

import { useEffect } from "react";

/* ──────────────────────────────────────────────────────────────────────────
 * ServiceWorkerRegister — registriert /sw.js (PWA-Installierbarkeit + Offline).
 *
 * - Nur im Browser, nur wenn serviceWorker unterstützt wird.
 * - NICHT in der Telegram-WebView (dort ist die Mini-App selbst „die App";
 *   ein SW bringt nichts und könnte Telegram-Routing stören).
 * - Rendert nichts.
 * ────────────────────────────────────────────────────────────────────────── */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator)) return;
    // Telegram-WebView erkennen → dort NICHT registrieren.
    const inTelegram = Boolean((window as unknown as { Telegram?: { WebApp?: { initData?: string } } }).Telegram?.WebApp?.initData);
    if (inTelegram) return;

    const serviceWorker = navigator.serviceWorker;
    // The first claim already controls fresh HTML. Reloading it can discard
    // selected photos while their sequential upload is still running.
    let hadController = Boolean(serviceWorker.controller);
    let reloaded = false;
    const onControllerChange = () => {
      if (!hadController) { hadController = true; return; }
      if (reloaded) return;
      // Keep product edits and upload queues intact during later PWA updates.
      // The worker already fetches HTML navigations from the network.
      if (/^\/(?:app|admin)\/produkte(?:\/|$)/.test(window.location.pathname)) return;
      reloaded = true;
      window.location.reload();
    };
    serviceWorker.addEventListener("controllerchange", onControllerChange);

    const register = () => {
      serviceWorker
        .register("/sw.js")
        .then((reg) => { reg.update().catch(() => {}); })   // sofort auf Updates prüfen
        .catch(() => {/* still — PWA ist optional */});
    };
    // Nach Load registrieren, damit der erste Paint nicht konkurriert.
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
    return () => {
      serviceWorker.removeEventListener("controllerchange", onControllerChange);
      window.removeEventListener("load", register);
    };
  }, []);

  return null;
}
