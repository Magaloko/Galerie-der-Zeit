// @vitest-environment jsdom
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import OrdersPage from '@/app/(telegram)/tg/admin/orders/page';
import { requireVipAdmin } from '@/lib/vip/auth';
import { query } from '@/lib/db';
import { getOrderShippingAdmin } from '@/lib/db/shipping';

vi.mock('@/lib/vip/auth', () => ({ requireVipAdmin: vi.fn() }));
vi.mock('@/lib/db', () => ({ query: vi.fn() }));
vi.mock('@/lib/db/shipping', () => ({ getOrderShippingAdmin: vi.fn() }));
vi.mock('@/app/(telegram)/tg/auth-gate', () => ({ TelegramAuthGate: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock('next/link', () => ({ default: (props: React.ComponentProps<'a'>) => <a {...props} /> }));
vi.mock('@/app/(telegram)/tg/admin/orders/order-row', () => ({ OrderRow: ({ orderNumber, status }: { orderNumber: number; status: string }) => <button>Actionable {orderNumber} {status}</button> }));

const id = '12345678-1234-1234-1234-123456789abc';
const order = { id, order_number: 42, status: 'cancelled', total_cents: 10000, erstellt_am: '', customer_email: 'buyer@example.test', customer_name: 'Buyer', payment_method: null, payment_status: null, anzahlung_cents: null, waehrung: 'EUR', tracking_nummer: null, tracking_url: null };
const queryResult = (rows: object[]): Awaited<ReturnType<typeof query>> => ({ rows, rowCount: rows.length, command: 'SELECT', oid: 0, fields: [] });

beforeEach(() => {
  vi.mocked(requireVipAdmin).mockResolvedValue({ id: 'admin' });
  vi.mocked(query).mockResolvedValue(queryResult([]));
});
afterEach(() => { cleanup(); vi.resetAllMocks(); });

it('authenticates before reading a selected order', async () => {
  vi.mocked(requireVipAdmin).mockResolvedValue(null);
  render(await OrdersPage({ searchParams: Promise.resolve({ order: id }) }));
  expect(query).not.toHaveBeenCalled();
  expect(screen.getByText('Только для администраторов')).toBeInTheDocument();
});

it('does not send an invalid order identifier to the database', async () => {
  render(await OrdersPage({ searchParams: Promise.resolve({ order: "not-a-uuid" }) }));
  expect(query).toHaveBeenCalledTimes(1);
  expect(query).not.toHaveBeenCalledWith(expect.anything(), expect.arrayContaining(['not-a-uuid']));
});

it.each(['cancelled', 'refunded'])('loads an exact %s order as a read-only summary', async status => {
  vi.mocked(query).mockImplementation(async (_sql, values) => queryResult(values?.[0] === id ? [{ ...order, status }] : []));
  render(await OrdersPage({ searchParams: Promise.resolve({ order: id }) }));
  expect(query).toHaveBeenCalledWith(expect.stringContaining('WHERE id = $1'), [id]);
  expect(screen.getByRole('region', { name: 'Выбранный заказ' })).toHaveTextContent('GDT-42');
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
  expect(getOrderShippingAdmin).not.toHaveBeenCalled();
});

it('includes a selected paid order beyond the normal queue while preserving queued orders', async () => {
  vi.mocked(query).mockImplementation(async (_sql, values) => queryResult(values?.[0] === id ? [{ ...order, status: 'paid' }] : [{ ...order, id: 'other', order_number: 43, status: 'pending' }]));
  render(await OrdersPage({ searchParams: Promise.resolve({ order: id }) }));
  expect(screen.getByRole('button', { name: 'Actionable 42 paid' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Actionable 43 pending' })).toBeInTheDocument();
});

it('suppresses stale queue actions when the exact lookup finds the order cancelled', async () => {
  vi.mocked(query).mockImplementation(async (_sql, values) => queryResult([{ ...order, status: values?.[0] === id ? 'cancelled' : 'pending' }]));
  render(await OrdersPage({ searchParams: Promise.resolve({ order: id }) }));
  expect(screen.getByRole('region', { name: 'Выбранный заказ' })).toHaveTextContent('Отменён');
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
  expect(getOrderShippingAdmin).not.toHaveBeenCalled();
});

it('uses the latest exact status and puts the selected order first', async () => {
  vi.mocked(query).mockImplementation(async (_sql, values) => queryResult(values?.[0] === id
    ? [{ ...order, status: 'paid' }]
    : [{ ...order, id: 'other', order_number: 43, status: 'pending' }, { ...order, status: 'pending' }]));
  render(await OrdersPage({ searchParams: Promise.resolve({ order: id }) }));
  const rows = screen.getAllByRole('button');
  expect(rows).toHaveLength(2);
  expect(rows[0]).toHaveTextContent('Actionable 42 paid');
  expect(rows[1]).toHaveTextContent('Actionable 43 pending');
});
