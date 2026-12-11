// @vitest-environment jsdom
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, expect, it, vi } from "vitest";
import { ProduktRow } from "@/app/(telegram)/tg/admin/produkte/produkt-row";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("next/link", () => ({
  default: ({ href, ...props }: React.ComponentProps<"a"> & { href: string }) => <a href={href} {...props} />,
}));
vi.mock("@/app/(telegram)/tg/admin/actions", () => ({
  produktSchnellEditAction: vi.fn(),
  produktReservierungTgAction: vi.fn(),
  produktInKanalTgAction: vi.fn(),
}));
vi.mock("@/app/(telegram)/tg/fx", () => ({ haptic: vi.fn() }));

afterEach(cleanup);

const base = {
  artikelCode: "V-0042",
  preis: 39_000,
  waehrung: "KZT",
  lagerbestand: 1,
  bildUrl: null,
  verkauft: false,
  reserviert: false,
};

it("renders product names and metadata with readable app typography", () => {
  render(<ProduktRow {...base} id="draft" name="Клипсы синие в серебре" aktiv={false} />);

  expect(screen.getByText("Клипсы синие в серебре")).toHaveStyle({
    fontFamily: "var(--font-sans)",
    fontSize: "16px",
    fontWeight: "600",
    color: "var(--tg-app-text)",
  });
  expect(screen.getByText(/V-0042/)).toHaveStyle({
    fontSize: "13px",
    color: "var(--tg-app-label)",
  });
});

it("names every product status instead of relying on tiny symbols", () => {
  render(<>
    <ProduktRow {...base} id="active" name="Активный товар" aktiv />
    <ProduktRow {...base} id="draft" name="Черновой товар" aktiv={false} />
    <ProduktRow {...base} id="sold" name="Проданный товар" aktiv={false} verkauft />
    <ProduktRow {...base} id="reserved" name="Забронированный товар" aktiv reserviert />
  </>);

  expect(screen.getAllByText("Активен")).toHaveLength(2);
  expect(screen.getByText("Черновик")).toBeVisible();
  expect(screen.getByText("Продан")).toBeVisible();
  expect(screen.getByText("Бронь")).toBeVisible();
});
