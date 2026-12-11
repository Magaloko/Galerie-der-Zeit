import { analyticsPath, hasAnalyticsConsent } from "./visitor-tracking";

export const GTM_ID = "GTM-KMGPBKCG";
export const GA_ID = "G-G5Z609J0FT";
const SCRIPT_ID = "gdt-google-tag-manager";
let navigationGuardInstalled = false;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    "ga-disable-G-G5Z609J0FT"?: boolean;
  }
}

export function googleAnalyticsPage(href = window.location.href): boolean {
  const url = new URL(href, window.location.href);
  const path = analyticsPath(url.pathname);
  // Telegram URLs may contain signed initData and personal information in their
  // fragment. Its analytics stays in our CRM, outside this third-party container.
  // Unknown query parameters can carry email/login/payment tokens as well.
  return url.origin === window.location.origin && !!path && !path.startsWith("/tg") && !url.search && !url.hash;
}

function setGooglePermission(allowed: boolean) {
  window["ga-disable-G-G5Z609J0FT"] = !allowed;
  if (document.getElementById(SCRIPT_ID)) {
    window.gtag?.("consent", "update", { analytics_storage: allowed ? "granted" : "denied", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });
  }
}

function guardNavigation() {
  if (navigationGuardInstalled) return;
  navigationGuardInstalled = true;
  // Enhanced measurement remembers private history URLs as the next public
  // page's referrer, even while GA is disabled. Leave the tagged document before
  // entering such URLs so they never enter Google's history state.
  for (const method of ["pushState", "replaceState"] as const) {
    const original = window.history[method];
    window.history[method] = function (data: unknown, unused: string, url?: string | URL | null) {
      const allowed = hasAnalyticsConsent() && googleAnalyticsPage(url?.toString() ?? window.location.href);
      if (!allowed) setGooglePermission(false);
      if (!allowed && document.getElementById(SCRIPT_ID) && url != null) {
        const destination = new URL(url.toString(), window.location.href);
        if (destination.origin === window.location.origin && !googleAnalyticsPage(destination.href)) {
          if (method === "replaceState") window.location.replace(destination.href);
          else window.location.assign(destination.href);
          return;
        }
      }
      const result = original.call(this, data, unused, url);
      if (allowed) setGooglePermission(true);
      return result;
    };
  }
  const afterNavigation = () => {
    const allowed = hasAnalyticsConsent() && googleAnalyticsPage();
    setGooglePermission(allowed);
    if (!googleAnalyticsPage() && document.getElementById(SCRIPT_ID)) window.location.reload();
  };
  window.addEventListener("popstate", afterNavigation);
  window.addEventListener("hashchange", afterNavigation);
}

export function updateGoogleTagManager(enabled: boolean): void {
  if (!enabled || !hasAnalyticsConsent() || !googleAnalyticsPage()) {
    setGooglePermission(false);
    return;
  }
  setGooglePermission(true);
  if (document.getElementById(SCRIPT_ID)) {
    return;
  }
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer!.push(arguments); };
  // Consent must precede container initialization. Advertising consent is never
  // inferred from consent to anonymous audience statistics.
  window.gtag("consent", "default", { analytics_storage: "denied", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });
  window.gtag("set", { ads_data_redaction: true, url_passthrough: false, allow_google_signals: false, allow_ad_personalization_signals: false });
  // A full navigation back from an untagged private document can still carry
  // its URL in document.referrer. Preserve only the referring origin.
  let referrer = window.location.origin;
  try { if (document.referrer) referrer = new URL(document.referrer).origin; } catch { /* Invalid referrer remains self-origin. */ }
  window.gtag("set", { page_referrer: referrer });
  window.gtag("consent", "update", { analytics_storage: "granted", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });
  window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
  const script = document.createElement("script");
  script.id = SCRIPT_ID;
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtm.js?id=${GTM_ID}`;
  const nonce = document.querySelector<HTMLScriptElement>("script[nonce]")?.nonce;
  if (nonce) script.nonce = nonce;
  script.onerror = () => script.remove();
  guardNavigation();
  document.head.appendChild(script);
}
