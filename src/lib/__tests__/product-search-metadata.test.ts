// @vitest-environment node
import { expect, it } from "vitest";
import { productMetadata } from "@/lib/seo/product-metadata";

it("gives a sparse product a factual description and its own share image", () => {
  const metadata = productMetadata({ slug: "pendant", name: " Подвеска ", image: "https://images.example.test/pendant.jpg" });
  expect(metadata.description).toContain("Подвеска");
  expect(metadata.description).toContain("Казахстан");
  expect(metadata.description).not.toMatch(/золот|серебр|сертификат|Алматы/i);
  expect(metadata.openGraph).toHaveProperty("images.0.url", "https://images.example.test/pendant.jpg");
  expect(metadata.alternates?.canonical).toBe("/katalog/pendant");
});

it("keeps the written description while omitting a stale caption price", () => {
  const metadata = productMetadata({ slug: "pearls", name: "Жемчуг", title: "Жемчуг Акойя", description: "Длина 46 см\n1000€" });
  expect(metadata.title).toBe("Жемчуг Акойя");
  expect(metadata.description).toBe("Длина 46 см");
});
