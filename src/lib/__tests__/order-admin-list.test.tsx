// @vitest-environment jsdom
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const m=vi.hoisted(()=>({list:vi.fn(),query:vi.fn()}));
vi.mock('@/lib/module-base-server',()=>({getModuleBase:async()=>'/admin'}));
vi.mock('@/lib/db/orders',()=>({ordersListe:m.list}));
vi.mock('@/lib/db',()=>({query:m.query}));
vi.mock('next/navigation',()=>({redirect:(url:string)=>{throw new Error('redirect:'+url);}}));
vi.mock('@/app/(admin)/admin/bestellungen/status-chip-select',()=>({StatusChipSelect:()=> <span>Статус</span>}));
vi.mock('@/app/(admin)/admin/bestellungen/archive-button',()=>({OrderArchiveButton:({archived}:{archived:boolean})=><button>{archived?'Вернуть из архива':'В архив'}</button>}));
vi.mock('@/app/(admin)/admin/bestellungen/peek-button',()=>({PeekButton:()=>null}));
import Page from '@/app/(admin)/admin/bestellungen/page';
beforeEach(()=>{vi.resetAllMocks();m.list.mockResolvedValue({items:[],gesamt:0,seite:1,seiten:0});m.query.mockResolvedValue({rows:[]});});
afterEach(cleanup);
it('defaults to non-archived orders and offers an explicit archive view',async()=>{
  render(await Page({searchParams:Promise.resolve({})}));
  expect(m.list).toHaveBeenCalledWith(expect.objectContaining({admin_archived:false}));
  expect(screen.getByRole('link',{name:'Архив'}).getAttribute('href')).toBe('/admin/bestellungen?view=archive');
  expect(m.query.mock.calls[0][0]).toContain('admin_archived_at IS NULL');
});
it('retains archive/search filters when changing status',async()=>{
  render(await Page({searchParams:Promise.resolve({view:'archive',suche:'GDT-0004'})}));
  expect(m.list).toHaveBeenCalledWith(expect.objectContaining({admin_archived:true,suche:'GDT-0004'}));
  expect(screen.getByRole('link',{name:/^Отменён/}).getAttribute('href')).toContain('view=archive&status=cancelled&suche=GDT-0004');
});
it.each(['pending','paid','fulfilled','cancelled'])('offers edit and archive controls for a %s order',async status=>{
  m.list.mockResolvedValue({items:[{id:'id',order_number:4,status,total_cents:10000,waehrung:'KZT',customer_email:'test@example.invalid',erstellt_am:'2026-11-22T10:00:00Z'}],gesamt:1,seite:1,seiten:1});
  render(await Page({searchParams:Promise.resolve({})}));
  expect(screen.getAllByRole('link',{name:'Изменить'})[0].getAttribute('href')).toBe('/admin/bestellungen/id');
  expect(screen.getAllByRole('button',{name:'В архив'})).toHaveLength(2);
});
it('returns to the remaining last page after archiving with filters intact',async()=>{
  m.list.mockResolvedValue({items:[],gesamt:20,seite:2,seiten:1});
  await expect(Page({searchParams:Promise.resolve({view:'archive',seite:'2',suche:'test'})})).rejects.toThrow('redirect:/admin/bestellungen?view=archive&suche=test');
});
