// @vitest-environment jsdom
import React from "react";
import { expect, it, vi, afterEach } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
const m = vi.hoisted(() => ({ auth: vi.fn(), create: vi.fn() }));
vi.mock("@/lib/vip/auth", () => ({ requireVipAdmin: m.auth }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/app/(telegram)/tg/auth-gate", () => ({ TelegramAuthGate: ({ children }: { children: React.ReactNode }) => children }));
vi.mock("@/app/(telegram)/tg/admin/actions", () => ({ produktNeuAnlegenTgAction: m.create }));
vi.mock("@/app/(telegram)/tg/fx", () => ({ haptic: vi.fn() }));
vi.mock("@/app/(telegram)/tg/admin/_ui", () => ({ AdminBack: () => null, AdminNotAllowed: () => <p>Нет прав</p> }));
import Page from "@/app/(telegram)/tg/admin/produkte/neu/page";
afterEach(() => { cleanup(); vi.resetAllMocks(); });
it("renders photo-first instructions without creating a draft on GET", async () => {
  m.auth.mockResolvedValue({ id: "admin" });
  render(await Page());
  expect(screen.getByText(/одним альбомом/)).toBeVisible();
  expect(screen.getByText(/120 EUR/)).toBeVisible();
  expect(screen.getByRole("button", { name: "Новый товар" })).toBeVisible();
  expect(m.create).not.toHaveBeenCalled();
});
it("denies revoked or missing admin bindings", async () => {
  m.auth.mockResolvedValue(null);
  render(await Page());
  expect(screen.getByText("Нет прав")).toBeVisible();
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
  expect(m.create).not.toHaveBeenCalled();
});
