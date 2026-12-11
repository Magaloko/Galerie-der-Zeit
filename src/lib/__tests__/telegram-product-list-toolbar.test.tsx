// @vitest-environment jsdom
import React from "react";
import { cleanup, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, expect, it, vi } from "vitest";
import TgAdminProdukte from "@/app/(telegram)/tg/admin/produkte/page";
import { produkteListe } from "@/lib/db/produkte";

vi.mock("next/link", () => ({
  default: ({ href, ...props }: React.ComponentProps<"a"> & { href: string }) => <a href={href} {...props} />,
}));
vi.mock("@/lib/telegram/webapp-session", () => ({
  getWebAppSession: vi.fn().mockResolvedValue({ role: "admin" }),
}));
vi.mock("@/app/(telegram)/tg/auth-gate", () => ({
  TelegramAuthGate: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock("@/app/(telegram)/tg/admin/_ui", () => ({
  AdminBack: () => null,
  AdminHeader: () => <h1>Товары</h1>,
  AdminEmpty: ({ text }: { text: string }) => <p>{text}</p>,
  AdminNotAllowed: () => <p>Нет доступа</p>,
}));
vi.mock("@/lib/db/produkte", () => ({
  produkteListe: vi.fn().mockResolvedValue({ items: [] }),
}));
vi.mock("@/app/(telegram)/tg/admin/produkte/produkt-neu-button", () => ({
  ProduktNeuButton: () => null,
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.mocked(produkteListe).mockReset().mockResolvedValue({ items: [], gesamt: 0, seite: 1, limit: 30, seiten: 0 });
});

it("renders a readable search field and touch-sized filter controls", async () => {
  render(await TgAdminProdukte({ searchParams: Promise.resolve({}) }));

  const search = screen.getByRole("searchbox", { name: "Поиск товаров" });
  expect(search).toHaveClass("tg-editor-control", "min-h-12");
  expect(search).toHaveStyle({ fontSize: "16px", color: "var(--tg-app-text)" });

  for (const label of ["Все", "Активные", "Черновики", "Бронь", "Проданные", "Архив"]) {
    expect(screen.getByRole("link", { name: label })).toHaveClass("min-h-11");
  }
  expect(screen.getByRole("link", { name: "Все" })).toHaveClass("tg-editor-chip--active");
});

it('loads only archived products and preserves the archive filter through paging and search', async () => {
  vi.mocked(produkteListe).mockResolvedValueOnce({ items: [], gesamt: 65, seite: 2, limit: 30, seiten: 3 });
  render(await TgAdminProdukte({ searchParams: Promise.resolve({ q: 'чай', status: 'archiv', page: '2' }) }));
  expect(produkteListe).toHaveBeenLastCalledWith({ seite: 2, limit: 30, suche: 'чай', status: undefined, archiv: true });
  const archive = screen.getByRole('link', { name: 'Архив' });
  expect(archive).toHaveAttribute('aria-current', 'page');
  expect(archive).toHaveClass('tg-editor-chip--active');
  const search = screen.getByRole('searchbox', { name: 'Поиск товаров' });
  expect(search.closest('form')?.querySelector('input[name="status"]')).toHaveValue('archiv');
  const nav = within(screen.getByRole('navigation', { name: 'Страницы товаров' }));
  const url = new URL(nav.getByRole('link', { name: 'Страница 3' }).getAttribute('href')!, 'https://example.test');
  expect(url.searchParams.get('status')).toBe('archiv');
  expect(url.searchParams.get('q')).toBe('чай');
});

it('keeps search and status when paging beyond the first 30 products', async () => {
  vi.mocked(produkteListe).mockResolvedValueOnce({ items: [], gesamt: 65, seite: 2, limit: 30, seiten: 3 });
  render(await TgAdminProdukte({ searchParams: Promise.resolve({ q: 'ваза', status: 'aktiv', page: '2' }) }));
  expect(produkteListe).toHaveBeenLastCalledWith({ seite: 2, limit: 30, suche: 'ваза', status: 'aktiv' });
  const href = screen.getByRole('link', { name: 'Далее' }).getAttribute('href')!;
  const url = new URL(href, 'https://example.test');
  expect(url.searchParams.get('q')).toBe('ваза');
  expect(url.searchParams.get('status')).toBe('aktiv');
  expect(url.searchParams.get('page')).toBe('3');
});

it('shows a retryable error instead of claiming the catalogue is empty', async () => {
  vi.mocked(produkteListe).mockRejectedValueOnce(new Error('offline'));
  render(await TgAdminProdukte({ searchParams: Promise.resolve({}) }));
  expect(screen.getByRole('alert')).toHaveTextContent('Не удалось загрузить');
  expect(screen.queryByText('Ничего не найдено.')).not.toBeInTheDocument();
});

it('offers all four numbered pages with preserved filters and a current-page marker', async () => {
  vi.mocked(produkteListe).mockResolvedValueOnce({ items: [], gesamt: 97, seite: 2, limit: 30, seiten: 4 });
  render(await TgAdminProdukte({ searchParams: Promise.resolve({ q: 'ваза & чай', status: 'reserviert', page: '2' }) }));
  const nav = screen.getByRole('navigation', { name: 'Страницы товаров' });
  expect(nav).toHaveClass('flex-wrap');
  for (const page of [1, 2, 3, 4]) {
    const link = within(nav).getByRole('link', { name: `Страница ${page}` });
    const url = new URL(link.getAttribute('href')!, 'https://example.test');
    expect(url.searchParams.get('q')).toBe('ваза & чай');
    expect(url.searchParams.get('status')).toBe('reserviert');
    expect(url.searchParams.get('page')).toBe(String(page));
    expect(link).toHaveClass('min-h-11', 'min-w-11');
    if (page === 2) expect(link).toHaveAttribute('aria-current', 'page');
    else expect(link).not.toHaveAttribute('aria-current');
  }
});

it('bounds large pagination to the first, nearby and final pages', async () => {
  vi.mocked(produkteListe).mockResolvedValueOnce({ items: [], gesamt: 3000000, seite: 50000, limit: 30, seiten: 100000 });
  render(await TgAdminProdukte({ searchParams: Promise.resolve({ page: '50000' }) }));
  const nav = within(screen.getByRole('navigation', { name: 'Страницы товаров' }));
  expect(nav.getAllByRole('link').length).toBeLessThanOrEqual(9);
  for (const page of [1, 49999, 50000, 50001, 100000]) {
    expect(nav.getByRole('link', { name: `Страница ${page}` })).toHaveTextContent(String(page));
  }
  expect(nav.getAllByText('…')).toHaveLength(2);
});

it('reloads the last available page when deletions make the requested page too high', async () => {
  vi.mocked(produkteListe)
    .mockResolvedValueOnce({ items: [], gesamt: 60, seite: 4, limit: 30, seiten: 2 })
    .mockResolvedValueOnce({ items: [], gesamt: 60, seite: 2, limit: 30, seiten: 2 });
  render(await TgAdminProdukte({ searchParams: Promise.resolve({ page: '4', q: 'ваза', status: 'aktiv' }) }));
  expect(produkteListe).toHaveBeenNthCalledWith(2, { seite: 2, limit: 30, suche: 'ваза', status: 'aktiv' });
  expect(screen.getByText('Страница 2 / 2')).toBeInTheDocument();
  const nav = within(screen.getByRole('navigation', { name: 'Страницы товаров' }));
  expect(nav.getByRole('link', { name: 'Страница 2' })).toHaveAttribute('aria-current', 'page');
  expect(nav.queryByRole('link', { name: 'Далее' })).not.toBeInTheDocument();
});

it('keeps navigation back to page one when a later page becomes completely empty', async () => {
  vi.mocked(produkteListe)
    .mockResolvedValueOnce({ items: [], gesamt: 0, seite: 4, limit: 30, seiten: 0 })
    .mockResolvedValueOnce({ items: [], gesamt: 0, seite: 1, limit: 30, seiten: 0 });
  render(await TgAdminProdukte({ searchParams: Promise.resolve({ page: '4' }) }));
  expect(produkteListe).toHaveBeenNthCalledWith(2, { seite: 1, limit: 30, suche: undefined, status: undefined });
  const nav = within(screen.getByRole('navigation', { name: 'Страницы товаров' }));
  expect(nav.getByRole('link', { name: 'Страница 1' })).toHaveAttribute('href', '/tg/admin/produkte?page=1');
  expect(screen.getByText('Страница 1 / 1')).toBeInTheDocument();
});
