// @vitest-environment jsdom
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { mkdirSync, writeFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('@/lib/vip/auth', () => ({ requireVipAdmin: async () => ({ id: 'admin' }) }));
vi.mock('@/lib/db', () => ({ query: vi.fn() }));
vi.mock('@/app/(telegram)/tg/auth-gate', () => ({ TelegramAuthGate: ({ children }: { children: React.ReactNode }) => children }));
vi.mock('@/lib/db/leads', () => ({
  leadById: async () => ({ id: 'lead', kontakt_name: 'Анна Петрова', kontakt_email: 'anna@example.invalid', quelle: 'telegram', status: 'in_arbeit', prioritaet: 'hoch', betreff: 'Винтажная ваза', zugewiesen_an_name: 'Мария', zugewiesen_an: 'admin' }),
  leadTelegramChatId: async () => '123', leadOriginalNachricht: async () => null,
  leadMessages: async () => [
    { id:'1', richtung:'inbound', text:'/start telegram_link_token | test-token', gesendet_am:'2026-09-24T08:00:00Z' },
    { id:'2', richtung:'inbound', text:'Здравствуйте! Можно посмотреть дополнительные фотографии вазы?', gesendet_am:'2026-09-24T08:05:00Z' },
    { id:'3', richtung:'outbound', text:'Здравствуйте, Анна! Да, подготовим для вас фотографии.', autor_name:'Мария', gesendet_am:'2026-09-24T08:10:00Z' },
  ],
}));
import DetailPage from '@/app/(telegram)/tg/admin/inbox/[id]/page';
import { messagePreview } from '@/app/(telegram)/tg/admin/inbox/presentation';
afterEach(cleanup);
it('puts conversations and replies first while keeping workflow and service originals expandable', async () => {
  const page = await DetailPage({ params: Promise.resolve({ id:'lead' }) });
  if (process.env.GDT_UI_FIXTURE === '1') { mkdirSync('.vitest',{recursive:true}); writeFileSync('.vitest/crm-inbox-detail.html',renderToStaticMarkup(<div className="tg-admin">{page}</div>)); }
  const { container } = render(page);
  expect(screen.getByRole('heading',{name:'Анна Петрова'})).toBeInTheDocument();
  expect(screen.getByText('Telegram · В работе')).toBeInTheDocument();
  expect(container.querySelector('details.tg-inbox-context')).not.toHaveAttribute('open');
  expect(container.querySelector('details.tg-inbox-service')).not.toHaveAttribute('open');
  expect(screen.getByText('/start telegram_link_token | test-token')).not.toBeVisible();
  expect(screen.getByRole('textbox',{name:'Ответить · Анна Петрова'})).toBeVisible();
  expect(container.querySelectorAll('.tg-inbox-bubble time')).toHaveLength(2);
  expect(screen.queryByText('hoch')).not.toBeInTheDocument();
});
it('preserves ordinary message content while summarizing service payloads in previews', () => {
  expect(messagePreview({ betreff:'Ваза', vorschau:'Есть в наличии?\nМожно забрать?' })).toBe('Ваза · Есть в наличии? Можно забрать?');
  expect(messagePreview({ betreff:'Telegram', vorschau:'/start secret-deeplink' })).toBe('Запуск бота · служебное сообщение');
  expect(messagePreview({ betreff:null, vorschau:'access_token | secret' })).not.toContain('secret');
});
