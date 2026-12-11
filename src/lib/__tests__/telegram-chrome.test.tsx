// @vitest-environment jsdom
import React from "react";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { TelegramChrome } from "@/app/(telegram)/telegram-chrome";

const { back } = vi.hoisted(() => ({ back: vi.fn() }));

vi.mock("next/navigation", () => ({
  usePathname: () => "/tg/admin/produkte/produkt-1",
  useRouter: () => ({ back }),
}));

beforeEach(() => {
  vi.useFakeTimers();
  delete (window as typeof window & { Telegram?: unknown }).Telegram;
  delete document.documentElement.dataset.tgTheme;
  delete document.documentElement.dataset.editorDirty;
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  delete (window as typeof window & { Telegram?: unknown }).Telegram;
  delete document.documentElement.dataset.tgTheme;
  delete document.documentElement.dataset.editorDirty;
});

it("applies Telegram dark mode when the WebApp SDK becomes available after mount", () => {
  render(<TelegramChrome />);

  (window as unknown as { Telegram?: unknown }).Telegram = {
    WebApp: {
      colorScheme: "dark",
      ready: vi.fn(),
      expand: vi.fn(),
      BackButton: { show: vi.fn(), hide: vi.fn(), onClick: vi.fn(), offClick: vi.fn() },
    },
  };

  act(() => vi.advanceTimersByTime(100));

  expect(document.documentElement).toHaveAttribute("data-tg-theme", "dark");
});

it.each([true, false])("asks before native back leaves a dirty product editor (accepted: %s)", (accepted) => {
  let nativeBack: (() => void) | undefined;
  const showConfirm = vi.fn();
  document.documentElement.dataset.editorDirty = "true";
  (window as unknown as { Telegram?: unknown }).Telegram = {
    WebApp: {
      ready: vi.fn(),
      expand: vi.fn(),
      showConfirm,
      BackButton: {
        show: vi.fn(), hide: vi.fn(),
        onClick: vi.fn((callback: () => void) => { nativeBack = callback; }),
        offClick: vi.fn(),
      },
    },
  };

  render(<TelegramChrome />);
  act(() => nativeBack?.());

  expect(showConfirm).toHaveBeenCalledTimes(1);
  expect(back).not.toHaveBeenCalled();
  const confirm = showConfirm.mock.calls[0]?.[1] as ((accepted: boolean) => void) | undefined;
  act(() => confirm?.(accepted));
  expect(back).toHaveBeenCalledTimes(accepted ? 1 : 0);
});

it.each([true, false])("uses browser confirmation when Telegram confirmation is unavailable (accepted: %s)", (accepted) => {
  let nativeBack: (() => void) | undefined;
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(accepted);
  document.documentElement.dataset.editorDirty = "true";
  (window as unknown as { Telegram?: unknown }).Telegram = {
    WebApp: {
      ready: vi.fn(), expand: vi.fn(),
      BackButton: {
        show: vi.fn(), hide: vi.fn(),
        onClick: vi.fn((callback: () => void) => { nativeBack = callback; }),
        offClick: vi.fn(),
      },
    },
  };
  render(<TelegramChrome />);
  act(() => nativeBack?.());
  expect(confirm).toHaveBeenCalledTimes(1);
  expect(back).toHaveBeenCalledTimes(accepted ? 1 : 0);
  confirm.mockRestore();
});

it("leaves a clean editor without asking", () => {
  let nativeBack: (() => void) | undefined;
  const showConfirm = vi.fn();
  (window as unknown as { Telegram?: unknown }).Telegram = {
    WebApp: {
      ready: vi.fn(),
      expand: vi.fn(),
      showConfirm,
      BackButton: {
        show: vi.fn(), hide: vi.fn(),
        onClick: vi.fn((callback: () => void) => { nativeBack = callback; }),
        offClick: vi.fn(),
      },
    },
  };

  render(<TelegramChrome />);
  act(() => nativeBack?.());

  expect(showConfirm).not.toHaveBeenCalled();
  expect(back).toHaveBeenCalledTimes(1);
});
