import { describe, expect, it } from "vitest";
import {
  isSafeOperatorPath,
  operatorCallbackFromReferer,
  resolvePostLoginTarget,
} from "@/lib/admin-view";

describe("operator login target", () => {
  it("uses /app as the default admin view", () => {
    expect(resolvePostLoginTarget("admin", null, "app")).toBe("/app");
  });

  it("respects the saved classic view", () => {
    expect(resolvePostLoginTarget("superadmin", undefined, "classic")).toBe("/admin");
  });

  it("preserves safe operator deep links", () => {
    expect(resolvePostLoginTarget("admin", "/admin/coupons", "app"))
      .toBe("/admin/coupons");
    expect(resolvePostLoginTarget("admin", "/app/produkte/neu?copy=1", "classic"))
      .toBe("/app/produkte/neu?copy=1");
  });

  it("rejects external and non-operator callbacks", () => {
    expect(isSafeOperatorPath("//evil.example/admin")).toBe(false);
    expect(isSafeOperatorPath("https://evil.example/admin")).toBe(false);
    expect(isSafeOperatorPath("/kunde")).toBe(false);
    expect(resolvePostLoginTarget("admin", "//evil.example", "app")).toBe("/app");
  });

  it("extracts only safe operator callbacks from the login referer", () => {
    expect(operatorCallbackFromReferer(
      "https://galerie.example/login?callbackUrl=%2Fadmin%2Fcoupons",
    )).toBe("/admin/coupons");
    expect(operatorCallbackFromReferer(
      "https://galerie.example/login?callbackUrl=https%3A%2F%2Fevil.example",
    )).toBeNull();
    expect(operatorCallbackFromReferer("not a URL")).toBeNull();
  });

  it("keeps affiliate and customer role homes", () => {
    expect(resolvePostLoginTarget("affiliate", "/admin", "app")).toBe("/affiliate");
    expect(resolvePostLoginTarget("customer", "/app", "classic")).toBe("/kunde");
  });
});
