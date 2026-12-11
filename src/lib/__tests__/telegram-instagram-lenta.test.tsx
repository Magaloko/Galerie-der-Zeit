// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { MiniAppTabBar } from "@/app/(telegram)/tg/tab-bar";
import { InstagramArchiveClient } from "@/app/(telegram)/tg/instagram/instagram-archive-client";

const { navigation, push } = vi.hoisted(() => ({
  navigation: { pathname: "/tg/instagram" },
  push: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => navigation.pathname,
  useRouter: () => ({ push }),
}));
vi.mock("@/lib/cart", () => ({
  useCart: (selector: (state: { items: never[] }) => unknown) => selector({ items: [] }),
}));
vi.mock("@/app/(telegram)/tg/fx", () => ({ haptic: vi.fn() }));

beforeEach(() => {
  vi.clearAllMocks();
  navigation.pathname = "/tg/instagram";
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ role: "guest", vip: false }) }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("MiniAppTabBar with Лента tab", () => {
  it("shows 5 tabs in shop mode with Лента linking to /tg/instagram", () => {
    render(<MiniAppTabBar kaufenAktiv={true} />);
    const links = screen.getAllByRole("link");
    expect(links.map(l => l.textContent)).toEqual(["Каталог", "Лента", "Избранное", "Корзина", "Профиль"]);
    expect(links[1]).toHaveAttribute("href", "/tg/instagram");
    expect(links[1]).toHaveAttribute("aria-current", "page");
  });

  it("shows 5 tabs in schaufenster mode with Лента and Связаться", () => {
    render(<MiniAppTabBar kaufenAktiv={false} />);
    const links = screen.getAllByRole("link");
    expect(links.map(l => l.textContent)).toEqual(["Каталог", "Лента", "Избранное", "Связаться", "Профиль"]);
    expect(links[1]).toHaveAttribute("href", "/tg/instagram");
  });

  it("shows 5 tabs for admin including Лента linking to /tg/instagram", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ role: "admin", vip: false }) }));
    render(<MiniAppTabBar kaufenAktiv={true} />);
    await waitFor(() => {
      expect(screen.getAllByRole("link").map(l => l.textContent)).toEqual(["Админ", "Сообщения", "Заказы", "Каталог", "Лента"]);
    });
    expect(screen.getByRole("link", { name: "Лента" })).toHaveAttribute("href", "/tg/instagram");
  });
});

describe("InstagramArchiveClient (Лента)", () => {
  const samplePosts = [
    {
      id: "p1",
      permalink: "https://www.instagram.com/reel/REEL1/",
      shortcode: "REEL1",
      typ: "reel" as const,
      titel: "Фарфор Meissen",
      kategorie_name: "Посуда",
      brand_name: "Meissen",
      produkt_slug: "meissen-vase",
      produkt_name: "Ваза Meissen",
      bild_url: "/uploads/v1.webp",
    },
    {
      id: "p2",
      permalink: "https://www.instagram.com/p/POST2/",
      shortcode: "POST2",
      typ: "p" as const,
      titel: "Винтажная брошь",
      kategorie_name: "Украшения",
      brand_name: null,
      produkt_slug: null,
      produkt_name: null,
      bild_url: null,
    },
  ];

  it("renders search, Reels/Posts switch, category chips, and switches URL filters", () => {
    render(
      <InstagramArchiveClient
        posts={samplePosts}
        kategorien={[
          { slug: "posuda", name: "Посуда", anzahl: 10 },
          { slug: "ukrasheniya", name: "Украшения", anzahl: 5 },
        ]}
        aktiveKategorie=""
        aktiverTyp=""
        suche=""
        nurVerfuegbar={false}
        gesamt={30}
        hatMehr={true}
        limit={24}
        typCounts={{ alle: 30, reel: 18, p: 12 }}
        verfuegbarAnzahl={4}
      />,
    );

    expect(screen.getByRole("navigation", { name: "Разделы каталога" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Лента" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("searchbox", { name: "Поиск в ленте Instagram" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: /Reels/ }));
    expect(push).toHaveBeenCalledWith("/tg/instagram?typ=reel");

    fireEvent.click(screen.getByRole("button", { name: /Посуда · 10/ }));
    expect(push).toHaveBeenCalledWith("/tg/instagram?kat=posuda");

    fireEvent.click(screen.getByRole("button", { name: /Показать ещё/ }));
    expect(push).toHaveBeenCalledWith("/tg/instagram?limit=48");
  });

  it("shows a second subcategory chip row when a parent category with children is active", () => {
    render(
      <InstagramArchiveClient
        posts={samplePosts}
        kategorien={[
          { id: 1, slug: "dekor", name: "Декор", anzahl: 1 },
          { id: 2, slug: "dekor-podsvechniki", name: "Декор › Подсвечники", anzahl: 4 },
          { id: 3, slug: "dekor-vazy", name: "Декор › Вазы", anzahl: 2 },
        ]}
        aktiveKategorie="dekor"
        aktiverTyp=""
        suche=""
        nurVerfuegbar={false}
        gesamt={7}
        hatMehr={false}
        limit={24}
        typCounts={{ alle: 7, reel: 5, p: 2 }}
        verfuegbarAnzahl={0}
      />,
    );

    expect(screen.getByRole("button", { name: "Декор · 7" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Подсвечники · 4" }));
    expect(push).toHaveBeenCalledWith("/tg/instagram?kat=dekor-podsvechniki");
  });

  it("shows К товару for available linked products and Хочу похожее for unlinked posts", () => {
    render(
      <InstagramArchiveClient
        posts={samplePosts}
        kategorien={[]}
        aktiveKategorie=""
        aktiverTyp=""
        suche=""
        nurVerfuegbar={false}
        gesamt={2}
        hatMehr={false}
        limit={24}
        typCounts={{ alle: 2, reel: 1, p: 1 }}
        verfuegbarAnzahl={1}
      />,
    );

    // Linked available post → К товару
    fireEvent.click(screen.getByRole("button", { name: /Фарфор Meissen/ }));
    expect(screen.getByRole("link", { name: /К товару: Ваза Meissen/ })).toHaveAttribute("href", "/tg/produkt/meissen-vase");
    fireEvent.click(screen.getByRole("button", { name: "Закрыть" }));

    // Unlinked post → Хочу похожее with prefilled IG URL
    fireEvent.click(screen.getByRole("button", { name: /Винтажная брошь/ }));
    const inquiryLink = screen.getByRole("link", { name: /Хочу похожее/ });
    expect(inquiryLink.getAttribute("href")).toContain("/tg/kontakt?intent=ig");
    expect(inquiryLink.getAttribute("href")).toContain(encodeURIComponent("https://www.instagram.com/p/POST2/"));
  });

  it("renders Stories highlight circles, opens the Stories viewer, and navigates fullscreen feed", () => {
    render(
      <InstagramArchiveClient
        posts={samplePosts}
        stories={[
          {
            id: "s1",
            permalink: "media://story_1",
            shortcode: "story_1",
            typ: "story",
            titel: "Находки в Алматы",
            kategorie_name: "Новинки",
            brand_name: null,
            produkt_slug: "meissen-vase",
            produkt_name: "Ваза Meissen",
            produkt_preis: 65000,
            produkt_waehrung: "KZT",
            bild_url: "/uploads/story1.webp",
          },
        ]}
        kategorien={[]}
        aktiveKategorie=""
        aktiverTyp=""
        suche=""
        nurVerfuegbar={false}
        gesamt={2}
        hatMehr={false}
        limit={24}
        typCounts={{ alle: 3, reel: 1, p: 1, story: 1 }}
        verfuegbarAnzahl={1}
      />,
    );

    // Stories highlight circle + Сторис format tab
    expect(screen.getByRole("tab", { name: /Сторис · 1/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Новинки/ }));
    expect(screen.getByText("1 из 1")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /К товару: Ваза Meissen/ })).toHaveAttribute("href", "/tg/produkt/meissen-vase");
    fireEvent.click(screen.getByRole("button", { name: "Закрыть сторис" }));

    // Fullscreen swipe feed navigation between posts
    fireEvent.click(screen.getByRole("button", { name: /Фарфор Meissen/ }));
    expect(screen.getByText("1/2")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Следующая публикация" }));
    expect(screen.getByText("2/2")).toBeInTheDocument();
  });
});
