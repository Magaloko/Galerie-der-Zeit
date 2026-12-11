// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, expect, it, vi } from "vitest";
import { TelegramAuthGate, TelegramBotLinkProvider } from "@/app/(telegram)/tg/auth-gate";

vi.mock("next/navigation", () => ({ useRouter: () => router }));
const router = { refresh: vi.fn() };
afterEach(cleanup);

it("offers the configured bot and the public catalog to an ordinary browser", async () => {
  const botUrl = "https://t.me/galerie_test_bot?start=menu";
  render(
    <TelegramBotLinkProvider botUrl={botUrl}>
      <TelegramAuthGate><p>Private order details</p></TelegramAuthGate>
    </TelegramBotLinkProvider>,
  );
  expect(await screen.findByRole("link", { name: "Открыть бота в Telegram" })).toHaveAttribute("href", botUrl);
  expect(screen.getByRole("link", { name: "Открыть каталог на сайте" })).toHaveAttribute("href", "/katalog");
  expect(screen.queryByText("Private order details")).not.toBeInTheDocument();
});

it("preserves the product context in the browser without assuming a bot is configured", async () => {
  render(
    <TelegramAuthGate browserHref="/katalog/silver-ring" browserLabel="Открыть предмет на сайте">
      <p>Product inside Telegram</p>
    </TelegramAuthGate>,
  );
  expect(await screen.findByRole("link", { name: "Открыть предмет на сайте" })).toHaveAttribute("href", "/katalog/silver-ring");
  expect(screen.queryByRole("link", { name: "Открыть бота в Telegram" })).not.toBeInTheDocument();
});
