// @vitest-environment jsdom
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { mkdirSync, writeFileSync } from 'node:fs';
import { render, screen, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { afterEach, expect, it, vi } from 'vitest';
import InboxPage from '@/app/(telegram)/tg/admin/inbox/page';
import AdminLayout from '@/app/(telegram)/tg/admin/layout';
import { AdminEmpty, AdminHeader } from '@/app/(telegram)/tg/admin/_ui';
import { LeadReplyClient } from '@/app/(telegram)/tg/admin/inbox/[id]/reply-client';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

vi.mock('@/lib/telegram/webapp-session', () => ({ getWebAppSession: async () => ({ role: 'admin' }) }));
vi.mock('@/lib/vip/auth', () => ({ requireVipAdmin: async () => ({ id: 'admin' }) }));
vi.mock('@/app/(telegram)/tg/auth-gate', () => ({ TelegramAuthGate: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock('@/lib/db/leads', () => ({ leadsListe: async () => ({ items: [{
  id: 'lead-1', quelle: 'telegram', kontakt_name: 'Анна', kontakt_handle: null, kontakt_email: null,
  erstellt_am: '2026-09-24T08:00:00Z', prioritaet: 'normal', produkt_bild_url: null,
  produkt_name: null, betreff: 'Вопрос о вазе', vorschau: 'Можно посмотреть дополнительные фотографии?',
}], total: 1 }) }));
afterEach(cleanup);

it('labels the inline reply field for keyboard and assistive navigation', () => {
  const reply = <LeadReplyClient leadId="lead-1" channel="telegram" kontaktName="Анна" />;
  if (process.env.GDT_UI_FIXTURE === '1') {
    mkdirSync('.vitest', { recursive: true });
    writeFileSync('.vitest/admin-reply.html', renderToStaticMarkup(<div className="tg-admin"><main className="p-4">{reply}</main></div>));
  }
  render(reply);
  expect(screen.getByRole('textbox', { name: 'Ответить · Анна' })).toBeEnabled();
});

it('renders inbox with shared readable heading and native detail links', async () => {
  const page = await InboxPage({});
  if (process.env.GDT_UI_FIXTURE === '1') {
    mkdirSync('.vitest', { recursive: true });
    writeFileSync('.vitest/admin-inbox.html', renderToStaticMarkup(await AdminLayout({ children: page })));
  }
  render(page);
  expect(screen.getByRole('heading', { name: 'Сообщения' })).toHaveStyle({ fontFamily: 'var(--font-sans)' });
  expect(screen.getByText(/Можно посмотреть дополнительные фотографии/)).not.toHaveStyle({ fontStyle: 'italic' });
  expect(screen.getByRole('link', { name: /Анна/ })).toHaveAttribute('href', '/tg/admin/inbox/lead-1');
  expect(screen.getByText('Анна')).toHaveClass('text-base');
});

it('keeps readable empty and heading states inside the admin design boundary', async () => {
  const { container } = render(await AdminLayout({ children: <><AdminHeader eyebrow="Inbox" titel="Сообщения" /><AdminEmpty text="Пока нет сообщений" /></> }));
  expect(container.querySelector('.tg-admin')).toContainElement(screen.getByText('Пока нет сообщений'));
  expect(screen.getByText('Пока нет сообщений')).not.toHaveStyle({ fontStyle: 'italic' });
});
