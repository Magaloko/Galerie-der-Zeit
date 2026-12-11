// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { MiniAppTabBar } from "@/app/(telegram)/tg/tab-bar";

const { navigation } = vi.hoisted(() => ({ navigation: { pathname: "/tg" } }));

vi.mock("next/navigation", () => ({ usePathname: () => navigation.pathname }));
vi.mock("@/lib/cart", () => ({ useCart: (selector: (state: { items: never[] }) => unknown) => selector({ items: [] }) }));
vi.mock("@/app/(telegram)/tg/fx", () => ({ haptic: vi.fn() }));

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ role: "guest", vip: false }) }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it.each(["/tg/admin/produkte/produkt-1", "/tg/admin/produkte/produkt-1/instagram"])("hides navigation while editing %s", pathname => {
  navigation.pathname = pathname;

  render(<MiniAppTabBar />);

  expect(screen.queryByRole("navigation", { name: "Mini-App Navigation" })).not.toBeInTheDocument();
});
