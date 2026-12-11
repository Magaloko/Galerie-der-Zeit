// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { InterestButton } from "@/app/(telegram)/tg/vip/interest-button";
import { VipToggle } from "@/app/(telegram)/tg/admin/kunden/[id]/vip-toggle";
import { MiniAppTabBar } from "@/app/(telegram)/tg/tab-bar";
import { TelegramAuthGate } from "@/app/(telegram)/tg/auth-gate";
const { interest, membership, refresh } = vi.hoisted(() => ({ interest: vi.fn(), membership: vi.fn(), refresh: vi.fn() }));
const router = { refresh };
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/tg" }));
vi.mock("@/app/(telegram)/tg/vip/actions", () => ({ setVipInterestAction: interest }));
vi.mock("@/app/(telegram)/tg/admin/kunden/[id]/vip-actions", () => ({ setVipMembershipAction: membership }));
beforeEach(() => { vi.clearAllMocks(); interest.mockResolvedValue({ ok: true }); membership.mockResolvedValue({ ok: true }); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
it("requires confirmation for membership changes and displays refreshed state", async () => {
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  const view = render(<VipToggle customerId="customer" active={false} linked />);
  fireEvent.click(screen.getByRole("switch"));
  expect(membership).not.toHaveBeenCalled();
  confirm.mockReturnValue(true);
  fireEvent.click(screen.getByRole("switch"));
  await waitFor(() => expect(membership).toHaveBeenCalledWith("customer", true));
  await waitFor(() => expect(refresh).toHaveBeenCalled());
  view.rerender(<VipToggle customerId="customer" active linked />);
  expect(screen.getByRole("switch")).toBeChecked();
});
it("disables grant for an unlinked customer", () => {
  render(<VipToggle customerId="customer" active={false} linked={false} />);
  expect(screen.getByRole("switch")).toBeDisabled();
});
it("allows revoking active membership while Telegram is unlinked", async () => {
  vi.spyOn(window, "confirm").mockReturnValue(true);
  render(<VipToggle customerId="customer" active linked={false} />);
  expect(screen.getByRole("switch")).toBeEnabled();
  fireEvent.click(screen.getByRole("switch"));
  await waitFor(() => expect(membership).toHaveBeenCalledWith("customer", false));
});
it("refreshes guest-first navigation after successful auth on the same pathname", async () => {
  let authenticate!: (response: Response) => void;
  const auth = new Promise<Response>(resolve => { authenticate = resolve; });
  let signedIn = false;
  vi.stubGlobal("Telegram", { WebApp: { initData: "auth_date=123", initDataUnsafe: { user: { id: 42 } }, ready() {}, expand() {} } });
  vi.stubGlobal("fetch", async (url: string) => url === "/api/telegram/auth" ? auth : new Response(JSON.stringify(signedIn ? { role: "customer", vip: true } : { role: "guest", vip: false })));
  render(<><MiniAppTabBar /><TelegramAuthGate><p>Authenticated</p></TelegramAuthGate></>);
  await act(async () => {});
  expect(screen.queryByRole("link", { name: "VIP" })).not.toBeInTheDocument();
  await act(async () => { signedIn = true; authenticate(new Response(JSON.stringify({ role: "customer" }))); });
  expect(await screen.findByText("Authenticated")).toBeInTheDocument();
  expect(await screen.findByRole("link", { name: "VIP" })).toHaveAttribute("href", "/tg/vip");
});
it("sends the explicit desired interest state and exposes server errors", async () => {
  interest.mockResolvedValue({ ok: false, error: "Карточка недоступна" });
  render(<InterestButton previewId="preview" interested={false} />);
  fireEvent.click(screen.getByRole("button", { name: "Интересно" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Карточка недоступна");
  expect(interest).toHaveBeenCalledWith("preview", true);
});
it("allows retracting an active interest", async () => {
  render(<InterestButton previewId="preview" interested />);
  fireEvent.click(screen.getByRole("button", { name: "Отменить интерес" }));
  await waitFor(() => expect(interest).toHaveBeenCalledWith("preview", false));
});
it.each([
  { role: "customer", vip: true, visible: true },
  { role: "customer", vip: false, visible: false },
  { role: "guest", vip: true, visible: false },
  { role: "admin", vip: true, visible: false },
])("shows VIP navigation only for an active customer: $role / $vip", async ({ role, vip, visible }) => {
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ role, vip }) });
  vi.stubGlobal("fetch", fetchMock);
  render(<MiniAppTabBar />);
  await waitFor(() => expect(fetchMock).toHaveBeenCalled());
  if (visible) expect(await screen.findByRole("link", { name: "VIP" })).toHaveAttribute("href", "/tg/vip");
  else await waitFor(() => expect(screen.queryByRole("link", { name: "VIP" })).not.toBeInTheDocument());
});
