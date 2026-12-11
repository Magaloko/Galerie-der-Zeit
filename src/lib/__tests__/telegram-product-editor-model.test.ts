import { describe, expect, it } from "vitest";
import {
  buildProduktUpdate,
  publicationMissing,
  type ProduktEditorData,
} from "@/app/(telegram)/tg/admin/produkte/[id]/editor-model";

const editorData: ProduktEditorData = {
  name: "Серебряная брошь 1960-х",
  preis: 120_000,
  originalpreis: 145_000,
  waehrung: "KZT",
  kurzbeschreibung: "Винтажная серебряная брошь.",
  beschreibung: "Брошь из серебра с ручной гравировкой.",
  kategorie_id: 10,
  zustand: "sehr_gut",
  era: "1960-е",
  material: "Серебро",
  herkunft: "Казахстан",
  lagerbestand: 3,
  featured: true,
  tags: ["винтаж", "серебро"],
  aktiv: false,
  b2c_mode: "hidden",
};

const completeFields = {
  name: "Серебряная брошь 1960-х",
  preis: 120_000,
  originalpreis: 145_000,
  waehrung: "KZT",
  kurzbeschreibung: "Винтажная серебряная брошь.",
  beschreibung: "Брошь из серебра с ручной гравировкой.",
  kategorie_id: 10,
  zustand: "sehr_gut",
  era: "1960-е",
  material: "Серебро",
  herkunft: "Казахстан",
  lagerbestand: 3,
  featured: true,
  tags: ["винтаж", "серебро"],
};

describe("Telegram product editor update model", () => {
  it.each(['Черновик · 9 нояб., 15:30', 'Новый товар (черновик)'])('requires a real name instead of generated placeholder %s', name => {
    expect(publicationMissing({ ...editorData, name }, 3)).toContain('Укажите название');
  });
  it("keeps every editable field when saving a draft", () => {
    expect(buildProduktUpdate(editorData)).toEqual({
      ...completeFields,
      aktiv: false,
      b2c_mode: "hidden",
    });
  });

  it("keeps every editable field when publishing", () => {
    expect(buildProduktUpdate(editorData, { aktiv: true, b2c_mode: "visible" })).toEqual({
      ...completeFields,
      aktiv: true,
      b2c_mode: "visible",
    });
  });

  it("keeps every editable field when hiding a published product", () => {
    expect(buildProduktUpdate({ ...editorData, aktiv: true, b2c_mode: "visible" }, {
      aktiv: false,
      b2c_mode: "hidden",
    })).toEqual({
      ...completeFields,
      aktiv: false,
      b2c_mode: "hidden",
    });
  });

  it("reports every missing publication requirement", () => {
    expect(publicationMissing({ ...editorData, name: "", preis: 0, kategorie_id: null }, 0)).toEqual([
      "Добавьте фото",
      "Укажите цену",
      "Выберите категорию",
      "Укажите название",
    ]);
  });
});
