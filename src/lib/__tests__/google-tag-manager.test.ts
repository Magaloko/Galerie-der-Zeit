// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from "vitest";
import { updateGoogleTagManager } from "../google-tag-manager";

beforeEach(() => {
  localStorage.clear(); document.head.innerHTML = ""; window.dataLayer = []; delete window.gtag;
  Object.defineProperty(document, "referrer", { configurable: true, value: "" });
  window.history.replaceState(null, "", "/katalog");
});
function consent() { localStorage.setItem("vm_cookie_consent", JSON.stringify({ analytics: true, version: 3, entschieden_am: "2026-11-20" })); }

it("makes no Google request before consent or while container activation is disabled", () => {
  updateGoogleTagManager(true); expect(document.querySelector("script")).toBeNull();
  consent(); updateGoogleTagManager(false); expect(document.querySelector("script")).toBeNull();
});
it("initializes the supplied container once with denied advertising consent before loading", () => {
  consent(); updateGoogleTagManager(true); updateGoogleTagManager(true);
  expect(document.querySelectorAll("script")).toHaveLength(1);
  expect((document.querySelector("script") as HTMLScriptElement).src).toBe("https://www.googletagmanager.com/gtm.js?id=GTM-KMGPBKCG");
  const commands = window.dataLayer!.map(value => Array.from(value as ArrayLike<unknown>));
  expect(commands[0]).toEqual(["consent", "default", { analytics_storage: "denied", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" }]);
  expect(window.dataLayer!.find(value => (value as { event?: string }).event === "gtm.js")).toMatchObject({ event: "gtm.js" });
});
it("does not load Google on private, Telegram, query-bearing or fragment-bearing URLs", () => {
  consent();
  for (const path of ["/admin", "/tg", "/tg/produkt/clock#tgWebAppData=secret", "/katalog?email=secret", "/katalog#secret"]) {
    window.history.replaceState(null, "", path); updateGoogleTagManager(true);
    expect(document.querySelector("script")).toBeNull();
  }
});
it("disables the known GA4 destination and updates consent when consent is withdrawn", () => {
  consent(); updateGoogleTagManager(true); localStorage.clear(); updateGoogleTagManager(true);
  expect(window["ga-disable-G-G5Z609J0FT"]).toBe(true);
  expect(Array.from(window.dataLayer!.at(-1) as ArrayLike<unknown>)).toEqual(["consent", "update", { analytics_storage: "denied", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" }]);
});
it("preserves only the referring origin when returning from a private document", () => {
  Object.defineProperty(document, "referrer", { configurable: true, value: "https://galerie.example/kunde/profil?token=SECRET#name" });
  consent(); updateGoogleTagManager(true);
  const commands = window.dataLayer!.map(value => Array.from(value as ArrayLike<unknown>));
  expect(commands).toContainEqual(["set", { page_referrer: "https://galerie.example" }]);
  expect(JSON.stringify(window.dataLayer)).not.toContain("SECRET");
});
it("leaves the tagged document before private URLs enter its history", async () => {
  vi.resetModules();
  const listeners = new Map<string, () => void>();
  const location = { href: "https://galerie.example/katalog", origin: "https://galerie.example", assign: vi.fn(), replace: vi.fn(), reload: vi.fn() };
  const pushState = vi.fn(); const replaceState = vi.fn();
  const browser = { location, history: { pushState, replaceState }, addEventListener: (name: string, handler: () => void) => listeners.set(name, handler), dataLayer: [] as unknown[], gtag: undefined };
  consent(); vi.stubGlobal("window", browser);
  try {
    const { updateGoogleTagManager: update } = await import("../google-tag-manager");
    update(true);
    browser.history.pushState(null, "", "/kunde/profil?token=SECRET");
    expect(location.assign).toHaveBeenCalledWith("https://galerie.example/kunde/profil?token=SECRET");
    expect(pushState).not.toHaveBeenCalled();
    expect(browser).toHaveProperty("ga-disable-G-G5Z609J0FT", true);
    location.href = "https://galerie.example/katalog#token=SECRET";
    listeners.get("hashchange")!();
    expect(location.reload).toHaveBeenCalledTimes(1);
  } finally { vi.unstubAllGlobals(); }
});
