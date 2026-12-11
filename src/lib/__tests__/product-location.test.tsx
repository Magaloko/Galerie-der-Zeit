import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { normalizeProductLocation, productLocationLabel } from "@/lib/product-location";
import { ProduktUpdateSchema } from "@/lib/utils/validierung";
import { ProductDeliveryNote } from "@/components/produkte/product-delivery-note";
import { ProductLocationNote } from "@/components/produkte/product-location";

it.each([undefined, null, "", "unknown", "Vienna", { address: "private" }])("hides unconfirmed locations (%j)", value => {
  expect(normalizeProductLocation(value)).toBe("unknown");
  expect(productLocationLabel(value, true)).toBe("");
  expect(productLocationLabel(value, false)).toBe("");
  expect(renderToStaticMarkup(<ProductLocationNote location={value} />)).toBe("");
  expect(renderToStaticMarkup(<ProductLocationNote location={value} available telegram />)).toBe("");
});
it("distinguishes current dispatch location from product origin without asserting reserved stock available", () => {
  expect(productLocationLabel("almaty", true)).toBe("В наличии в Алматы");
  expect(productLocationLabel("austria", true)).toBe("Отправка из Австрии");
  expect(productLocationLabel("almaty", false)).toBe("Местонахождение: Алматы");
});
it("validates explicit location edits and preserves omission in partial updates", () => {
  expect(ProduktUpdateSchema.parse({ versandstandort: "austria" })).toHaveProperty("versandstandort", "austria");
  expect(ProduktUpdateSchema.safeParse({ versandstandort: "arbitrary" }).success).toBe(false);
  expect(ProduktUpdateSchema.parse({ name: "Часы" })).not.toHaveProperty("versandstandort");
});
it.each(["almaty", "austria", "unknown"] as const)("uses factual delivery text for %s", location => {
  const html = renderToStaticMarkup(<ProductDeliveryNote location={location} />);
  expect(html).toContain(location === "almaty" ? "Товар находится в Алматы" : location === "austria" ? "Товар находится в Австрии" : "Местонахождение этого предмета уточним");
  expect(html).not.toContain("Обычно отправляем из Австрии");
});
