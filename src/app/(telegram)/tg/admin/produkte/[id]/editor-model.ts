import type { ProductLocation } from "@/lib/product-location";
import type { ProduktUpdateInput } from "@/lib/utils/validierung";

type Currency = NonNullable<ProduktUpdateInput["waehrung"]>;
type Zustand = NonNullable<ProduktUpdateInput["zustand"]>;
type B2cMode = NonNullable<ProduktUpdateInput["b2c_mode"]>;

export interface ProduktEditorData {
  name: string;
  preis: number;
  originalpreis: number | null;
  waehrung: Currency;
  kurzbeschreibung: string | null;
  beschreibung: string | null;
  kategorie_id: number | null;
  zustand: Zustand;
  era: string | null;
  material: string | null;
  herkunft: string | null;
  versandstandort?: ProductLocation;
  lagerbestand: number;
  featured: boolean;
  tags: string[];
  aktiv: boolean;
  b2c_mode: B2cMode;
}

export type ProduktEditorVisibility = Pick<ProduktEditorData, "aktiv" | "b2c_mode">;

export function buildProduktUpdate(
  data: ProduktEditorData,
  visibility: ProduktEditorVisibility = data,
): ProduktUpdateInput {
  return {
    name: data.name,
    preis: data.preis,
    originalpreis: data.originalpreis,
    waehrung: data.waehrung,
    kurzbeschreibung: data.kurzbeschreibung ?? undefined,
    beschreibung: data.beschreibung ?? undefined,
    kategorie_id: data.kategorie_id,
    zustand: data.zustand,
    era: data.era ?? undefined,
    material: data.material ?? undefined,
    herkunft: data.herkunft ?? undefined,
    ...(data.versandstandort !== undefined ? { versandstandort: data.versandstandort } : {}),
    lagerbestand: data.lagerbestand,
    featured: data.featured,
    tags: data.tags,
    aktiv: visibility.aktiv,
    b2c_mode: visibility.b2c_mode,
  };
}

export function productInputName(name: string): string {
  return /^(?:Черновик\s*·|Новый товар \(черновик\)$)/i.test(name.trim()) ? "" : name;
}

export function publicationMissing(data: Pick<ProduktEditorData, "name" | "preis" | "kategorie_id">, imageCount: number): string[] {
  return [
    imageCount === 0 ? "Добавьте фото" : null,
    (!Number.isFinite(Number(data.preis)) || Number(data.preis) <= 1) ? "Укажите цену" : null,
    (!Number.isInteger(data.kategorie_id) || Number(data.kategorie_id) <= 0) ? "Выберите категорию" : null,
    !productInputName(data.name).trim() ? "Укажите название" : null,
  ].filter((message): message is string => message !== null);
}
