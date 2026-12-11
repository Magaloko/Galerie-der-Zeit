// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useCookieConsent } from "@/hooks/use-cookie-consent";
import { VisitorTracker } from "@/components/visitor-tracker";
import { ANALYTICS_CONSENT_VERSION, SESSION_KEY, VISITOR_KEY } from "@/lib/visitor-tracking";

const route = vi.hoisted(() => ({ pathname: "/katalog" }));
vi.mock("next/navigation", () => ({ usePathname: () => route.pathname }));
const request = vi.fn().mockResolvedValue({ ok: true });
function Harness() {
  const c = useCookieConsent();
  return <><button onClick={c.akzeptiereAlle}>Accept</button><button onClick={c.akzeptiereNurNotwendig}>Decline</button><VisitorTracker /></>;
}
const visits = () => request.mock.calls.filter(([url]) => url === "/api/visits");
beforeEach(() => {
  request.mockClear(); localStorage.clear(); route.pathname = "/katalog";
  document.cookie = "vm_consent_analytics=; max-age=0; path=/";
  vi.stubGlobal("fetch", request); delete window.Telegram;
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("records only after a current consent choice and stops after withdrawal", async () => {
  const view = render(<Harness />);
  await act(async () => {});
  expect(visits()).toHaveLength(0);
  fireEvent.click(screen.getByText("Accept"));
  await waitFor(() => expect(visits()).toHaveLength(1));
  expect(document.cookie).toContain("vm_consent_analytics=1");
  expect(JSON.parse(visits()[0][1].body)).toMatchObject({ path: "/katalog" });
  fireEvent.click(screen.getByText("Decline"));
  expect(document.cookie).toContain("vm_consent_analytics=0");
  expect(localStorage.getItem(VISITOR_KEY)).toBeNull(); expect(localStorage.getItem(SESSION_KEY)).toBeNull();
  route.pathname = "/about"; view.rerender(<Harness />);
  await act(async () => {}); expect(visits()).toHaveLength(1);
});

it("respects another tab's withdrawal and excludes private pages", async () => {
  const view = render(<Harness />); fireEvent.click(screen.getByText("Accept"));
  await waitFor(() => expect(visits()).toHaveLength(1));
  route.pathname = "/admin/statistiken"; view.rerender(<Harness />);
  await act(async () => {}); expect(visits()).toHaveLength(1);
  await act(async () => {
    localStorage.setItem("vm_cookie_consent", JSON.stringify({ analytics: false, version: ANALYTICS_CONSENT_VERSION, entschieden_am: "2026-11-20" }));
    window.dispatchEvent(new StorageEvent("storage", { key: "vm_cookie_consent" }));
  });
  route.pathname = "/katalog"; view.rerender(<Harness />);
  await act(async () => {}); expect(visits()).toHaveLength(1);
  expect(document.cookie).toContain("vm_consent_analytics=0");
});

it("waits for the Telegram SDK and separates two verified account payloads on the same page", async () => {
  route.pathname = "/tg"; render(<Harness />); fireEvent.click(screen.getByText("Accept"));
  await act(async () => {}); expect(visits()).toHaveLength(0);
  await act(async () => {
    Object.defineProperty(window, "Telegram", { configurable: true, writable: true, value: { WebApp: { initData: "user=first&hash=signature-a" } } });
    window.dispatchEvent(new Event("gdt:tg-authenticated"));
  });
  await waitFor(() => expect(visits()).toHaveLength(1));
  await act(async () => {
    window.Telegram!.WebApp!.initData = "user=second&hash=signature-b";
    window.dispatchEvent(new Event("gdt:tg-authenticated"));
  });
  expect(visits()).toHaveLength(2);
  expect(JSON.parse(visits()[1][1].body).initData).toContain("signature-b");
});
