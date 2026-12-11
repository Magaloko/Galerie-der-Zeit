import { describe, expect, it } from "vitest";
import { visitorDays } from "../db/visitor-analytics";
import { parseAdminReportKind, adminReportHelpText } from "../telegram/admin-reports";

describe("visitor report controls", () => {
  it("accepts only bounded report periods", () => {
    expect(["7", "30", "90"].map(visitorDays)).toEqual([7, 30, 90]);
    for (const value of [undefined, "999999", "0", "7; DROP TABLE", ["7"]]) expect(visitorDays(value)).toBe(30);
  });
  it("exposes visits reports and Russian aliases", () => {
    for (const alias of ["visits", "visitors", "посещения"]) expect(parseAdminReportKind(alias)).toBe("visits");
    expect(adminReportHelpText()).toContain("/report visits");
  });
});
