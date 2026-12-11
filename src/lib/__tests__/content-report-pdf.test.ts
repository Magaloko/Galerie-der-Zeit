import { describe, expect, it } from "vitest";
import { reportPdf } from "@/lib/content-agent/report";

describe("content report PDF export", () => {
  it.each([
    ["mobile", "419.53 595.28"],
    ["landscape", "841.89 595.28"],
  ] as const)("prints %s PDF with an embedded Cyrillic font", async (layout, dimensions) => {
    const pdf = await reportPdf("Винтажные кольца", "Тестовый отчёт.\n\n".repeat(120), layout);
    const document = pdf.toString("latin1");
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(document).toContain(`/MediaBox [0 0 ${dimensions}]`);
    expect(document).toContain("/FontFile2");
    expect(document).toContain("/ToUnicode");
    expect(document.match(/\/Type \/Page\b/g)?.length).toBeGreaterThan(1);
  });
});
