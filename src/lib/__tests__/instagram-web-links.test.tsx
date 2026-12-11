// @vitest-environment jsdom
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, expect, it } from "vitest";
import { InstagramWebClient } from "@/app/(public)/instagram/instagram-web-client";

afterEach(cleanup);

const post = {
  id: "post-1", permalink: "https://www.instagram.com/p/archive1/", shortcode: "archive1",
  typ: "p" as const, titel: "История броши", kategorie_name: "Украшения",
  produkt_slug: "vintage-brooch", produkt_name: "Винтажная брошь", bild_url: "/uploads/brooch.jpg",
};

it("includes a descriptive product anchor in the initial HTML outside the preview button", () => {
  const doc = new DOMParser().parseFromString(renderToStaticMarkup(<InstagramWebClient posts={[post]} />), "text/html");
  const link = doc.querySelector('a[href="/katalog/vintage-brooch"]');
  expect(link?.textContent).toContain("Винтажная брошь");
  expect(link?.closest("button, [role=dialog]")).toBeNull();
  expect(doc.querySelector("[role=dialog]")).toBeNull();
});

it("uses the post title, then a readable label when a linked product name is blank", () => {
  render(<InstagramWebClient posts={[
    { ...post, produkt_name: " " },
    { ...post, id: "post-2", produkt_slug: "second", produkt_name: null, titel: null },
  ]} />);
  expect(screen.getByRole("link", { name: /История броши/ })).toHaveAttribute("href", "/katalog/vintage-brooch");
  expect(screen.getByRole("link", { name: "Посмотреть товар" })).toHaveAttribute("href", "/katalog/second");
});

it("keeps unlinked posts usable through the preview and Instagram action", () => {
  render(<InstagramWebClient posts={[{ ...post, produkt_slug: null, produkt_name: null, bild_url: null }]} />);
  expect(screen.queryByRole("link")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Открыть История броши" }));
  expect(screen.getByRole("dialog")).toBeVisible();
  expect(screen.getByRole("link", { name: "Открыть в Instagram" })).toHaveAttribute("href", post.permalink);
  fireEvent.keyDown(document, { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();
});
