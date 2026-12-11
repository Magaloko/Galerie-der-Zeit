// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { ReestrClient } from "@/app/(admin)/admin/produkte/reestr/reestr-client";
import type { ReestrProduktRaw } from "@/lib/reestr/finance";

vi.mock("@/app/(admin)/admin/produkte/reestr/actions", () => ({
  reestrEurKursSpeichernAction: vi.fn().mockResolvedValue({ ok: true }),
  reestrProduktFinanzenSpeichernAction: vi.fn().mockResolvedValue({ ok: true }),
  reestrKategorieAnlegenAction: vi.fn().mockResolvedValue({ ok: true, kategorie: { id: 99, name: "Новая" } }),
  reestrPrefsSpeichernAction: vi.fn().mockResolvedValue({ ok: true }),
}));

afterEach(() => {
  cleanup();
});

const SAMPLE_PRODUKTE: ReestrProduktRaw[] = [
  {
    id: "00000000-0000-0000-0000-000000000001",
    name: "Ваза ручной росписи",
    name_en: "Hand-painted vase",
    slug: "vaza",
    artikel_code: "GDT000001",
    kategorie_id: 14,
    kategorie_name: "Декор и текстиль",
    einkaufspreis: 20,
    preis: 37000,
    waehrung: "KZT",
    lagerbestand: 0,
    verkauft: true,
    aktiv: false,
    reserviert: false,
    hauptbild_url: "https://example.com/vaza.jpg",
    versandstandort: "almaty",
    reestr_note: null,
    erstellt_am: "2026-12-08T10:00:00Z",
    aktualisiert_am: "2026-12-08T10:00:00Z",
    verkauft_am: "2026-12-09",
  },
  {
    id: "00000000-0000-0000-0000-000000000002",
    name: "Сахарница №1",
    name_en: "Sugar bowl #1",
    slug: "sakharnitsa",
    artikel_code: "GDT000002",
    kategorie_id: 15,
    kategorie_name: "Сервировка и серебро",
    einkaufspreis: 32,
    preis: 120,
    waehrung: "EUR",
    lagerbestand: 1,
    verkauft: false,
    aktiv: true,
    reserviert: false,
    hauptbild_url: null,
    versandstandort: "austria",
    reestr_note: "Склад / Витрина",
    erstellt_am: "2026-11-01T10:00:00Z",
    aktualisiert_am: "2026-11-01T10:00:00Z",
  },
];

const SAMPLE_KATEGORIEN = [
  { id: 14, name: "Декор и текстиль" },
  { id: 15, name: "Сервировка и серебро" },
];

const SAMPLE_KURSE = [
  { waehrung: "KZT" as const, name: "Тенге", symbol: "₸", rate_to_kzt: 1, quelle: "system", aktualisiert_am: "2026-12-08T00:00:00Z" },
  { waehrung: "EUR" as const, name: "Евро", symbol: "€", rate_to_kzt: 502.74, quelle: "manuell", aktualisiert_am: "2026-12-08T00:00:00Z" },
];

describe("ReestrClient — alle Buttons, Tabs, Filter, Sortierung & Foto-Zoom", () => {
  it("rendert Spalte C (Фото), Artikelnummer, Sortierung, Filter, Tabs, Inline-Edit und Zoom-Modal fehlerfrei", () => {
    render(
      <ReestrClient
        initialProdukte={SAMPLE_PRODUKTE}
        kategorien={SAMPLE_KATEGORIEN}
        kurse={SAMPLE_KURSE}
        initialEurToKzt={502.74}
        base="/admin"
        defaultScope="alle"
        embeddedInProdukte
      />,
    );

    // 1. Beide Produkte, Artikelnummern & Datums-Spalten sichtbar
    expect(screen.getByText("GDT000001")).toBeTruthy();
    expect(screen.getByText("GDT000002")).toBeTruthy();
    expect(screen.getByText("Ваза ручной росписи")).toBeTruthy();
    expect(screen.getByText("Сахарница №1")).toBeTruthy();
    expect(screen.getByText("08.12.2026")).toBeTruthy();
    expect(screen.getByText("09.12.2026")).toBeTruthy();

    // 2. Foto-Zoom-Button in Spalte C anklicken -> Modal öffnet & schließt
    const zoomBtn = screen.getByLabelText("Увеличить фото: Ваза ручной росписи");
    fireEvent.click(zoomBtn);
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByText("Открыть товар")).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Закрыть"));
    expect(screen.queryByRole("dialog")).toBeNull();

    // 3. Währungsfilter EUR -> zeigt nur Сахарница №1, Reset bringt beide zurück
    fireEvent.change(screen.getByLabelText("Фильтр по валюте"), { target: { value: "EUR" } });
    expect(screen.queryByText("Ваза ручной росписи")).toBeNull();
    expect(screen.getByText("Сахарница №1")).toBeTruthy();
    fireEvent.click(screen.getByTitle("Сбросить все фильтры"));
    expect(screen.getByText("Ваза ручной росписи")).toBeTruthy();

    // 4. Spalten-Sortierung anklicken (Прибыль €)
    fireEvent.click(screen.getByText("Прибыль (€)"));
    fireEvent.click(screen.getByLabelText("Направление сортировки"));

    // 5. Scope-Filter (Продано) -> nur 1 Zeile
    fireEvent.click(screen.getByText("Продано (1)"));
    expect(screen.getByText("Ваза ручной росписи")).toBeTruthy();
    expect(screen.queryByText("Сахарница №1")).toBeNull();
    fireEvent.click(screen.getByText("Все (2)"));

    // 6. Inline-Edit öffnen & abbrechen
    const editButtons = screen.getAllByTitle("Изменить закупку / цену");
    fireEvent.click(editButtons[0]);
    expect(screen.getByLabelText("Закупка в евро")).toBeTruthy();
    fireEvent.click(screen.getByTitle("Отменить"));
    expect(screen.queryByLabelText("Закупка в евро")).toBeNull();

    // 7. Alle 4 Tabs durchklicken
    fireEvent.click(screen.getByText(/Сводка и категории/));
    expect(screen.getByText("Ключевые показатели")).toBeTruthy();
    fireEvent.click(screen.getByText(/Рейтинг прибыли и ROI/));
    expect(screen.getByText(/Рейтинг товаров по чистой прибыли/)).toBeTruthy();
    fireEvent.click(screen.getByText(/Складской учёт/));
    expect(screen.getByText("Наименований на складе")).toBeTruthy();
    fireEvent.click(screen.getByText(/Полный реестр/));

    // 8. Kurs-Input ändern -> "Сохранить курс" erscheint
    const rateInput = screen.getByLabelText("Актуальный курс (1 € = ₸)");
    fireEvent.change(rateInput, { target: { value: "510" } });
    expect(screen.getByText("Сохранить курс")).toBeTruthy();

    // 9. Direktes Dropdown «Продано» ändern (no -> yes) + «Списки»-Modal öffnen & eigene Option hinzufügen
    const soldSelect = screen.getByLabelText("Продано: Сахарница №1") as HTMLSelectElement;
    expect(soldSelect.value).toBe("no");
    fireEvent.change(soldSelect, { target: { value: "резерв" } });
    expect(soldSelect.value).toBe("резерв");

    fireEvent.click(screen.getByTitle("Настроить выпадающие списки"));
    expect(screen.getByText("Выпадающие списки (Dropdowns)")).toBeTruthy();
    const newStatusInput = screen.getByPlaceholderText(/бронь/);
    fireEvent.change(newStatusInput, { target: { value: "инстаграм" } });
    fireEvent.submit(newStatusInput.closest("form")!);
    expect(screen.getAllByText("инстаграм").length).toBeGreaterThanOrEqual(3);
    fireEvent.click(screen.getByLabelText("Закрыть списки"));

    // 10. Direkt in Zelle «Товар (RU)» klicken -> Inline-Input öffnet sich
    fireEvent.click(screen.getByText("Ваза ручной росписи"));
    const nameInput = screen.getByDisplayValue("Ваза ручной росписи");
    fireEvent.keyDown(nameInput, { key: "Escape" });

    // 11. Spalte «Product (EN)» über «Столбцы» ausblenden & wieder einblenden
    expect(screen.getByText("Hand-painted vase")).toBeTruthy();
    fireEvent.click(screen.getByTitle("Показать или скрыть столбцы таблицы"));
    const enCheckbox = screen.getByLabelText("Product (EN)") as HTMLInputElement;
    expect(enCheckbox.checked).toBe(true);
    fireEvent.click(enCheckbox);
    fireEvent.click(screen.getByText("Готово"));
    expect(screen.queryByText("Hand-painted vase")).toBeNull();
  });

  it("paginiert nach 30 Produkten pro Seite und hält den Tabellenkopf sticky", () => {
    const many: ReestrProduktRaw[] = Array.from({ length: 35 }, (_, i) => ({
      ...SAMPLE_PRODUKTE[0],
      id: `00000000-0000-0000-0000-${String(i + 1).padStart(12, "0")}`,
      name: `Товар #${i + 1}`,
      artikel_code: `GDT${String(i + 1).padStart(6, "0")}`,
      slug: `tovar-${i + 1}`,
    }));

    const { container } = render(
      <ReestrClient
        initialProdukte={many}
        kategorien={[{ id: 14, name: "Декор и текстиль" }]}
        kurse={[{ waehrung: "EUR", name: "Евро", symbol: "€", rate_to_kzt: 502.74, quelle: "manual", aktualisiert_am: "2026-12-08T00:00:00Z" }]}
        initialEurToKzt={502.74}
        base="/admin"
        defaultScope="alle"
        embeddedInProdukte
      />,
    );

    // Sticky thead vorhanden
    const thead = container.querySelector("thead");
    expect(thead?.className).toContain("sticky");

    // Seite 1: 30 Zeilen (Товар #1..#30), Товар #31 erst auf Seite 2
    expect(screen.getByText("Товар #1")).toBeTruthy();
    expect(screen.getByText("Товар #30")).toBeTruthy();
    expect(screen.queryByText("Товар #31")).toBeNull();

    // Weiter zu Seite 2
    fireEvent.click(screen.getByText("Вперёд →"));
    expect(screen.getByText("Товар #31")).toBeTruthy();
    expect(screen.getByText("Товар #35")).toBeTruthy();
    expect(screen.queryByText("Товар #1")).toBeNull();

    // Seitengröße auf 50 umstellen -> alle 35 Produkte auf Seite 1
    fireEvent.change(screen.getByLabelText("Количество товаров на странице"), { target: { value: "50" } });
    expect(screen.getByText("Товар #1")).toBeTruthy();
    expect(screen.getByText("Товар #35")).toBeTruthy();
  });

  it("подсвечивает красным строки без цены закупки (null или 0 €), но не с ценой > 0", () => {
    const items: ReestrProduktRaw[] = [
      { ...SAMPLE_PRODUKTE[0], id: "00000000-0000-0000-0000-000000000010", artikel_code: "GDT000010", name: "Товар с закупкой", einkaufspreis: 25 },
      { ...SAMPLE_PRODUKTE[0], id: "00000000-0000-0000-0000-000000000011", artikel_code: "GDT000011", name: "Товар без закупки", einkaufspreis: null },
      { ...SAMPLE_PRODUKTE[0], id: "00000000-0000-0000-0000-000000000012", artikel_code: "GDT000012", name: "Товар с нулевой закупкой", einkaufspreis: 0 },
    ];

    render(
      <ReestrClient
        initialProdukte={items}
        kategorien={SAMPLE_KATEGORIEN}
        kurse={SAMPLE_KURSE}
        initialEurToKzt={502.74}
        base="/admin"
        defaultScope="alle"
        embeddedInProdukte
      />,
    );

    const rowWith = screen.getByText("Товар с закупкой").closest("tr") as HTMLTableRowElement;
    const rowNull = screen.getByText("Товар без закупки").closest("tr") as HTMLTableRowElement;
    const rowZero = screen.getByText("Товар с нулевой закупкой").closest("tr") as HTMLTableRowElement;

    expect(rowWith.style.background).not.toBe("rgb(244, 204, 204)");
    expect(rowNull.style.background).toBe("rgb(244, 204, 204)");
    expect(rowZero.style.background).toBe("rgb(244, 204, 204)");
  });
});
