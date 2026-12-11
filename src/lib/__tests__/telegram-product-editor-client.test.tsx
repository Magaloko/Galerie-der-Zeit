// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, createEvent, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { ProduktEditor } from "@/app/(telegram)/tg/admin/produkte/[id]/editor-client";
import { ProduktInstagramPanel } from "@/app/(telegram)/tg/admin/produkte/[id]/instagram-panel";

const { produktVollEditAction, produktBildUploadAction, produktBildLoeschenAction, produktHauptbildAction, produktBildSortierenAction, produktInKanalTgAction, refresh, replace, produktEntfernenAction, haptic } = vi.hoisted(() => ({
  produktVollEditAction: vi.fn(),
  produktBildUploadAction: vi.fn(),
  produktBildLoeschenAction: vi.fn(),
  produktHauptbildAction: vi.fn(),
  produktBildSortierenAction: vi.fn(),
  produktInKanalTgAction: vi.fn(),
  refresh: vi.fn(),
  replace: vi.fn(),
  produktEntfernenAction: vi.fn(),
  haptic: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, replace }) }));
vi.mock("next/link", () => ({
  default: ({ href, ...props }: React.ComponentProps<"a"> & { href: string }) => <a href={href} {...props} />,
}));
vi.mock("@/app/(telegram)/tg/admin/actions", () => ({
  produktVollEditAction,
  produktBildUploadAction,
  produktBildLoeschenAction,
  produktHauptbildAction,
  produktBildSortierenAction,
  produktInKanalTgAction,
  instagramPostUpdateAction: vi.fn(),
}));
vi.mock("@/app/(telegram)/tg/admin/produkte/delete-action", () => ({ produktEntfernenAction }));
vi.mock("@/app/(telegram)/tg/fx", () => ({ haptic }));

const produkt = {
  id: "product-1",
  slug: "silver-brooch",
  artikel_code: "BR-1960",
  name: "Серебряная брошь 1960-х",
  preis: 120_000,
  originalpreis: 145_000,
  waehrung: "KZT" as const,
  kurzbeschreibung: "Винтажная серебряная брошь.",
  beschreibung: "Брошь из серебра с ручной гравировкой.",
  kategorie_id: 10,
  zustand: "sehr_gut" as const,
  era: "1960-е",
  material: "Серебро",
  herkunft: "Казахстан",
  lagerbestand: 3,
  featured: true,
  tags: ["винтаж", "серебро"],
  aktiv: false,
  b2c_mode: "hidden" as const,
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  produktVollEditAction.mockResolvedValue({ ok: true });
  produktBildLoeschenAction.mockResolvedValue({ ok: true });
  produktHauptbildAction.mockResolvedValue({ ok: true });
  produktBildSortierenAction.mockResolvedValue({ ok: true });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const bilder = [
  { id: "image-1", url: "/image.jpg", urlFull: "/image.jpg", ist_hauptbild: true },
  { id: "image-2", url: "/second.jpg", urlFull: "/second.jpg", ist_hauptbild: false },
];
const kategorien = [{ id: 10, name: "Украшения" }, { id: 20, name: "Декор" }];

function editor(overrides: Partial<React.ComponentProps<typeof ProduktEditor>> = {}) {
  return render(<ProduktEditor produkt={produkt} bilder={bilder} kategorien={kategorien} {...overrides} />);
}

it('starts a generated product name empty and requires the operator to enter it', () => {
  editor({ produkt: { ...produkt, name: 'Черновик · 9 нояб., 15:30' } });
  expect(screen.getByRole('textbox', { name: 'Название' })).toHaveValue('');
  expect(screen.getByRole('button', { name: 'Опубликовать' })).toBeDisabled();
});

it('publishes current fields and all three photo IDs with one click without a draft save', async () => {
  editor({ bilder: [...bilder, { id: 'image-3', url: '/third.jpg', urlFull: '/third.jpg', ist_hauptbild: false }] });
  fireEvent.change(screen.getByRole('textbox', { name: 'Название' }), { target: { value: 'Новая ваза' } });
  fireEvent.click(screen.getByRole('button', { name: 'Опубликовать' }));
  await waitFor(() => expect(produktVollEditAction).toHaveBeenCalledWith('product-1', expect.objectContaining({ name: 'Новая ваза', aktiv: true }), ['image-1', 'image-2', 'image-3']));
});

function clickWithoutFollowingLink(link: HTMLAnchorElement) {
  let preventedBeforeBrowserNavigation = false;
  const stopBrowserNavigation = (event: MouseEvent) => {
    preventedBeforeBrowserNavigation = event.defaultPrevented;
    event.preventDefault();
  };
  document.addEventListener("click", stopBrowserNavigation);
  const click = createEvent.click(link);
  fireEvent(link, click);
  document.removeEventListener("click", stopBrowserNavigation);
  return { click, preventedBeforeBrowserNavigation };
}

it("shows publication blockers before photos and keeps draft save available", () => {
  editor({ produkt: { ...produkt, name: "", preis: 0, kategorie_id: null }, bilder: [] });
  const readiness = screen.getByRole("region", { name: "Готовность к публикации" });
  expect(within(readiness).getByLabelText("Фото: Добавьте фото")).toBeVisible();
  expect(within(readiness).getByLabelText("Цена: Укажите цену")).toBeVisible();
  expect(within(readiness).getByLabelText("Категория: Выберите категорию")).toBeVisible();
  expect(within(readiness).getByLabelText("Название: Укажите название")).toBeVisible();
  expect(readiness.compareDocumentPosition(screen.getByRole("region", { name: "Фотографии" })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.getByRole("textbox", { name: "Название" })).toBeVisible();
  expect(screen.getByRole("button", { name: "Сохранить" })).toBeEnabled();
  expect(screen.getByRole("button", { name: "Опубликовать" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Опубликовать" })).toHaveAccessibleDescription(/Добавьте фото/);
  expect(screen.getByRole("button", { name: /Добавить фотографии/ })).toBeVisible();
});

it("gives editor headings an explicit Telegram foreground over the global shop heading style", () => {
  editor();
  for (const heading of screen.getAllByRole("heading")) {
    expect(heading.style.color).toBe("var(--tg-app-text)");
  }
});

it("gives the secondary Instagram heading the Telegram foreground", () => {
  render(<ProduktInstagramPanel produktId="product-1" allePosts={[]} />);
  expect(screen.getByRole("heading", { name: "Instagram-посты" }).style.color).toBe("var(--tg-app-text)");
});

it("marks unsaved editor changes for guarded navigation and clears the marker on unmount", () => {
  const view = editor();
  expect(document.documentElement.dataset.editorDirty).toBeUndefined();

  fireEvent.change(screen.getByRole("textbox", { name: "Название" }), { target: { value: "Черновик" } });

  expect(document.documentElement.dataset.editorDirty).toBe("true");
  const beforeUnload = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(beforeUnload);
  expect(beforeUnload.defaultPrevented).toBe(true);

  view.unmount();
  expect(document.documentElement.dataset.editorDirty).toBeUndefined();
  const afterUnmount = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(afterUnmount);
  expect(afterUnmount.defaultPrevented).toBe(false);
});

it("keeps the first digit when entering a price beginning with one", () => {
  editor({ produkt: { ...produkt, preis: 0 } });
  const price = screen.getByRole("spinbutton", { name: "Цена KZT" });
  fireEvent.change(price, { target: { value: "1" } });
  expect(price).toHaveValue(1);
  fireEvent.change(price, { target: { value: "120" } });
  expect(price).toHaveValue(120);
});

it("preserves a typed tag separator and saves normalized tags", async () => {
  editor({ produkt: { ...produkt, tags: [] } });
  fireEvent.click(screen.getByText("Дополнительные сведения"));
  const tags = screen.getByRole("textbox", { name: "Теги (через запятую)" });
  fireEvent.change(tags, { target: { value: "винтаж," } });
  expect(tags).toHaveValue("винтаж,");
  fireEvent.change(tags, { target: { value: "винтаж, серебро, " } });
  fireEvent.click(screen.getByRole("button", { name: "Сохранить" }));
  await waitFor(() => expect(produktVollEditAction).toHaveBeenCalledWith("product-1", expect.objectContaining({ tags: ["винтаж", "серебро"] })));
});

it("cancels Instagram navigation when an editor has unsaved changes and the admin rejects the prompt", () => {
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  editor();
  fireEvent.change(screen.getByRole("textbox", { name: "Название" }), { target: { value: "Несохранённая брошь" } });
  fireEvent.click(screen.getByText("Дополнительные сведения"));

  const { preventedBeforeBrowserNavigation } = clickWithoutFollowingLink(screen.getByRole("link", { name: "Instagram-посты" }));

  expect(confirm).toHaveBeenCalledWith("Есть несохранённые изменения. Перейти без сохранения?");
  expect(preventedBeforeBrowserNavigation).toBe(true);
});

it("opens Instagram without a prompt when editor changes are already saved", () => {
  const confirm = vi.spyOn(window, "confirm");
  editor();
  fireEvent.click(screen.getByText("Дополнительные сведения"));

  const { preventedBeforeBrowserNavigation } = clickWithoutFollowingLink(screen.getByRole("link", { name: "Instagram-посты" }));

  expect(confirm).not.toHaveBeenCalled();
  expect(preventedBeforeBrowserNavigation).toBe(false);
});

it("exposes selected chips and the category dropdown", () => {
  editor();
  expect(screen.getByRole("button", { name: "₸ KZT" })).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(screen.getByRole("button", { name: "€ EUR" }));
  expect(screen.getByRole("button", { name: "€ EUR" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("button", { name: "₸ KZT" })).toHaveAttribute("aria-pressed", "false");
  expect(screen.getByRole("button", { name: "Отличное" })).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(screen.getByText("Дополнительные сведения"));
  fireEvent.click(screen.getByRole("button", { name: "Категория: Украшения" }));
  expect(screen.getByRole("button", { name: "Украшения" })).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(screen.getByRole("button", { name: "Декор" }));
  expect(screen.getByRole("button", { name: "Категория: Декор" })).toHaveAttribute("aria-expanded", "false");
  expect(screen.queryByRole("button", { name: "Украшения" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "1960-е" })).toHaveAttribute("aria-pressed", "true");
});

it("publishes every current edited field and resets the dirty baseline", async () => {
  editor();
  fireEvent.change(screen.getByRole("textbox", { name: "Название" }), { target: { value: "Новая брошь" } });
  fireEvent.change(screen.getByRole("spinbutton", { name: "Цена KZT" }), { target: { value: "90000" } });
  fireEvent.click(screen.getByRole("button", { name: "€ EUR" }));
  fireEvent.change(screen.getByRole("spinbutton", { name: "Остаток" }), { target: { value: "7" } });
  fireEvent.click(screen.getByRole("button", { name: "Хорошее" }));
  fireEvent.click(screen.getByText("Дополнительные сведения"));
  fireEvent.change(screen.getByRole("spinbutton", { name: "Старая цена EUR" }), { target: { value: "100000" } });
  fireEvent.change(screen.getByRole("textbox", { name: "Краткое описание" }), { target: { value: "Кратко" } });
  fireEvent.change(screen.getByRole("textbox", { name: "Полное описание" }), { target: { value: "Подробно" } });
  fireEvent.click(screen.getByRole("button", { name: "Категория: Украшения" }));
  fireEvent.click(screen.getByRole("button", { name: "Декор" }));
  fireEvent.click(screen.getByRole("button", { name: "1950-е" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Материал" }), { target: { value: "Латунь" } });
  fireEvent.change(screen.getByRole("textbox", { name: "Происхождение" }), { target: { value: "Франция" } });
  fireEvent.change(screen.getByRole("textbox", { name: "Теги (через запятую)" }), { target: { value: "брошь, декор" } });
  fireEvent.click(screen.getByRole("checkbox", { name: "Рекомендуемый товар" }));
  expect(screen.getByText("Есть несохранённые изменения")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Опубликовать" }));

  await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Опубликовано"));
  expect(produktVollEditAction).toHaveBeenCalledWith("product-1", {
    name: "Новая брошь", preis: 90000, originalpreis: 100000, waehrung: "EUR",
    lagerbestand: 7, zustand: "gut", kurzbeschreibung: "Кратко", beschreibung: "Подробно",
    kategorie_id: 20, era: "1950-е", material: "Латунь", herkunft: "Франция",
    tags: ["брошь", "декор"], featured: false, aktiv: true, b2c_mode: "visible",
  }, ["image-1", "image-2"]);
  expect(screen.queryByText("Есть несохранённые изменения")).not.toBeInTheDocument();
});

it.each(["Сохранить", "Опубликовать", "Скрыть"])("announces %s failures without changing visibility or implying success", async (label) => {
  produktVollEditAction.mockResolvedValue({ ok: false, error: "Нет прав" });
  editor({ produkt: { ...produkt, aktiv: label === "Скрыть", b2c_mode: label === "Скрыть" ? "visible" : "hidden" } });
  fireEvent.change(screen.getByRole("textbox", { name: "Название" }), { target: { value: "Не сохранено" } });
  fireEvent.click(screen.getByRole("button", { name: label }));

  expect(await screen.findByRole("alert")).toHaveTextContent("Нет прав");
  expect(screen.getByRole("button", { name: label })).toBeEnabled();
  expect(screen.getByText("Есть несохранённые изменения")).toBeVisible();
  if (label === "Опубликовать") expect(refresh).toHaveBeenCalled();
  else expect(refresh).not.toHaveBeenCalled();
  expect(haptic).not.toHaveBeenCalled();
});

it("keeps save errors announced until another action and catches transport failures", async () => {
  produktVollEditAction.mockRejectedValue(new Error("Network disconnected"));
  vi.useFakeTimers();
  try {
    editor();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Сохранить" })); });
    expect(screen.getByRole("alert")).toHaveTextContent(/Не удалось/);
    act(() => { vi.advanceTimersByTime(3000); });
    expect(screen.getByRole("alert")).toBeVisible();
  } finally { vi.useRealTimers(); }
});

it("shows action-specific pending state and protects edits made during a save", async () => {
  let finish!: (value: { ok: true }) => void;
  produktVollEditAction.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  editor();
  fireEvent.change(screen.getByRole("textbox", { name: "Название" }), { target: { value: "Отправлено" } });
  fireEvent.click(screen.getByRole("button", { name: "Сохранить" }));
  expect(screen.getByRole("button", { name: "Сохранение…" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Опубликовать" })).toBeDisabled();
  fireEvent.change(screen.getByRole("textbox", { name: "Название" }), { target: { value: "Ещё одно изменение" } });
  await act(async () => finish({ ok: true }));
  expect(screen.getByRole("textbox", { name: "Название" })).toHaveValue("Ещё одно изменение");
  expect(screen.getByText("Есть несохранённые изменения")).toBeVisible();
});

it("requires cancelable confirmation for accessible photo deletion", async () => {
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  editor();
  expect(screen.getByRole("button", { name: "Сделать фото 2 главным" })).toBeEnabled();
  expect(screen.getByRole("button", { name: "Переместить фото 2 влево" })).toBeEnabled();
  fireEvent.click(screen.getByRole("button", { name: "Удалить фото 2" }));
  expect(confirm).toHaveBeenCalled();
  expect(produktBildLoeschenAction).not.toHaveBeenCalled();
  expect(screen.getByRole("img", { name: "Фото 2" })).toBeInTheDocument();
  confirm.mockReturnValue(true);
  fireEvent.click(screen.getByRole("button", { name: "Удалить фото 2" }));
  await waitFor(() => expect(screen.queryByRole("img", { name: "Фото 2" })).not.toBeInTheDocument());
  expect(produktBildLoeschenAction).toHaveBeenCalledWith("image-2", "product-1");
});

it("refreshes uploaded photos without losing unsaved product edits and reports partial failure", async () => {
  produktBildUploadAction.mockResolvedValueOnce({ ok: true }).mockRejectedValueOnce(new Error("Upload failed"));
  const view = editor({ bilder: [] });
  fireEvent.change(screen.getByRole("textbox", { name: "Название" }), { target: { value: "Мой черновик" } });
  fireEvent.change(screen.getByLabelText("Загрузить фотографии"), { target: { files: [
    new File(["a"], "a.png", { type: "image/png" }), new File(["b"], "b.png", { type: "image/png" }),
  ] } });
  expect(await screen.findByRole("alert")).toHaveTextContent("1 добавлено, 1 с ошибкой");
  view.rerender(<ProduktEditor produkt={produkt} bilder={bilder} kategorien={kategorien} />);
  expect(screen.getByRole("img", { name: "Фото 1" })).toBeInTheDocument();
  expect(screen.getByRole("textbox", { name: "Название" })).toHaveValue("Мой черновик");
  expect(screen.getByRole("button", { name: "Опубликовать" })).toBeEnabled();
});

it("keeps storefront visibility when saving after a successful publish", async () => {
  render(<ProduktEditor
    produkt={produkt}
    bilder={[{ id: "image-1", url: "/image.jpg", urlFull: "/image.jpg", ist_hauptbild: true }]}
    kategorien={[{ id: 10, name: "Украшения" }]}
  />);

  fireEvent.click(screen.getByRole("button", { name: "Опубликовать" }));

  await waitFor(() => expect(produktVollEditAction).toHaveBeenLastCalledWith("product-1", expect.objectContaining({
    aktiv: true,
    b2c_mode: "visible",
  }), ["image-1"]));

  await waitFor(() => expect(screen.getByRole("button", { name: "Скрыть" })).toBeEnabled());
  fireEvent.click(screen.getByRole("button", { name: "Сохранить" }));

  await waitFor(() => expect(produktVollEditAction).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(produktVollEditAction).toHaveBeenLastCalledWith("product-1", expect.objectContaining({
    aktiv: true,
    b2c_mode: "visible",
  })));
});

it("hides an active teaser with missing publication requirements using every edited field", async () => {
  editor({ produkt: { ...produkt, aktiv: true, b2c_mode: "teaser", preis: 0, kategorie_id: null }, bilder: [] });
  const hide = screen.getByRole("button", { name: "Скрыть" });
  expect(hide).toBeEnabled();
  expect(screen.queryByRole("button", { name: "Опубликовать" })).not.toBeInTheDocument();
  expect(screen.getByText("Тизер")).toBeVisible();
  expect(screen.queryByText("Опубликован")).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Открыть на витрине" })).toHaveAttribute("href", "/tg/produkt/silver-brooch");
  const readiness = screen.getByRole("region", { name: "Готовность к публикации" });
  expect(within(readiness).getByLabelText("Фото: Добавьте фото")).toBeVisible();
  expect(within(readiness).getByLabelText("Цена: Укажите цену")).toBeVisible();
  expect(within(readiness).getByLabelText("Категория: Выберите категорию")).toBeVisible();
  fireEvent.change(screen.getByRole("textbox", { name: "Название" }), { target: { value: "Новая брошь" } });
  fireEvent.click(screen.getByRole("button", { name: "€ EUR" }));
  fireEvent.change(screen.getByRole("spinbutton", { name: "Остаток" }), { target: { value: "7" } });
  fireEvent.click(screen.getByRole("button", { name: "Хорошее" }));
  fireEvent.click(screen.getByText("Дополнительные сведения"));
  fireEvent.change(screen.getByRole("spinbutton", { name: "Старая цена EUR" }), { target: { value: "100000" } });
  fireEvent.change(screen.getByRole("textbox", { name: "Краткое описание" }), { target: { value: "Кратко" } });
  fireEvent.change(screen.getByRole("textbox", { name: "Полное описание" }), { target: { value: "Подробно" } });
  fireEvent.click(screen.getByRole("button", { name: "1950-е" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Материал" }), { target: { value: "Латунь" } });
  fireEvent.change(screen.getByRole("textbox", { name: "Происхождение" }), { target: { value: "Франция" } });
  fireEvent.change(screen.getByRole("textbox", { name: "Теги (через запятую)" }), { target: { value: "брошь, декор" } });
  fireEvent.click(screen.getByRole("checkbox", { name: "Рекомендуемый товар" }));
  fireEvent.click(hide);
  await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Скрыто с витрины"));
  expect(produktVollEditAction).toHaveBeenCalledExactlyOnceWith("product-1", {
    name: "Новая брошь", preis: 0, originalpreis: 100000, waehrung: "EUR",
    lagerbestand: 7, zustand: "gut", kurzbeschreibung: "Кратко", beschreibung: "Подробно",
    kategorie_id: null, era: "1950-е", material: "Латунь", herkunft: "Франция",
    tags: ["брошь", "декор"], featured: false, aktiv: false, b2c_mode: "hidden",
  });
  expect(screen.getByText("Черновик")).toBeVisible();
  expect(screen.queryByRole("link", { name: "Открыть на витрине" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Опубликовать" })).toBeDisabled();
  expect(screen.queryByText("Есть несохранённые изменения")).not.toBeInTheDocument();
});

it("publishes an active hidden product and preserves full visibility on the next save", async () => {
  editor({ produkt: { ...produkt, aktiv: true, b2c_mode: "hidden" } });
  expect(screen.queryByText("Опубликован")).not.toBeInTheDocument();
  expect(screen.queryByText("Товар виден на витрине")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Скрыть" })).not.toBeInTheDocument();
  fireEvent.change(screen.getByRole("spinbutton", { name: "Остаток" }), { target: { value: "7" } });
  fireEvent.click(screen.getByRole("button", { name: "Опубликовать" }));

  await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Опубликовано"));
  const expectedPayload = {
    name: "Серебряная брошь 1960-х", preis: 120000, originalpreis: 145000, waehrung: "KZT",
    kurzbeschreibung: "Винтажная серебряная брошь.", beschreibung: "Брошь из серебра с ручной гравировкой.",
    kategorie_id: 10, zustand: "sehr_gut", era: "1960-е", material: "Серебро", herkunft: "Казахстан",
    lagerbestand: 7, featured: true, tags: ["винтаж", "серебро"], aktiv: true, b2c_mode: "visible",
  };
  expect(produktVollEditAction).toHaveBeenLastCalledWith("product-1", expectedPayload, ["image-1", "image-2"]);
  expect(screen.getByText("Опубликован")).toBeVisible();
  expect(screen.getByText("Товар виден на витрине")).toBeVisible();
  expect(screen.getByRole("button", { name: "Скрыть" })).toBeEnabled();
  fireEvent.click(screen.getByRole("button", { name: "Сохранить" }));
  await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Сохранено"));
  expect(produktVollEditAction).toHaveBeenCalledTimes(2);
  expect(produktVollEditAction).toHaveBeenLastCalledWith("product-1", expectedPayload);
});

it.each([
  { aktiv: true, b2c_mode: "visible", status: "Опубликован", readiness: "Товар виден на витрине", action: "Скрыть" },
  { aktiv: true, b2c_mode: "teaser", status: "Тизер", readiness: "Товар доступен в режиме тизера", action: "Скрыть" },
  { aktiv: true, b2c_mode: "hidden", status: "Скрыт с витрины", readiness: "Всё готово — можно публиковать", action: "Опубликовать" },
  ...(["visible", "teaser", "hidden"] as const).map(b2c_mode => ({
    aktiv: false, b2c_mode, status: "Черновик", readiness: "Всё готово — можно публиковать", action: "Опубликовать",
  })),
] as const)("describes $aktiv/$b2c_mode visibility honestly", ({ aktiv, b2c_mode, status, readiness, action }) => {
  editor({ produkt: { ...produkt, aktiv, b2c_mode } });
  expect(screen.getByText(status)).toBeVisible();
  expect(within(screen.getByRole("region", { name: "Готовность к публикации" })).getByText(readiness)).toBeVisible();
  expect(screen.getByRole("button", { name: action })).toBeEnabled();
  if (action === "Скрыть") expect(screen.getByRole("link", { name: "Открыть на витрине" })).toBeVisible();
  else expect(screen.queryByRole("link", { name: "Открыть на витрине" })).not.toBeInTheDocument();
});

it("explains publish blockers for an active hidden product while allowing save", () => {
  editor({ produkt: { ...produkt, aktiv: true, b2c_mode: "hidden" }, bilder: [] });
  expect(screen.getByRole("button", { name: "Опубликовать" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Опубликовать" })).toHaveAccessibleDescription(/Добавьте фото/);
  expect(screen.getByRole("button", { name: "Сохранить" })).toBeEnabled();
});

it("supports an optional preview and channel retry after publication", async () => {
  produktInKanalTgAction.mockResolvedValue({ ok: false, error: "Канал недоступен" });
  editor();
  fireEvent.click(screen.getByRole("button", { name: "Предпросмотр" }));
  expect(produktVollEditAction).not.toHaveBeenCalled();
  const review = screen.getByRole("region", { name: "Проверка перед публикацией" });
  expect(within(review).getByText(produkt.name)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Подтвердить публикацию" }));

  await waitFor(() => expect(screen.getByRole("button", { name: "Отправить в канал" })).toBeEnabled());
  expect(produktInKanalTgAction).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Отправить в канал" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Канал недоступен");
  expect(screen.getByText("Опубликован")).toBeVisible();
  expect(screen.getByRole("link", { name: "Следующий товар" })).toHaveAttribute("href", "/tg/admin/produkte/neu");
});

it("invalidates review when the price changes", () => {
  editor();
  fireEvent.click(screen.getByRole("button", { name: "Предпросмотр" }));
  fireEvent.change(screen.getByRole("spinbutton", { name: "Цена KZT" }), { target: { value: "900" } });
  expect(screen.queryByRole("button", { name: "Подтвердить публикацию" })).not.toBeInTheDocument();
  expect(produktVollEditAction).not.toHaveBeenCalled();
});

it("preserves decimal prices and exposes the required category in the basic section", async () => {
  editor();
  const basic = screen.getByRole("region", { name: "Основное" });
  expect(within(basic).getByRole("group", { name: "Категория" })).toBeVisible();
  const price = screen.getByRole("spinbutton", { name: "Цена KZT" });
  expect(price).toHaveAttribute("inputmode", "decimal");
  expect(price).toHaveAttribute("step", "0.01");
  expect(screen.getByRole("spinbutton", { name: "Остаток" })).toHaveAttribute("inputmode", "numeric");
  fireEvent.change(price, { target: { value: "120.50" } });
  fireEvent.click(screen.getByText("Дополнительные сведения"));
  fireEvent.change(screen.getByRole("spinbutton", { name: "Старая цена KZT" }), { target: { value: "150.75" } });
  fireEvent.click(screen.getByRole("button", { name: "Сохранить" }));
  await waitFor(() => expect(produktVollEditAction).toHaveBeenCalledWith("product-1", expect.objectContaining({ preis: 120.5, originalpreis: 150.75 })));
});

it("blocks publication until pending intake settles and discloses failed photos in review", () => {
  const view = editor({ intake: { pending: 2, failed: 1 } });
  expect(screen.getByRole("button", { name: "Опубликовать" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Обновить фотографии" }));
  expect(refresh).toHaveBeenCalled();
  view.rerender(<ProduktEditor produkt={produkt} bilder={bilder} kategorien={kategorien} intake={{ pending: 0, failed: 1 }} />);
  fireEvent.click(screen.getByRole("button", { name: "Предпросмотр" }));
  expect(within(screen.getByRole("region", { name: "Проверка перед публикацией" })).getByText("1 фото не обработано. Будут опубликованы только сохранённые фото.")).toBeVisible();
  view.rerender(<ProduktEditor produkt={produkt} bilder={bilder} kategorien={kategorien} intake={{ pending: 1, failed: 0 }} />);
  expect(screen.queryByRole("button", { name: "Подтвердить публикацию" })).not.toBeInTheDocument();
});

it("submits reviewed photo IDs and refreshes a stale gallery without losing edits", async () => {
  produktVollEditAction.mockResolvedValue({ ok: false, error: "Фотографии изменились. Проверьте товар ещё раз." });
  editor();
  fireEvent.change(screen.getByRole("textbox", { name: "Название" }), { target: { value: "Изменённое название" } });
  fireEvent.click(screen.getByRole("button", { name: "Опубликовать" }));

  await waitFor(() => expect(produktVollEditAction).toHaveBeenCalledWith("product-1", expect.objectContaining({ name: "Изменённое название", aktiv: true }), ["image-1", "image-2"]));
  expect(refresh).toHaveBeenCalled();
  expect(screen.getByRole("textbox", { name: "Название" })).toHaveValue("Изменённое название");
  expect(screen.queryByRole("button", { name: "Подтвердить публикацию" })).not.toBeInTheDocument();
});

it("requires confirmation with the product name and returns to the list after deletion", async () => {
  produktEntfernenAction.mockResolvedValue({ ok: true });
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  render(<ProduktEditor produkt={produkt} bilder={bilder} kategorien={[]} />);
  fireEvent.click(screen.getByRole("button", { name: "Удалить товар" }));
  expect(confirm).toHaveBeenCalledWith(expect.stringContaining(produkt.name));
  expect(produktEntfernenAction).not.toHaveBeenCalled();
  confirm.mockReturnValue(true);
  fireEvent.click(screen.getByRole("button", { name: "Удалить товар" }));
  await waitFor(() => expect(replace).toHaveBeenCalledWith("/tg/admin/produkte?deleted=1"));
  expect(produktEntfernenAction).toHaveBeenCalledWith({ id: produkt.id, name: produkt.name, confirmed: true });
});
it("shows a deletion blocker without navigating away", async () => {
  vi.spyOn(window, "confirm").mockReturnValue(true);
  produktEntfernenAction.mockResolvedValue({ ok: false, error: "Товар связан с заказом. Используйте «Скрыть»." });
  render(<ProduktEditor produkt={produkt} bilder={bilder} kategorien={[]} />);
  fireEvent.click(screen.getByRole("button", { name: "Удалить товар" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Товар связан с заказом");
  expect(replace).not.toHaveBeenCalled();
});

it("saves dispatch location independently from historical origin", async () => {
  editor();
  fireEvent.change(screen.getByLabelText("Где находится товар"), { target: { value: "austria" } });
  fireEvent.click(screen.getByRole("button", { name: "Сохранить" }));
  await waitFor(() => expect(produktVollEditAction).toHaveBeenCalledWith("product-1", expect.objectContaining({ versandstandort: "austria", herkunft: "Казахстан", lagerbestand: 3 })));
});
