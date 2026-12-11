import { describe, expect, it } from "vitest";
import { adminReportHelpText, parseAdminReportKind } from "@/lib/telegram/admin-reports";

describe("Telegram Admin Reports", () => {
  it("ordnet Report-Aliase stabil zu", () => {
    expect(parseAdminReportKind(undefined)).toBe("summary");
    expect(parseAdminReportKind("sales")).toBe("sales");
    expect(parseAdminReportKind("продажи")).toBe("sales");
    expect(parseAdminReportKind("ops")).toBe("ops");
    expect(parseAdminReportKind("inventory")).toBe("inventory");
    expect(parseAdminReportKind("склад")).toBe("inventory");
    expect(parseAdminReportKind("leads")).toBe("leads");
    expect(parseAdminReportKind("клиенты")).toBe("leads");
    expect(parseAdminReportKind("unknown")).toBe("summary");
  });

  it("nennt alle Admin-Report-Kommandos in der Hilfe", () => {
    const help = adminReportHelpText();

    expect(help).toContain("/report");
    expect(help).toContain("/report sales");
    expect(help).toContain("/report ops");
    expect(help).toContain("/report inventory");
    expect(help).toContain("/report leads");
  });
});

