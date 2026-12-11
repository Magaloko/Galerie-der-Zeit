// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ImageGallery } from "@/components/produkte/image-gallery";

const images = Array.from({ length: 8 }, (_, i) => ({ id: String(i), url: `/photo-${i}.png`, url_medium: null, url_large: `/large-${i}.png`, url_thumb: null, alt_text: `Деталь ${i + 1}` }));
beforeEach(() => { Element.prototype.scrollIntoView = vi.fn(); });
afterEach(cleanup);

it("opens every compact gallery photo with keyboard and restores focus after Escape", () => {
  render(<ImageGallery bilder={images} produktName="Часы" compact />);
  const opener = screen.getByRole("button", { name: "Увеличить фото 8" });
  opener.focus();
  fireEvent.keyDown(opener, { key: "Enter" });
  const dialog = screen.getByRole("dialog", { name: "Просмотр фото" });
  expect(within(dialog).getByAltText("Деталь 8").getAttribute("src")).toBe("/large-7.png");
  fireEvent.keyDown(window, { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(opener);
});

it("selects the third of eight photos and opens its full image", () => {
  render(<ImageGallery bilder={images} produktName="Часы" compact />);
  fireEvent.click(screen.getByRole("button", { name: "Фото 3" }));
  expect(screen.getByText("3 / 8")).toBeTruthy();
  fireEvent.keyDown(screen.getByRole("button", { name: "Увеличить фото 3" }), { key: " " });
  expect(within(screen.getByRole("dialog")).getByAltText("Деталь 3").getAttribute("src")).toBe("/large-2.png");
});

it("keeps the selected second website photo when horizontal scrolling is clamped", () => {
  render(<ImageGallery bilder={images.slice(0, 2)} produktName="Часы" />);
  fireEvent.click(screen.getByRole("button", { name: "Фото 2" }));
  const slider = screen.getByRole("button", { name: "Увеличить фото 1" }).parentElement!;
  Object.defineProperty(slider, "scrollLeft", { configurable: true, value: 2 });
  fireEvent.scroll(slider);
  expect(screen.getByText("2 / 2")).toBeTruthy();
  fireEvent.keyDown(screen.getByRole("button", { name: "Увеличить фото 2" }), { key: "Enter" });
  fireEvent.scroll(slider);
  expect(within(screen.getByRole("dialog")).getByAltText("Деталь 2").getAttribute("src")).toBe("/large-1.png");
});
