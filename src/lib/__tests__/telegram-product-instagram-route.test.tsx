import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";

const source = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");
const productRoute = "src/app/(telegram)/tg/admin/produkte/[id]/page.tsx";
const instagramRoute = "src/app/(telegram)/tg/admin/produkte/[id]/instagram/page.tsx";

it("loads the Instagram archive only on the product Instagram route", () => {
  const editor = source(productRoute);

  expect(editor).not.toContain("instagramPostsAlle");
  expect(editor).not.toContain("ProduktInstagramPanel");
  expect(existsSync(resolve(process.cwd(), instagramRoute))).toBe(true);

  const instagram = source(instagramRoute);
  expect(instagram).toContain("getWebAppSession");
  expect(instagram).toContain("instagramPostsAlle");
  expect(instagram).toContain("ProduktInstagramPanel");
});

it("offers Instagram association from the optional product details", () => {
  const editor = source("src/app/(telegram)/tg/admin/produkte/[id]/editor-client.tsx");

  expect(editor).toContain("/tg/admin/produkte/${f.id}/instagram");
  expect(editor).toContain("Instagram-посты");
});
