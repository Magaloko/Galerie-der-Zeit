// @vitest-environment jsdom
import React from 'react';
import { render, screen, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { mkdirSync, writeFileSync } from 'node:fs';
const m = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }), redirect: (path: string) => { throw new Error(`redirect:${path}`); } }));
vi.mock('@/lib/vip/auth', () => ({ requireVipAdmin: async () => ({ id: 'admin' }) }));
vi.mock('@/lib/db/leads', () => ({ leadsListe: m.list }));
vi.mock('@/app/(telegram)/tg/auth-gate', () => ({ TelegramAuthGate: ({ children }: { children: React.ReactNode }) => children }));
import InboxPage from '@/app/(telegram)/tg/admin/inbox/page';
const items = [
  { id: 'one', quelle: 'telegram', kontakt_name: 'Xerox', status: 'neu', erstellt_am: '2026-05-28T12:00:00Z', aktualisiert_am: '2026-05-28T12:00:00Z', vorschau: '/ start | telegram_link_token | | ------------------ private-token', prioritaet: 'normal' },
  { id: 'two', quelle: 'kontaktanfrage', kontakt_name: 'Audit Test', status: 'gelesen', erstellt_am: '2026-05-25T12:00:00Z', betreff: 'Audit', vorschau: 'Funktionstest Audit-Skript.', prioritaet: 'normal' },
  { id: 'three', quelle: 'kontaktanfrage', kontakt_name: 'Янв', status: 'in_arbeit', erstellt_am: '2026-05-26T12:00:00Z', vorschau: 'Здравствуйте! Можно посмотреть фотографии вазы?', zugewiesen_an: 'admin', zugewiesen_an_name: 'Мария', prioritaet: 'hoch' },
];
beforeEach(() => { m.list.mockReset(); m.list.mockResolvedValue({ items, gesamt: 43, seite: 1, seiten: 3 }); });
afterEach(cleanup);
it('turns the supplied screenshot into compact conversation rows with understandable sources', async () => {
  const page = await InboxPage({});
  if (process.env.GDT_UI_FIXTURE === '1') {
    mkdirSync('.vitest', { recursive: true });
    m.list.mockResolvedValueOnce({ items, gesamt: 3, seite: 1, seiten: 1 });
    const fixture = await InboxPage({});
    writeFileSync('.vitest/crm-inbox.html', renderToStaticMarkup(<div className="tg-admin">{fixture}</div>));
  }
  const { container } = render(page);
  expect(screen.getByRole('heading', { name: 'Сообщения' })).toBeInTheDocument();
  expect(container.querySelectorAll('.tg-inbox-row')).toHaveLength(3);
  expect(screen.getAllByRole('button', { name: /^Удалить диалог с / })).toHaveLength(3);
  expect(container.querySelector('.tg-inbox-row button')).toBeNull();
  expect(container.querySelectorAll('.tg-inbox-row-meta > span:first-child')).toHaveLength(3);
  expect(container.querySelector('.tg-inbox-list')).toHaveTextContent('Сайт');
  expect(screen.queryByText(/telegram_link_token/)).not.toBeInTheDocument();
  expect(screen.queryByText(/private-token/)).not.toBeInTheDocument();
  expect(screen.getByText(/Запуск бота/)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /Следующая/ })).toHaveAttribute('href', expect.stringContaining('page=2'));
  expect(screen.getByText(/1–3 из 43/)).toBeInTheDocument();
});
it('searches all server records and retains filters when paging', async () => {
  render(await InboxPage({ searchParams: Promise.resolve({ view: 'mine', q: 'ваза', source: 'telegram', page: '2' }) }));
  expect(m.list).toHaveBeenCalledWith(expect.objectContaining({ meine_user_id: 'admin', suche: 'ваза', quelle: 'telegram', seite: 2, status: 'offen', sortierung: 'aktualisiert' }));
  expect(screen.getByRole('link', { name: /Следующая/ }).getAttribute('href')).toContain('source=telegram');
});
it('filters unassigned conversations on the server', async () => {
  render(await InboxPage({ searchParams: Promise.resolve({ view: 'unassigned' }) }));
  expect(m.list).toHaveBeenCalledWith(expect.objectContaining({ unzugewiesen: true, status: 'offen' }));
});
it('normalizes malformed filters and pagination', async () => {
  render(await InboxPage({ searchParams: Promise.resolve({ view: 'fake', page: '-4', source: 'fake' }) }));
  expect(m.list).toHaveBeenCalledWith(expect.objectContaining({ seite: 1, status: 'offen', quelle: undefined }));
});
it('distinguishes no search matches from an empty inbox', async () => {
  m.list.mockResolvedValue({ items: [], gesamt: 0, seite: 1, seiten: 0 });
  render(await InboxPage({ searchParams: Promise.resolve({ q: 'nothing' }) }));
  expect(screen.getByText('Ничего не найдено')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Сбросить фильтры' })).toHaveAttribute('href', '/tg/admin/inbox');
});

it('provides an all-conversations view including answered and closed records', async () => {
  render(await InboxPage({ searchParams: Promise.resolve({ view:'all' }) }));
  expect(m.list).toHaveBeenCalledWith(expect.objectContaining({ status:'alle' }));
  expect(screen.getByRole('link', { name:/^Все/ })).toHaveAttribute('aria-current','page');
});

it('returns to the last remaining page after deleting its final conversation, preserving filters', async () => {
  m.list.mockResolvedValue({ items: [], gesamt: 20, seite: 2, seiten: 1 });
  await expect(InboxPage({ searchParams: Promise.resolve({ view: 'mine', source: 'telegram', q: 'test', page: '2' }) }))
    .rejects.toThrow('redirect:/tg/admin/inbox?view=mine&q=test&source=telegram');
});
