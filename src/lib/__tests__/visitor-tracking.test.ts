// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { analyticsPath, hasAnalyticsConsent, trackingIdentity } from "../visitor-tracking";

beforeEach(() => { localStorage.clear(); vi.useRealTimers(); });

describe("visitor privacy and session boundaries", () => {
  it("accepts public pages and rejects account, admin, payment and malformed paths", () => {
    expect(analyticsPath("/katalog/antique-clock?email=secret#token")).toBe("/katalog/antique-clock");
    expect(analyticsPath("/tg/produkt/clock")).toBe("/tg/produkt/clock");
    for (const path of ["/admin", "/app/statistiken", "/tg/admin", "/tg/profil", "/tg/orders", "/checkout", "/kunde", "//evil.test/katalog", "/katalog/%2e%2e/admin", "/tg/settings", "/api/health", "/unknown"]) {
      expect(analyticsPath(path)).toBeNull();
    }
  });

  it("requires a current affirmative analytics decision", () => {
    expect(hasAnalyticsConsent()).toBe(false);
    for (const value of [{ analytics: true }, { analytics: true, version: 2, entschieden_am: "2026-11-20" }, { analytics: false, version: 3, entschieden_am: "2026-11-20" }]) {
      localStorage.setItem("vm_cookie_consent", JSON.stringify(value));
      expect(hasAnalyticsConsent()).toBe(false);
    }
    localStorage.setItem("vm_cookie_consent", JSON.stringify({ analytics: true, version: 3, entschieden_am: "2026-11-20" }));
    expect(hasAnalyticsConsent()).toBe(true);
  });

  it("does not create tracking storage before consent", () => {
    expect(trackingIdentity()).toBeNull();
    expect(localStorage.length).toBe(0);
  });

  it("retains the visitor but starts a new session after 30 minutes idle", () => {
    vi.useFakeTimers();
    localStorage.setItem("vm_cookie_consent", JSON.stringify({ analytics: true, version: 3, entschieden_am: "2026-11-20" }));
    const first = trackingIdentity()!;
    vi.advanceTimersByTime(29 * 60_000);
    expect(trackingIdentity()).toEqual(first);
    vi.advanceTimersByTime(30 * 60_000);
    const next = trackingIdentity()!;
    expect(next.visitor_id).toBe(first.visitor_id);
    expect(next.session_id).not.toBe(first.session_id);
  });
});
