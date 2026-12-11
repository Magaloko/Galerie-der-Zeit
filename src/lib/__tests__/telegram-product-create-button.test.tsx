// @vitest-environment jsdom
import React from "react";
import { expect, it, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { ProduktNeuButton } from "@/app/(telegram)/tg/admin/produkte/produkt-neu-button";
const m = vi.hoisted(() => ({ create: vi.fn(), push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: m.push }) }));
vi.mock("@/app/(telegram)/tg/admin/actions", () => ({ produktNeuAnlegenTgAction: m.create }));
vi.mock("@/app/(telegram)/tg/fx", () => ({ haptic: vi.fn() }));
afterEach(() => { cleanup(); vi.resetAllMocks(); });
it("recovers after a transport failure and allows retry", async () => {
  m.create.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ ok: true, id: "p1" });
  render(<ProduktNeuButton />);
  fireEvent.click(screen.getByRole("button", { name: "Новый товар" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Не удалось создать черновик");
  expect(screen.getByRole("button")).toBeEnabled();
  fireEvent.click(screen.getByRole("button"));
  await waitFor(() => expect(m.push).toHaveBeenCalledWith("/tg/admin/produkte/p1"));
});
