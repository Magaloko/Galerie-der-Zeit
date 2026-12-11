// @vitest-environment jsdom
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { AktionsItem } from '@/lib/db/dashboard-v2';
const mocks=vi.hoisted(()=>({stats:vi.fn(),products:vi.fn(),orders:vi.fn(),actions:vi.fn(),activity:vi.fn(),trends:vi.fn()}));
vi.mock('@/lib/db/statistiken',()=>({uebersichtStats:mocks.stats,letzteProdukte:mocks.products,letzteOrders:mocks.orders}));
vi.mock('next/navigation',()=>({useRouter:()=>({refresh:vi.fn()})}));
vi.mock('@/app/(admin)/admin/bestellungen/status-chip-select',()=>({StatusChipSelect:()=>null}));
vi.mock('@/app/(admin)/admin/bestellungen/archive-button',()=>({OrderArchiveButton:()=>null}));
vi.mock('@/lib/db/dashboard-v2',async()=>({...(await vi.importActual('@/lib/db/dashboard-v2')),aktionsItems:mocks.actions,aktivitaetsFeed:mocks.activity,umsatzTrend:mocks.trends}));
import Dashboard from '@/app/(admin)/admin/page';
import { ActionBar } from '@/components/admin/dashboard/action-bar';
import { TrendKpi } from '@/components/admin/dashboard/trend-kpi';
afterEach(cleanup);
beforeEach(()=>{
  vi.resetAllMocks();
  mocks.stats.mockResolvedValue({bestellungen_pending:2,bestellungen_heute_versandt:1,produkte_verfuegbar:19,wunschliste_user:3,gesamtwert:1000,durchschnittspreis:100,umsatz_gesamt_cents:200000,produkte_verkauft:4,kategorien:5});
  mocks.products.mockResolvedValue([]);mocks.orders.mockResolvedValue([]);mocks.activity.mockResolvedValue([]);mocks.trends.mockResolvedValue(null);mocks.actions.mockResolvedValue([]);
});
it('replaces the decorative greeting with a compact overview and preserves working actions',async()=>{
  const {container}=render(await Dashboard());
  expect(screen.getByRole('heading',{level:1,name:'Обзор'})).toBeTruthy();
  expect(screen.getByRole('link',{name:'Новый товар'}).getAttribute('href')).toBe('/admin/produkte/neu');
  expect(screen.getByRole('link',{name:'К отправке'}).getAttribute('href')).toBe('/admin/bestellungen?status=paid');
  expect(container.querySelector('.classic-dashboard-heading')).toBeTruthy();
  expect(container.querySelector('.italic')).toBeNull();
  expect(screen.queryByText('Низкий остаток')).toBeNull();
  expect(screen.getByRole('heading',{name:/Последние заказы/})).toBeTruthy();
  expect(screen.getByRole('heading',{name:'Недавно добавлено'})).toBeTruthy();
});
it('keeps actual order detail links and currency amounts',async()=>{
  mocks.orders.mockResolvedValue([{id:'order-1',order_number:2,status:'pending',customer_name:'Анна',total_cents:12300,waehrung:'EUR',erstellt_am:'2026-11-22T10:00:00Z'}]);
  render(await Dashboard());
  const order=screen.getByRole('link',{name:/GDT-0002/});
  expect(order.getAttribute('href')).toBe('/admin/bestellungen/order-1');
  expect(order.closest('article')?.textContent).toContain('123');expect(order.closest('article')?.textContent).toContain('€');
});
it('distinguishes failed action loading from an empty queue',async()=>{
  mocks.actions.mockRejectedValue(new Error('offline'));
  render(await Dashboard());
  expect(screen.getByRole('alert').textContent).toContain('Не удалось загрузить');
  expect(screen.queryByText('Нет ожидающих действий')).toBeNull();
});
it('removes stock warnings but retains real requests without truncated labels',()=>{
  const items:AktionsItem[]=[{schluessel:'stock-critical',count:19,label:'19 товаров последний экземпляр',urgency:'critical',href:'/admin/produkte'},
    {schluessel:'orders-pending',count:2,label:'2 заказа ждут оплаты',urgency:'info',href:'/admin/bestellungen?status=pending'},
    {schluessel:'kontakt',count:1,label:'Новое сообщение с сайта с длинным описанием обращения',urgency:'info',href:'/admin/kontakt'}];
  const {container}=render(<ActionBar items={items}/>);
  expect(screen.queryByText(/последний экземпляр/)).toBeNull();
  expect(screen.getByRole('link',{name:/2 заказа ждут оплаты/}).getAttribute('href')).toBe('/admin/bestellungen?status=pending');
  expect(screen.getByRole('link',{name:/длинным описанием/})).toBeTruthy();
  expect(container.querySelector('.truncate')).toBeNull();
});
it.each(['stock-critical','stock-low'])('does not treat inventory-only %s as pending work',key=>{
  render(<ActionBar items={[{schluessel:key,label:'Inventory',count:19,urgency:'warn',href:'/admin/produkte'}]}/>);
  expect(screen.getByText('Нет ожидающих действий')).toBeTruthy();expect(screen.queryByRole('link')).toBeNull();
});
it('preserves formatted metrics and shows nonzero changes even within the flat threshold',()=>{
  const {container}=render(<TrendKpi label="7 дней" value="1 040 ₸" href="/admin/statistiken" trend={{current:1040,previous:1000,delta:40,prozent:4,richtung:'flat'}} vergleich="Предыдущие 7 дней" formatVergleich={n=>`${n} ₸`}/>);
  expect(screen.getByText('+4%')).toBeTruthy();
  expect(screen.queryByText('Без изменений')).toBeNull();
  expect(screen.getByRole('link').getAttribute('href')).toBe('/admin/statistiken');
  expect(screen.getByText('1 040 ₸')).toBeTruthy();
  expect(container.querySelector('[style*="font-display"]')).toBeNull();
});
