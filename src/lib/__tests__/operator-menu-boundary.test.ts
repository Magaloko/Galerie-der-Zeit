import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const PAGE = resolve(process.cwd(), "src/app/app/(today)/menu/page.tsx");
const CLIENT = resolve(process.cwd(), "src/app/app/(today)/menu/menu-client.tsx");

describe("operator menu boundary", () => {
  it("partitions the resolved menu on the server", () => {
    const source = readFileSync(PAGE, "utf8");
    expect(source).toContain("partitionOperatorMenu");
    expect(source).toContain("coreGroups");
    expect(source).toContain("advancedGroups");
  });

  it("renders advanced modules in a closed disclosure", () => {
    const source = readFileSync(CLIENT, "utf8");
    expect(source).toContain("Дополнительно");
    expect(source).toContain("advancedGroups.length > 0");
    expect(source).toMatch(/<details(?![^>]*\sopen)[^>]*>/);
  });
});
