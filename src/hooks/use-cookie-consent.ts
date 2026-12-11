"use client";

import { useState, useEffect, useCallback } from "react";
import { KZ_PRIVACY_POLICY_VERSION } from "@/lib/privacy/policy";
import { ANALYTICS_CONSENT_VERSION, clearTrackingIdentity } from "@/lib/visitor-tracking";

export interface CookieConsent {
  notwendig:  true;         // immer true
  affiliate:  boolean;
  analytics:  boolean;
  external_media: boolean;
  /** ISO-Zeitstempel der letzten Entscheidung */
  entschieden_am?: string;
  version: number;          // erhöht sich bei AGB-Änderung → erneute Abfrage
}

const STORAGE_KEY    = "vm_cookie_consent";
const CURRENT_VERSION = ANALYTICS_CONSENT_VERSION;
const VISITOR_KEY = "gdt_privacy_evidence_id";

const DEFAULT: CookieConsent = {
  notwendig:  true,
  affiliate:  false,
  analytics:  false,
  external_media: false,
  version:    CURRENT_VERSION,
};

function syncAnalyticsCookie(consent: CookieConsent | null) {
  const allowed = consent?.version === CURRENT_VERSION && consent.analytics === true && !!consent.entschieden_am;
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `vm_consent_analytics=${allowed ? "1" : "0"}; max-age=31536000; path=/; SameSite=Lax${secure}`;
  if (!allowed) clearTrackingIdentity();
}

function laden(): CookieConsent | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CookieConsent;
    // Veraltete Version → neu fragen
    if (parsed.version !== CURRENT_VERSION) return null;
    return parsed;
  } catch {
    return null;
  }
}

function speichern(consent: CookieConsent) {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(consent));
  syncAnalyticsCookie(consent);

  // Server-lesbarer Marker-Cookie (non-HttpOnly): wird vom Proxy / /r/[code]
  // gelesen, um zu prüfen, ob Affiliate-Tracking erlaubt ist.
  const maxAge = 365 * 24 * 60 * 60;
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `vm_consent_aff=${consent.affiliate ? "1" : "0"}; max-age=${maxAge}; path=/; SameSite=Lax${secure}`;

  let evidenceId = localStorage.getItem(VISITOR_KEY);
  if (!evidenceId) {
    evidenceId = crypto.randomUUID();
    localStorage.setItem(VISITOR_KEY, evidenceId);
  }
  void fetch("/api/privacy/consent", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      decision_id: crypto.randomUUID(),
      evidence_id: evidenceId,
      policy_version: KZ_PRIVACY_POLICY_VERSION,
      preferences: {
        affiliate: consent.affiliate,
        analytics: consent.analytics,
        external_media: consent.external_media,
      },
    }),
  }).catch(() => {});

  // Custom-Event für andere Tabs/Components
  window.dispatchEvent(new CustomEvent("vm-cookie-consent-changed", { detail: consent }));
}

export function useCookieConsent() {
  const [consent, setConsent] = useState<CookieConsent | null>(null);
  const [hydrated, setHydrated] = useState(false);

  // Initial laden + auf Changes hören
  useEffect(() => {
    const initial = laden();
    syncAnalyticsCookie(initial);
    setConsent(initial);
    setHydrated(true);

    const handler = (e: Event) => {
      setConsent((e as CustomEvent<CookieConsent>).detail);
    };
    window.addEventListener("vm-cookie-consent-changed", handler);
    const storageHandler = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY && event.key !== null) return;
      const current = laden();
      syncAnalyticsCookie(current);
      setConsent(current);
    };
    window.addEventListener("storage", storageHandler);
    return () => {
      window.removeEventListener("vm-cookie-consent-changed", handler);
      window.removeEventListener("storage", storageHandler);
    };
  }, []);

  const akzeptiereAlle = useCallback(() => {
    const c: CookieConsent = {
      notwendig:     true,
      affiliate:     true,
      analytics:     true,
      external_media: true,
      entschieden_am: new Date().toISOString(),
      version:       CURRENT_VERSION,
    };
    speichern(c);
    setConsent(c);
  }, []);

  const akzeptiereNurNotwendig = useCallback(() => {
    const c: CookieConsent = {
      ...DEFAULT,
      entschieden_am: new Date().toISOString(),
    };
    speichern(c);
    setConsent(c);
  }, []);

  const aktualisiere = useCallback((patches: Partial<Pick<CookieConsent, "affiliate" | "analytics" | "external_media">>) => {
    const c: CookieConsent = {
      ...DEFAULT,
      ...consent,
      ...patches,
      entschieden_am: new Date().toISOString(),
      version:       CURRENT_VERSION,
    };
    speichern(c);
    setConsent(c);
  }, [consent]);

  const widerruf = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    syncAnalyticsCookie(null);
    setConsent(null);
    window.dispatchEvent(new CustomEvent("vm-cookie-consent-changed", { detail: null }));
  }, []);

  return {
    consent,
    hydrated,
    hatEntschieden:        !!consent?.entschieden_am,
    affiliateErlaubt:      !!consent?.affiliate,
    analyticsErlaubt:      !!consent?.analytics,
    externalMediaErlaubt:  !!consent?.external_media,
    akzeptiereAlle,
    akzeptiereNurNotwendig,
    aktualisiere,
    widerruf,
  };
}
