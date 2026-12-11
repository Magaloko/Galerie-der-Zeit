// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
const m = vi.hoisted(() => ({ ship: vi.fn(), retry: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('@/app/(telegram)/tg/admin/actions', () => ({ orderVersendenTgAction: m.ship, orderShippingRetryTgAction: m.retry, orderBezahltTgAction: vi.fn(), orderAnzahlungErhaltenTgAction: vi.fn() }));
vi.mock('@/app/(telegram)/tg/fx', () => ({ haptic: vi.fn() }));
import { OrderRow } from '@/app/(telegram)/tg/admin/orders/order-row';
afterEach(() => { cleanup(); vi.resetAllMocks(); });
const props = { id: 'order', orderNumber: 17, status: 'fulfilled' as const, totalCents: 100, kunde: 'Customer', statusLabel: 'Отправлен', statusColor: '#333', trackingNumber: 'AT123456', trackingUrl: 'https://www.post.at/v2/tnt/sendungssuche?snr=AT123456', shippingInfo: { carrier: 'austrian_post', latestNotification: { eventId: 'event', status: 'uncertain' as const, lastError: null, sentAt: null }, history: [] } };
it('keeps shipped tracking editable, regenerates its Austrian link, and blocks uncertain retry', () => {
  render(<OrderRow {...props} />); fireEvent.click(screen.getByRole('button', { name: /GDT-17/ }));
  expect(screen.getByLabelText('Трек-номер')).toHaveValue('AT123456');
  expect(screen.getByLabelText('HTTPS-ссылка отслеживания')).toHaveValue('');
  expect(screen.getByText(/проверьте вручную/)).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Повторить уведомление' })).not.toBeInTheDocument();
});
it('shows a successful shipment with failed notification instead of silently discarding feedback', async () => {
  m.ship.mockResolvedValue({ ok: true, message: 'Отправка сохранена. Уведомление не отправлено.' });
  render(<OrderRow {...props} />); fireEvent.click(screen.getByRole('button', { name: /GDT-17/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить отправку и уведомить клиента' }));
  await waitFor(() => expect(screen.getByText('Отправка сохранена. Уведомление не отправлено.')).toBeVisible());
  expect(m.ship).toHaveBeenCalledWith('order', { nummer: 'AT123456', url: '', carrier: 'austrian_post' });
});
