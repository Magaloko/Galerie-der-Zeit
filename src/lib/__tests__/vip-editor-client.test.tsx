// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { VipEditor } from "@/app/(telegram)/tg/admin/vip/editor-client";
const { save, publish, postToChannel, refresh } = vi.hoisted(() => ({
  save: vi.fn(), publish: vi.fn(), postToChannel: vi.fn(), refresh: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }));
vi.mock("@/app/(telegram)/tg/admin/vip/actions", () => ({
  saveVipDraftAction: save, publishVipPreviewAction: publish,
  postVipPreviewToChannelAction: postToChannel,
  createVipDraftAction: vi.fn(), withdrawVipPreviewAction: vi.fn(),
  reorderVipImagesAction: vi.fn(), deleteVipImageAction: vi.fn(),
}));
const preview = {
  id: "11111111-1111-4111-8111-111111111111", sourceUrl: "https://example.test/internal",
  reviewToken: "a".repeat(64), status: "draft" as const, title: "Ваза", description: "Фарфор", vipPriceAmount: null,
  vipPriceCurrency: null, imageRightsConfirmed: true, imageIds: ["22222222-2222-4222-8222-222222222222"],
};
beforeEach(() => {
  vi.clearAllMocks();
  save.mockResolvedValue({ ok: true });
  publish.mockResolvedValue({ ok: true });
  postToChannel.mockResolvedValue({ ok: true });
});
afterEach(cleanup);
it("requires saving edits before explicit publication", async () => {
  const view = render(<VipEditor preview={preview} />);
  fireEvent.change(screen.getByLabelText("Название"), { target: { value: "Новая ваза" } });
  expect(screen.getByRole("button", { name: "Опубликовать для VIP" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Сохранить черновик" }));
  await waitFor(() => expect(save).toHaveBeenCalledWith(preview.id, expect.objectContaining({ title: "Новая ваза" })));
  expect(publish).not.toHaveBeenCalled();
  await waitFor(() => expect(refresh).toHaveBeenCalled());
  expect(screen.getByRole("button", { name: "Опубликовать для VIP" })).toBeDisabled();
  view.rerender(<VipEditor preview={{ ...preview, title: "Новая ваза", reviewToken: "b".repeat(64) }} />);
  fireEvent.click(screen.getByRole("button", { name: "Проверил обновлённую карточку" }));
  expect(screen.getByRole("button", { name: "Опубликовать для VIP" })).toBeEnabled();
  fireEvent.click(screen.getByRole("button", { name: "Опубликовать для VIP" }));
  await waitFor(() => expect(publish).toHaveBeenCalledWith(preview.id, "b".repeat(64)));
});
it("shows a customer preview without the internal link and keeps optional price absent", () => {
  render(<VipEditor preview={preview} />);
  const card = screen.getByRole("region", { name: "Предпросмотр для клиента" });
  expect(card).toHaveTextContent("Ваза");
  expect(card).toHaveTextContent("Ещё не приобретено");
  expect(card).not.toHaveTextContent("example.test");
  expect(card.querySelector("a")).toBeNull();
});
it("keeps publication blocked after an upload fails", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));
  render(<VipEditor preview={preview} />);
  fireEvent.change(screen.getByLabelText(/Загрузить фото/), { target: { files: [new File(["x"], "x.jpg", { type: "image/jpeg" })] } });
  await screen.findByText(/Фото не загружено/);
  expect(screen.getByRole("button", { name: "Опубликовать для VIP" })).toBeDisabled();
  vi.unstubAllGlobals();
});

it("reconciles concurrent image/status/text changes while preserving only explicitly dirty fields", () => {
  const view = render(<VipEditor preview={preview} />);
  fireEvent.change(screen.getByLabelText("Название"), { target: { value: "Мой несохранённый текст" } });
  view.rerender(<VipEditor preview={{ ...preview, reviewToken: "c".repeat(64), status: "visible",
    title: "Чужой текст", description: "Обновлённое описание", imageIds: [...preview.imageIds, "33333333-3333-4333-8333-333333333333"] }} />);
  expect(screen.getByLabelText("Название")).toHaveValue("Мой несохранённый текст");
  expect(screen.getByLabelText("Описание и состояние")).toHaveValue("Обновлённое описание");
  expect(screen.getByRole("img", { name: "Фото 2" })).toBeInTheDocument();
  expect(screen.getByText("Виден VIP-клиентам")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Опубликовать для VIP" })).toBeDisabled();
});
it("requires reviewing refreshed persisted images before publication", () => {
  const view = render(<VipEditor preview={preview} />);
  view.rerender(<VipEditor preview={{ ...preview, reviewToken: "d".repeat(64),
    imageIds: [...preview.imageIds, "33333333-3333-4333-8333-333333333333"] }} />);
  expect(screen.getByRole("img", { name: "Фото 2" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Опубликовать для VIP" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Проверил обновлённую карточку" }));
  expect(screen.getByRole("button", { name: "Опубликовать для VIP" })).toBeEnabled();
});

it("lets an admin post only a visible, unchanged VIP card to the Telegram channel", async () => {
  const view = render(<VipEditor preview={preview} />);
  expect(screen.queryByRole("button", { name: "Im Telegram-Kanal veröffentlichen" })).not.toBeInTheDocument();

  view.rerender(<VipEditor preview={{ ...preview, status: "visible" }} />);
  fireEvent.click(await screen.findByRole("button", { name: "Im Telegram-Kanal veröffentlichen" }));
  await waitFor(() => expect(postToChannel).toHaveBeenCalledWith(preview.id));
  await screen.findByText("Produkt wurde im Telegram-Kanal veröffentlicht.");
});
