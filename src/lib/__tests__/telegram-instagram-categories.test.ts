import { describe, expect, it } from "vitest";
import {
  buildInstagramCategoryTree,
  formatInstagramCategoryName,
  parseInstagramCategoryName,
} from "@/lib/utils/instagram-categories";

describe("instagram 2-level categories", () => {
  it("parses and formats parent › child names cleanly", () => {
    expect(parseInstagramCategoryName("Декор")).toEqual({
      parentName: null,
      label: "Декор",
      fullName: "Декор",
    });
    expect(parseInstagramCategoryName("Декор › Подсвечники")).toEqual({
      parentName: "Декор",
      label: "Подсвечники",
      fullName: "Декор › Подсвечники",
    });
    expect(parseInstagramCategoryName("Декор -> Подсвечники".replace("->", "→"))).toEqual({
      parentName: "Декор",
      label: "Подсвечники",
      fullName: "Декор › Подсвечники",
    });
    expect(formatInstagramCategoryName("Подсвечники", "Декор")).toBe("Декор › Подсвечники");
    expect(formatInstagramCategoryName("Декор › Подсвечники", "Декор")).toBe("Декор › Подсвечники");
    expect(formatInstagramCategoryName("Декор", null)).toBe("Декор");
  });

  it("groups subcategories under their parent and sums totalCount", () => {
    const tree = buildInstagramCategoryTree([
      { id: 1, name: "Посуда", slug: "posuda", anzahl: 5 },
      { id: 2, name: "Декор", slug: "dekor", anzahl: 1 },
      { id: 3, name: "Декор › Подсвечники", slug: "dekor-podsvechniki", anzahl: 4 },
      { id: 4, name: "Декор › Вазы", slug: "dekor-vazy", anzahl: 2 },
    ]);

    expect(tree).toEqual([
      { id: 1, name: "Посуда", slug: "posuda", directCount: 5, totalCount: 5, children: [] },
      {
        id: 2,
        name: "Декор",
        slug: "dekor",
        directCount: 1,
        totalCount: 7,
        children: [
          { id: 3, name: "Декор › Подсвечники", label: "Подсвечники", slug: "dekor-podsvechniki", anzahl: 4 },
          { id: 4, name: "Декор › Вазы", label: "Вазы", slug: "dekor-vazy", anzahl: 2 },
        ],
      },
    ]);
  });
});
