// @vitest-environment jsdom
import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { JournalEditor } from "./journal-editor";
import type { JournalPost } from "@/types/newsletter";

const actions = vi.hoisted(() => ({ update: vi.fn(), upload: vi.fn(), remove: vi.fn() }));
vi.mock("../../actions", () => ({ postUpdateAction: actions.update, journalBildUploadAction: actions.upload, postDeleteAction: actions.remove }));
vi.mock("@/components/blocks/block-composer", () => ({ BlockComposer: ({ mobileInlineEditing }: { mobileInlineEditing: boolean }) => <div>{mobileInlineEditing ? "Mobile editing enabled" : "Desktop"}</div> }));
vi.mock("@/components/brands/brand-select", () => ({ BrandSelect: () => null }));

const post: JournalPost = { id: "post-1", titel: "Статья", slug: "article", excerpt: null, cover_bild_url: null, markdown: "", blocks: [], autor_name: null, tags: [], brand_id: null, seo_titel: null, seo_beschreibung: null, veroeffentlicht: false, veroeffentlicht_am: null, aufrufe: 0, erstellt_am: "", aktualisiert_am: "" };
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it("saves the draft without publishing it from the mobile save control", async () => {
  actions.update.mockResolvedValue({ ok: true });
  render(<JournalEditor post={post} />);
  expect(screen.getByText("Mobile editing enabled")).toBeTruthy();
  fireEvent.change(screen.getByLabelText(/Заголовок/), { target: { value: "Новый заголовок" } });
  fireEvent.click(screen.getAllByRole("button", { name: "Сохранить" })[0]);
  await waitFor(() => expect(actions.update).toHaveBeenCalledWith("post-1", expect.objectContaining({ titel: "Новый заголовок", veroeffentlicht: false })));
  expect(await screen.findAllByText("Сохранено ✓")).toHaveLength(2);
});

it("uploads a cover and saves its URL", async () => {
  actions.upload.mockResolvedValue({ ok: true, url: "https://example.com/cover.webp" });
  actions.update.mockResolvedValue({ ok: true });
  const { container } = render(<JournalEditor post={post} />);
  const input = container.querySelector('input[type="file"]')!;
  fireEvent.change(input, { target: { files: [new File(["image"], "cover.png", { type: "image/png" })] } });
  await waitFor(() => expect(screen.getByAltText("Обложка статьи")).toBeTruthy());
  await waitFor(() => expect((screen.getAllByRole("button", { name: "Сохранить" })[0] as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(screen.getAllByRole("button", { name: "Сохранить" })[0]);
  await waitFor(() => expect(actions.update).toHaveBeenCalledWith("post-1", expect.objectContaining({ cover_bild_url: "https://example.com/cover.webp" })));
});

it("reports a save failure", async () => {
  actions.update.mockRejectedValue(new Error("failed"));
  render(<JournalEditor post={post} />);
  fireEvent.click(screen.getAllByRole("button", { name: "Сохранить" })[0]);
  expect(await screen.findAllByText("Не удалось сохранить. Попробуйте ещё раз.")).toHaveLength(2);
});
