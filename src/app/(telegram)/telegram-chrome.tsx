"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { haptic } from "./tg/fx";

/* ──────────────────────────────────────────────────────────────────────────
 * TelegramChrome — zentrale native WebApp-Steuerung (einmal im Layout).
 *
 *  1. ready() + expand()  → Vollhöhe, kein halb-aufgeklappter Zustand
 *  2. disableVerticalSwipes() (v7.7+) → kein versehentliches Zuschwenken
 *     beim Scrollen in der Liste
 *  3. setHeaderColor/setBackgroundColor an die TG-Theme-Hintergrundfarbe →
 *     nahtloser Übergang Header ↔ Inhalt (passt sich Hell/Dunkel an)
 *  4. Nativer BackButton: auf Unterseiten anzeigen → router.back(); auf den
 *     Tab-Wurzeln ausblenden. Ein stabiler Handler, per Ref aktualisiert.
 *
 * Alles defensiv ge-guarded (älterer Client / Browser-Fallback = no-op).
 * ────────────────────────────────────────────────────────────────────────── */

interface TgWebApp {
  ready?: () => void;
  expand?: () => void;
  isVersionAtLeast?: (v: string) => boolean;
  disableVerticalSwipes?: () => void;
  setHeaderColor?: (c: string) => void;
  setBackgroundColor?: (c: string) => void;
  colorScheme?: "light" | "dark";
  viewportStableHeight?: number;
  onEvent?: (ev: string, cb: () => void) => void;
  offEvent?: (ev: string, cb: () => void) => void;
  showConfirm?: (message: string, callback: (accepted: boolean) => void) => void;
  BackButton?: { show: () => void; hide: () => void; onClick: (cb: () => void) => void; offClick: (cb: () => void) => void };
}

// Tab-Wurzeln: hier KEIN Back-Button (die Tab-Bar ist die Navigation).
const ROOTS = new Set<string>([
  "/tg",
  "/tg/instagram",
  "/tg/wunschliste",
  "/tg/cart",
  "/tg/kontakt",
  "/tg/profil",
  "/tg/admin",
  "/tg/admin/inbox",
  "/tg/admin/orders",
]);

function getWebApp(): TgWebApp | undefined {
  if (typeof window === "undefined") return undefined;
  return (window as unknown as { Telegram?: { WebApp?: TgWebApp } }).Telegram?.WebApp;
}

export function TelegramChrome() {
  const pathname = usePathname();
  const router = useRouter();
  const backHandler = useRef<() => void>(() => {});
  const pathnameRef = useRef(pathname);

  // ── Einmalige Initialisierung ───────────────────────────────────────────
  useEffect(() => {
    let tg: TgWebApp | undefined;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let retries = 0;
    let disposed = false;
    // ── Dark-/Light-Theme an <html data-tg-theme> spiegeln ────────────────
    // Telegram injiziert --tg-theme-*-Variablen, aber unsere markeneigenen
    // Tokens (--color-line/paper/ink…) sind hell verdrahtet. data-tg-theme
    // schaltet die Dark-Overrides in globals.css frei, damit helle Borders/
    // Flächen im Telegram-Dunkelmodus nicht „glühen".
    const applyTheme = () => {
      try {
        const scheme = getWebApp()?.colorScheme === "dark" ? "dark" : "light";
        document.documentElement.dataset.tgTheme = scheme;
      } catch {}
    };
    // ── Viewport-Höhe als CSS-Var (--tg-vh) ───────────────────────────────
    // dvh ist im Telegram-WebView unzuverlässig (TG-Chrome liegt außerhalb des
    // dvh-Modells). viewportStableHeight ist die echte nutzbare Höhe; bei
    // Tastatur/Expand ändert sie sich → wir tracken sie.
    const applyViewport = () => {
      try {
        const h = getWebApp()?.viewportStableHeight;
        if (typeof h === "number" && h > 0) {
          document.documentElement.style.setProperty("--tg-vh", `${h}px`);
        }
      } catch {}
    };
    // Stabilen Back-Handler genau einmal registrieren.
    const stable = () => backHandler.current();

    // Einzelne Telegram-WebViews stellen das SDK erst kurz nach der React-
    // Hydration bereit. Kurz erneut versuchen, statt den Dark-Mode nach einem
    // einzigen fehlgeschlagenen Zugriff dauerhaft aufzugeben.
    const initialize = () => {
      if (disposed) return;
      tg = getWebApp();
      if (!tg) {
        if (retries++ < 30) retryTimer = setTimeout(initialize, 100);
        return;
      }
      try { tg.ready?.(); } catch {}
      try { tg.expand?.(); } catch {}
      try {
        if (!tg.isVersionAtLeast || tg.isVersionAtLeast("7.7")) tg.disableVerticalSwipes?.();
      } catch {}
      try {
        if (!tg.isVersionAtLeast || tg.isVersionAtLeast("6.9")) {
          tg.setHeaderColor?.("bg_color");
          tg.setBackgroundColor?.("bg_color");
        }
      } catch {}
      applyTheme();
      applyViewport();
      try { tg.onEvent?.("themeChanged", applyTheme); } catch {}
      try { tg.onEvent?.("viewportChanged", applyViewport); } catch {}
      try { tg.BackButton?.onClick(stable); } catch {}
      try {
        if (ROOTS.has(pathnameRef.current)) tg.BackButton?.hide();
        else tg.BackButton?.show();
      } catch {}
    };

    // ── Keyboard-aware: fokussiertes Eingabefeld in Sicht scrollen ─────────
    // Öffnet sich (iOS) die Tastatur, schrumpft der Viewport, aber nichts
    // scrollt den Submit-Button nach oben. Wir scrollen das fokussierte Feld
    // nach kurzer Verzögerung (Keyboard-Animation) zentriert in den Blick.
    const onFocusIn = (e: FocusEvent) => {
      const el = e.target as HTMLElement | null;
      if (!el) return;
      if (el.tagName === "INPUT" || el.tagName === "TEXTAREA") {
        setTimeout(() => {
          try { el.scrollIntoView({ block: "center", behavior: "smooth" }); } catch {}
        }, 300);
      }
    };
    document.addEventListener("focusin", onFocusIn);
    initialize();

    return () => {
      disposed = true;
      if (retryTimer) clearTimeout(retryTimer);
      try { tg?.BackButton?.offClick(stable); } catch {}
      try { tg?.offEvent?.("themeChanged", applyTheme); } catch {}
      try { tg?.offEvent?.("viewportChanged", applyViewport); } catch {}
      document.removeEventListener("focusin", onFocusIn);
    };
  }, []);

  // ── BackButton pro Route zeigen/verstecken + Aktion setzen ───────────────
  useEffect(() => {
    pathnameRef.current = pathname;
    backHandler.current = () => {
      const leave = () => {
        haptic("light");
        router.back();
      };
      if (document.documentElement.dataset.editorDirty !== "true") {
        leave();
        return;
      }
      const message = "You have unsaved changes. Leave without saving?";
      const tg = getWebApp();
      if (tg?.showConfirm) {
        try {
          tg.showConfirm(message, accepted => { if (accepted) leave(); });
          return;
        } catch {}
      }
      if (window.confirm(message)) leave();
    };
    const tg = getWebApp();
    if (!tg?.BackButton) return;
    const isRoot = ROOTS.has(pathname);
    try {
      if (isRoot) tg.BackButton.hide();
      else tg.BackButton.show();
    } catch {}
  }, [pathname, router]);

  return null;
}
