// @vitest-environment jsdom
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { mkdirSync, writeFileSync } from "node:fs";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { DiscoveryHome } from "@/components/home/discovery-home";
import type { ProduktListItem } from "@/types/produkt";

afterEach(cleanup);
const base: ProduktListItem = { id: "1", name: "Жемчуг Акойя", preis: 1350000, waehrung: "KZT", slug: "akoya", hauptbild_url: "/uploads/akoya.jpg", artikel_code: null, originalpreis: null, kategorie_name: null, zustand: "gut", aktiv: true, b2c_mode: "visible", lagerbestand: 1, verkauft: false, reserviert: false, featured: true, erstellt_am: "2026-01-01T00:00:00Z" };
const products: ProduktListItem[] = [base, {...base, id:"2", name:"Cartier Vendome", preis:750000, slug:"cartier", hauptbild_url:"/uploads/watch.jpg"}];

describe("discovery home", () => {
  it("opens real product pages with their image, name and visible price", () => {
    render(<DiscoveryHome products={products} locale="ru" />);
    const link = screen.getByRole("link", { name: /Жемчуг Акойя/ });
    expect(link.getAttribute("href")).toBe("/katalog/akoya");
    expect(within(link).getByRole("img").getAttribute("alt")).toBe("Жемчуг Акойя");
    expect(link.textContent?.replace(/\s/g, "")).toContain("1350000₸");
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByRole("link", { name: "Смотреть весь каталог (2)" }).getAttribute("href")).toBe("/katalog");
  });

  it("keeps collection and contact usable when there is no inventory", () => {
    render(<DiscoveryHome products={[]} locale="ru" />);
    expect(screen.getByRole("status").textContent).toMatch(/подборк/i);
    expect(screen.queryByRole("list")).toBeNull();
    expect(screen.getByRole("link", { name: "Смотреть весь каталог" }).getAttribute("href")).toBe("/katalog");
    expect(screen.getByRole("link", { name: "Написать нам" }).getAttribute("href")).toBe("/kontakt");
  });

  it("explains a loading failure without claiming the collection is empty", () => {
    render(<DiscoveryHome products={[]} locale="ru" unavailable />);
    expect(screen.getByRole("status").textContent).toMatch(/загрузить/i);
    expect(screen.getByRole("link", { name: "Написать нам" }).getAttribute("href")).toBe("/kontakt");
  });

  it.each([ ["en", "Available now."], ["kz", "Қазір қолжетімді."], ["de", "Доступно сейчас."] ] as const)("uses existing locale behavior for %s", (locale, heading) => {
    render(<DiscoveryHome products={products} locale={locale} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(heading);
  });

  it("keeps essential navigation and legal pages reachable", () => {
    render(<DiscoveryHome products={products} locale="ru" />);
    const hrefs = screen.getAllByRole("link", { hidden: true }).map(link => link.getAttribute("href"));
    for (const href of ["/about", "/journal", "/kontakt", "/kunde/anmelden", "/wunschliste", "/impressum", "/datenschutz", "/agb", "/widerruf"]) expect(hrefs).toContain(href);
  });

  it("renders long names without truncating their accessible label", () => {
    const longName="Ожерелье из жемчуга Акойя с винтажной застёжкой и подробным названием";
    const page=<DiscoveryHome products={[{...products[0],name:longName},products[1]]} locale="ru" />;
    render(page);
    expect(screen.getByRole("link", {name:new RegExp(longName)}).textContent).toContain(longName);
    if(process.env.GDT_UI_FIXTURE==="1"){
      mkdirSync(".vitest",{recursive:true});
      writeFileSync(".vitest/discovery-home.html",renderToStaticMarkup(page));
      writeFileSync(".vitest/discovery-home-four.html",renderToStaticMarkup(<DiscoveryHome products={[...products, {...base,id:"3",name:"Подвеска",preis:100000,slug:"pendant"}, {...base,id:"4",name:"Ожерелье из жемчуга Акойя",preis:600000,slug:"necklace"}]} locale="ru" />));
    }
  });

  it("filters by location and category, capitalizes titles and renders vintage frame ribbons", () => {
    const items: ProduktListItem[] = [
      { ...base, id: "a", name: "набор из серебра с гранатами", kategorie_name: "Ювелирные изделия", versandstandort: "austria" },
      { ...base, id: "b", name: "Фарфоровый сервиз", slug: "tea-set", kategorie_name: "Посуда", versandstandort: "almaty" },
    ];
    render(<DiscoveryHome products={items} locale="ru" />);
    expect(screen.getByText("Набор из серебра с гранатами")).toBeTruthy();
    expect(screen.getByText("Ювелирные изделия • Австрия")).toBeTruthy();
    expect(screen.getByText("Отправка из Вены")).toBeTruthy();
    expect(screen.getByText("В наличии в Алматы")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: "В наличии (Алматы)" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByText("Фарфоровый сервиз")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: "Украшения" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByText("Набор из серебра с гранатами")).toBeTruthy();
  });

  it("toggles the vintage dropdown menu and closes it on Escape", () => {
    render(<DiscoveryHome products={products} locale="ru" />);
    const toggle = screen.getByRole("button", { name: /меню/i });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
  });
});
