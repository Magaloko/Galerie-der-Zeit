// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const trackMock = vi.fn();

vi.mock("@/lib/tracking-client", () => ({
  trackOperatingEvent: (...args: unknown[]) => trackMock(...args),
}));

vi.mock("@/hooks/use-wunschliste", () => ({
  useWunschliste: () => ({
    toggle: vi.fn(),
    istGemerkt: () => false,
  }),
}));

vi.mock("@/components/produkte/product-order-actions", () => ({
  ProductOrderActions: () => <div data-testid="order-actions" />,
}));

import { ProductTrustBlock } from "@/components/produkte/product-trust-block";
import { MobileProductContact } from "@/components/produkte/mobile-product-contact";
import { ProduktDetailSidebar } from "@/components/produkte/produkt-detail-sidebar";

afterEach(cleanup);
beforeEach(() => {
  vi.clearAllMocks();
});

describe("ProductTrustBlock", () => {
  it("renders all three authenticity, packaging, and media trust assurances", () => {
    render(<ProductTrustBlock />);

    expect(screen.getByRole("list", { name: "Гарантии и упаковка" })).toBeTruthy();
    expect(screen.getByText("Подлинность и личный отбор")).toBeTruthy();
    expect(screen.getByText("Бережная многослойная упаковка")).toBeTruthy();
    expect(screen.getByText("Фото и видео по запросу")).toBeTruthy();
  });
});

describe("MobileProductContact", () => {
  it("renders WhatsApp, Telegram, and contact form CTAs and tracks clicks", () => {
    render(
      <MobileProductContact
        produktId="prod-1"
        slug="limoges-cup"
        name="Кофейная пара Limoges"
        preis={45000}
        waehrung="KZT"
        whatsappUrl="https://wa.me/77001234567?text=Hi"
        telegramUrl="https://t.me/galeriederzeit"
      />,
    );

    const waLink = screen.getByRole("link", { name: /Написать в WhatsApp/i });
    const tgLink = screen.getByRole("link", { name: /Написать в Telegram/i });
    const formLink = screen.getByRole("link", { name: "Задать вопрос о товаре" });

    expect(waLink.getAttribute("href")).toBe("https://wa.me/77001234567?text=Hi");
    expect(waLink.getAttribute("rel")).toBe("noopener noreferrer");
    expect(tgLink.getAttribute("href")).toBe("https://t.me/galeriederzeit");
    expect(formLink.getAttribute("href")).toContain("/kontakt?produkt=prod-1");

    fireEvent.click(waLink);
    expect(trackMock).toHaveBeenCalledWith("product_contact_clicked", {
      product_id: "prod-1",
      source: "whatsapp-mobile",
      value: 4500000,
      currency: "KZT",
    });

    fireEvent.click(tgLink);
    expect(trackMock).toHaveBeenCalledWith("product_contact_clicked", {
      product_id: "prod-1",
      source: "telegram-mobile",
      value: 4500000,
      currency: "KZT",
    });
  });

  it("omits messenger links gracefully when neither channel is configured", () => {
    render(
      <MobileProductContact
        produktId="prod-2"
        slug="vase"
        name="Ваза"
        preis={12000}
        waehrung="KZT"
        whatsappUrl={null}
        telegramUrl={null}
      />,
    );

    expect(screen.queryByRole("link", { name: /WhatsApp/i })).toBeNull();
    expect(screen.queryByRole("link", { name: /Telegram/i })).toBeNull();
    expect(screen.getByRole("link", { name: "Задать вопрос о товаре" })).toBeTruthy();
  });
});

describe("ProduktDetailSidebar trust integration", () => {
  it("renders the trust and packaging block alongside delivery info", () => {
    render(
      <ProduktDetailSidebar
        produkt={{
          id: "prod-1",
          slug: "limoges-cup",
          name: "Кофейная пара Limoges",
          preis: 45000,
          originalpreis: null,
          waehrung: "KZT",
          verkauft: false,
          lagerbestand: 1,
          hauptbildUrl: null,
          versandstandort: "almaty",
        }}
        kontakt={{
          whatsappUrl: "https://wa.me/77001234567",
          telegramUrl: "https://t.me/galeriederzeit",
          instagramUrl: null,
          email: null,
          telefon: null,
        }}
      />,
    );

    expect(screen.getByText("Доставка в Казахстан")).toBeTruthy();
    expect(screen.getByText("Бережная многослойная упаковка")).toBeTruthy();
  });
});
