// @vitest-environment jsdom
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
const { inventory, session, requestConnection, landing, spotlight } = vi.hoisted(() => ({ inventory: vi.fn(), session: vi.fn(), requestConnection: vi.fn(), landing: vi.fn(), spotlight: vi.fn() }));
vi.mock("@/lib/db/heros", () => ({ getSpotlightConfig: spotlight }));
vi.mock("@/lib/db/produkte-public", () => ({ startseitenProdukte: inventory }));
vi.mock("@/lib/db/landing-pages", () => ({ landingStartseite: landing }));
vi.mock("@/lib/auth/config", () => ({ auth: session }));
vi.mock("next/server", async importOriginal => ({ ...await importOriginal<typeof import("next/server")>(), connection: requestConnection }));
vi.mock("@/i18n", async importOriginal => ({ ...await importOriginal<typeof import("@/i18n")>(), getLocale: async () => "ru" }));
import HomePage from "@/app/page";
beforeEach(() => { session.mockResolvedValue(null); requestConnection.mockResolvedValue(undefined); inventory.mockReset(); landing.mockReset(); spotlight.mockReset(); spotlight.mockResolvedValue(null); });

it("shows the original logo hero before products with the saved admin configuration", async () => {
  inventory.mockResolvedValueOnce([]);
  spotlight.mockResolvedValueOnce({eyebrow:"Коллекция со своей историей",cta1_text:"В каталог",cta1_href:"/katalog",cta2_text:"Связаться",cta2_href:"/kontakt",logo_scale:85});
  const doc=new DOMParser().parseFromString(renderToStaticMarkup(await HomePage()),"text/html");
  const hero=doc.querySelector('main section');
  expect(hero?.querySelector('.hero-eyebrow-animated')?.getAttribute('aria-label')).toBe("Коллекция со своей историей");
  expect(hero?.querySelector('a[href="/katalog"]')?.textContent).toContain("В каталог");
  expect(hero?.querySelector('a[href="/kontakt"]')?.textContent).toContain("Связаться");
  expect(hero?.innerHTML).toContain('/images/galerie-logo.png');
  expect(hero?.innerHTML).toContain('/images/galerie-logo-red.png');
  expect(hero?.innerHTML).toContain('scale(0.85)');
  expect((hero?.compareDocumentPosition(doc.querySelector('#pieces h1')!) ?? 0) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it("keeps the default hero and useful navigation when its saved configuration fails", async () => {
  inventory.mockResolvedValueOnce([]);
  spotlight.mockRejectedValueOnce(new Error("Configuration unavailable"));
  const doc=new DOMParser().parseFromString(renderToStaticMarkup(await HomePage()),"text/html");
  expect(doc.querySelector('main section .hero-eyebrow-animated')?.getAttribute('aria-label')).toContain("Винтаж с историей.");
  expect(doc.querySelector('main section a[href="/katalog"]')).toBeTruthy();
  expect(doc.querySelector('a[href="#pieces"]')).toBeTruthy();
  expect(doc.querySelector('#pieces h1')?.textContent).toBe("Доступно сейчас.");
});

it("waits for the incoming request before rendering nonce-protected HTML", async () => {
  const request = Promise.withResolvers<void>();
  requestConnection.mockReturnValueOnce(request.promise);
  inventory.mockResolvedValueOnce([]);
  let rendered = false;
  const result = HomePage().then(page => { rendered = true; return page; });
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(rendered).toBe(false);
  request.resolve();
  await result;
});

it.each([[null,"/kunde/anmelden"],["customer","/kunde"],["affiliate","/affiliate"],["admin","/admin"],["superadmin","/admin"]])("keeps account navigation usable for %s", async (role, href) => {
  session.mockResolvedValueOnce(role ? {user:{role}} : null);
  inventory.mockResolvedValueOnce([]);
  const doc = new DOMParser().parseFromString(renderToStaticMarkup(await HomePage()),"text/html");
  expect(doc.querySelector(`nav a[href="${href}"]`)).toBeTruthy();
});

it("renders a useful discovery page when the catalogue service fails", async () => {
  inventory.mockRejectedValueOnce(new Error("Database unavailable"));
  const html = renderToStaticMarkup(await HomePage());
  const doc = new DOMParser().parseFromString(html,"text/html");
  expect(doc.querySelector('[role="status"]')?.textContent).toMatch(/загрузить/i);
  expect(doc.querySelector('a[href="/kontakt"]')).toBeTruthy();
  expect(doc.querySelector('button[data-cookie-settings]')).toBeTruthy();
});

it("renders inventory without reading a competing home landing override", async () => {
  landing.mockResolvedValueOnce({ blocks: [{ type: "text", text: {ru:"Competing landing"} }] });
  inventory.mockResolvedValueOnce([]);
  const doc = new DOMParser().parseFromString(renderToStaticMarkup(await HomePage()),"text/html");
  expect(doc.querySelector("h1")?.textContent).toBe("Доступно сейчас.");
  expect(doc.querySelector('[role="status"]')?.textContent).toMatch(/подборк/i);
  expect(landing).not.toHaveBeenCalled();
  expect(doc.body.textContent).not.toContain("Competing landing");
});
