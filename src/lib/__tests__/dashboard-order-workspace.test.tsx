// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { DashboardOrder } from '@/lib/db/statistiken';
const refresh = vi.hoisted(()=>vi.fn());
vi.mock('next/navigation',()=>({useRouter:()=>({refresh})}));
vi.mock('@/app/(admin)/admin/bestellungen/status-chip-select',()=>({StatusChipSelect:()=> <button>Статус</button>}));
vi.mock('@/app/(admin)/admin/bestellungen/archive-button',()=>({OrderArchiveButton:()=> <button>В архив</button>}));
import { OrderWorkspace } from '@/components/admin/dashboard/order-workspace';
import { ActivityFeed } from '@/components/admin/dashboard/activity-feed';

const orders:DashboardOrder[] = [
  {id:'one',order_number:1,customer_name:'Анна',customer_email:'anna@example.test',total_cents:12300,waehrung:'EUR',status:'pending',erstellt_am:'2026-11-23T08:00:00Z'},
  {id:'two',order_number:2,customer_name:null,customer_email:'guest@example.test',total_cents:50000,waehrung:'KZT',status:'cancelled',erstellt_am:'2026-11-22T08:00:00Z'},
];
afterEach(()=>{cleanup();vi.clearAllMocks();});
it('shows readable order data and separate edit/status/archive actions',()=>{
  const {container}=render(<OrderWorkspace orders={orders}/>);
  const link=screen.getByRole('link',{name:'GDT-0001'});
  expect(link.getAttribute('href')).toBe('/admin/bestellungen/one');
  expect(link.closest('article')?.textContent).toContain('123,00');
  expect(screen.getAllByRole('link',{name:'Изменить'})).toHaveLength(2);
  expect(screen.getAllByRole('button',{name:'В архив'})).toHaveLength(2);
  expect(container.querySelector('a button, a a')).toBeNull();
  expect(container.querySelector('time')?.textContent).toContain('13:00');
});
it('combines recent-order search and status filters and resets no results',()=>{
  render(<OrderWorkspace orders={orders}/>);
  fireEvent.change(screen.getByRole('searchbox'),{target:{value:'GDT-0002'}});
  expect(screen.queryByRole('link',{name:'GDT-0001'})).toBeNull();
  fireEvent.change(screen.getByRole('combobox'),{target:{value:'pending'}});
  expect(screen.getByText('Заказы не найдены')).toBeTruthy();
  fireEvent.click(screen.getByRole('button',{name:'Сбросить фильтры'}));
  expect(screen.getByRole('status').textContent).toBe('Показано: 2 из 2');
  fireEvent.change(screen.getByRole('searchbox'),{target:{value:'ANNA@EXAMPLE.TEST'}});
  expect(screen.getByRole('status').textContent).toBe('Показано: 1 из 2');
});
it('switches density without removing actions and refreshes server data',()=>{
  const {container}=render(<OrderWorkspace orders={orders}/>);
  fireEvent.click(screen.getByRole('button',{name:'Компактный вид'}));
  expect(container.querySelector('[data-compact]')).toBeTruthy();
  expect(screen.getAllByRole('link',{name:'Изменить'})).toHaveLength(2);
  fireEvent.click(screen.getByRole('button',{name:'Подробный вид'}));
  expect(container.querySelector('[data-compact]')).toBeNull();
  fireEvent.click(screen.getByRole('button',{name:'Обновить заказы'}));
  expect(refresh).toHaveBeenCalledOnce();
});
it('distinguishes loading failure from no orders',()=>{
  const {rerender}=render(<OrderWorkspace orders={null}/>);
  expect(screen.getByRole('alert').textContent).toContain('Не удалось');
  rerender(<OrderWorkspace orders={[]}/>);
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.getByText('Пока нет заказов')).toBeTruthy();
});
it('renders a valid linked timeline without meaningless product prices',()=>{
  const {container}=render(<ActivityFeed eintraege={[{typ:'product_added',titel:'Товар добавлен: Черновик',zeitstempel:'2026-11-23T08:00:00Z',href:'/admin/produkte/test',cents:100}]}/>);
  expect(container.querySelector('ol > li > a')?.textContent).toContain('Товар добавлен');
  expect(container.querySelector('ol > a')).toBeNull();
  expect(container.textContent).not.toContain('₸');
  expect(screen.getByRole('link',{name:'Задачи'}).getAttribute('href')).toBe('/admin/crm/tasks');
});
