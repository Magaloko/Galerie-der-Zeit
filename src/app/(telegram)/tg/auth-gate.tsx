"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { activateTelegramCart } from "@/lib/cart-surface";

/* ──────────────────────────────────────────────────────────────────────────
 * TelegramAuthGate + useTgIdentity hook
 *
 * Verantwortlichkeiten:
 *  1. Erkennt window.Telegram.WebApp + initData
 *  2. POSTet zu /api/telegram/auth → Session-Cookie wird gesetzt
 *  3. Liefert die aufgelöste Rolle (admin / customer / guest) via React-
 *     Context an children — die können dann rollenspezifisch rendern
 *  4. Renderfehler-Zustände: Timeout, HTTP-Fehler, „kein Telegram"
 *
 * 15-Sek-Timeout + Retry-Button + Konsolen-Logging für Telegram-Desktop-
 * DevTools-Debug.
 * ────────────────────────────────────────────────────────────────────────── */

declare global {
  interface Window {
    Telegram?: {
      WebApp?: {
        initData:       string;
        initDataUnsafe: { user?: { id: number; first_name?: string; username?: string } };
        /** Bot-API-Version des Clients, z.B. "6.9". */
        version:        string;
        /** Nativer Versions-Check (ab 6.7). */
        isVersionAtLeast?(v: string): boolean;
        ready():        void;
        expand():       void;
        themeParams:    Record<string, string>;
        colorScheme:    "light" | "dark";
        BackButton: { show(): void; hide(): void; onClick(cb: () => void): void };
        MainButton: { setText(t: string): void; show(): void; hide(): void; onClick(cb: () => void): void; offClick(cb: () => void): void };
      };
    };
  }
}

const AUTH_TIMEOUT_MS = 15_000;

export type TgRole = "admin" | "customer" | "guest";

export interface TgIdentity {
  role: TgRole;
  name: string | null;
  email: string | null;
}

const TgIdentityContext = createContext<TgIdentity | null>(null);
const TelegramBotLinkContext = createContext<string | null>(null);

export function TelegramBotLinkProvider({ botUrl, children }: { botUrl: string | null; children: React.ReactNode }) {
  return <TelegramBotLinkContext.Provider value={botUrl}>{children}</TelegramBotLinkContext.Provider>;
}

export function useTgIdentity(): TgIdentity {
  return useContext(TgIdentityContext) ?? { role: "guest", name: null, email: null };
}

type State =
  | { kind: "init" }
  | { kind: "no-telegram" }
  | { kind: "authing" }
  | { kind: "auth-error"; msg: string; status?: number; detail?: string }
  | { kind: "ready"; identity: TgIdentity };

export function TelegramAuthGate({
  children,
  optional = false,
  browserHref = "/katalog",
  browserLabel = "Open catalog on website",
}: { children: React.ReactNode; optional?: boolean; browserHref?: string; browserLabel?: string }) {
  const [state, setState]     = useState<State>({ kind: "init" });
  const [attempt, setAttempt] = useState(0);
  const router = useRouter();
  const botUrl = useContext(TelegramBotLinkContext);

  const runAuth = useCallback(async () => {
    const tg = window.Telegram?.WebApp;
    if (!tg || !tg.initData) {
      console.warn("[TgAuth] no Telegram.WebApp.initData", {
        hasTelegram: !!window.Telegram,
        hasWebApp:   !!tg,
        initDataLen: tg?.initData?.length ?? 0,
      });
      setState({ kind: "no-telegram" });
      return;
    }

    tg.ready();
    tg.expand();

    setState({ kind: "authing" });
    console.log("[TgAuth] sending auth POST", {
      initDataLen: tg.initData.length,
      user:        tg.initDataUnsafe?.user,
    });

    const abortCtl = new AbortController();
    const timeout  = setTimeout(() => abortCtl.abort(), AUTH_TIMEOUT_MS);

    try {
      const r = await fetch("/api/telegram/auth", {
        method:      "POST",
        headers:     { "Content-Type": "application/json" },
        body:        JSON.stringify({ initData: tg.initData }),
        credentials: "include",
        signal:      abortCtl.signal,
      });
      clearTimeout(timeout);

      console.log("[TgAuth] response", { status: r.status, ok: r.ok });

      if (!r.ok) {
        let detail = "";
        try { const j = await r.json(); detail = j?.error ?? ""; }
        catch { /* not JSON */ }
        setState({
          kind:   "auth-error",
          msg:    detail || `Server returned HTTP ${r.status}`,
          status: r.status,
          detail,
        });
        return;
      }

      const j = await r.json() as {
        telegramId?: number;
        role?: TgRole;
        user?: { vorname?: string | null; name?: string | null; email?: string };
        customer?: { vorname?: string | null; email?: string }; // backwards-compat
      };

      const role:  TgRole = j.role ?? (j.customer ? "customer" : "guest");
      const name:  string | null = j.user?.vorname ?? j.user?.name ?? j.customer?.vorname ?? null;
      const email: string | null = j.user?.email ?? j.customer?.email ?? null;
      if (j.telegramId != null) activateTelegramCart(j.telegramId);

      setState({
        kind:     "ready",
        identity: { role, name, email },
      });
      window.dispatchEvent(new Event("gdt:tg-authenticated"));

      // Server Components lesen das gerade gesetzte HttpOnly-Cookie erst bei
      // einem neuen RSC-Request. Das ist besonders für direkte Deep Links wie
      // /tg/admin und /tg/orders nötig. Pro initData genau einmal refreshen,
      // damit ein remountender AuthGate keine Refresh-Schleife erzeugt.
      try {
        const params = new URLSearchParams(tg.initData);
        const fingerprint = `${params.get("auth_date") ?? "0"}:${tg.initDataUnsafe?.user?.id ?? "guest"}`;
        const storageKey = "gdt:tg-auth-refresh";
        if (window.sessionStorage.getItem(storageKey) !== fingerprint) {
          window.sessionStorage.setItem(storageKey, fingerprint);
          router.refresh();
        }
      } catch {
        // Privacy-Modi können sessionStorage blockieren. Auth bleibt gültig;
        // ein manueller Reload genügt dann als Fallback.
      }
    } catch (err) {
      clearTimeout(timeout);
      const msg     = err instanceof Error ? err.message : String(err);
      const isAbort = err instanceof Error && err.name === "AbortError";
      console.error("[TgAuth] fetch error", err);
      setState({
        kind:   "auth-error",
        msg:    isAbort
          ? `Server did not respond within ${AUTH_TIMEOUT_MS / 1000} sec.`
          : msg,
        detail: isAbort ? "timeout" : "network",
      });
    }
  }, [router]);

  useEffect(() => { runAuth(); }, [runAuth, attempt]);

  // Öffentliche Mini-App-Seiten (Katalog, Journal, Лента, Produkt, Kontakt):
  // niemals blockieren — sofort für jeden Besucher per Direktlink öffnen,
  // während Telegram-WebApp-Init still im Hintergrund mitläuft.
  if (optional) {
    const identity: TgIdentity = state.kind === "ready"
      ? state.identity
      : { role: "guest", name: null, email: null };
    return (
      <TgIdentityContext.Provider value={identity}>
        {children}
      </TgIdentityContext.Provider>
    );
  }

  if (state.kind === "init" || state.kind === "authing") {
    return (
      <div className="min-h-[50dvh] flex flex-col items-center justify-center gap-3 p-8">
        <Spinner />
        <p
          className="text-[11px] uppercase font-medium"
          style={{ letterSpacing: "0.22em", color: "var(--color-ink-mute)" }}
        >
          Connecting…
        </p>
      </div>
    );
  }

  if (state.kind === "no-telegram") {
    return (
      <div className="min-h-[60dvh] flex flex-col items-center justify-center p-8 text-center gap-4">
        <h1 className="text-2xl text-[var(--tg-app-text)]">Open in Telegram</h1>
        <p className="max-w-xs text-sm">Your profile, saved pieces, and order history are available in Telegram.</p>
        <div className="flex flex-col items-center gap-2">
          {botUrl && <a className="inline-flex min-h-11 items-center gap-2 px-4 font-semibold underline" href={botUrl}>Open Bot in Telegram</a>}
          <a className="inline-flex min-h-11 items-center gap-2 px-4 underline" href={browserHref}>{browserLabel}</a>
        </div>
      </div>
    );
  }

  if (state.kind === "auth-error") {
    return (
      <div className="min-h-[50dvh] flex flex-col items-center justify-center p-8 text-center gap-3">
        <p
          className="text-[11px] uppercase font-medium"
          style={{ letterSpacing: "0.22em", color: "var(--color-coral-deep, #A53E26)" }}
        >
          ✕ Authorization Error
        </p>
        <p
          className="text-sm max-w-xs"
          style={{ color: "var(--color-ink-soft)" }}
        >
          {state.msg}
        </p>
        {state.status && (
          <p
            className="font-mono text-[10px]"
            style={{ color: "var(--color-ink-mute)" }}
          >
            HTTP {state.status} {state.detail ? `· ${state.detail}` : ""}
          </p>
        )}
        <button
          type="button"
          onClick={() => setAttempt(n => n + 1)}
          className="mt-4 px-5 py-2 text-[11px] uppercase font-medium"
          style={{
            letterSpacing: "0.22em",
            background:    "var(--color-coral)",
            color:         "#fff",
            touchAction:   "manipulation",
          }}
        >
          Try Again
        </button>
        <div className="flex flex-col items-center">
          {botUrl && <a className="inline-flex min-h-11 items-center underline" href={botUrl}>Back to Bot</a>}
          <a className="inline-flex min-h-11 items-center underline" href={browserHref}>{browserLabel}</a>
        </div>
      </div>
    );
  }

  return (
    <TgIdentityContext.Provider value={state.identity}>
      {children}
    </TgIdentityContext.Provider>
  );
}

function Spinner() {
  return (
    <div
      aria-hidden
      className="w-6 h-6"
      style={{
        border:       "2px solid var(--color-line)",
        borderTop:    "2px solid var(--color-coral)",
        borderRadius: "50%",
        animation:    "tg-spin 0.8s linear infinite",
      }}
    >
      <style>{`@keyframes tg-spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
