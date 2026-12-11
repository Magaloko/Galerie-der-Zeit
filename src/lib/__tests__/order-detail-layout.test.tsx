// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const m=vi.hoisted(()=>({order:vi.fn(),fulfillment:vi.fn(),timeline:vi.fn(),providers:vi.fn(),editor:vi.fn()}));
vi.mock('@/lib/module-base-server',()=>({getModuleBase:async()=>'/admin'}));
vi.mock('next/navigation',()=>({notFound:()=>{throw new Error('not-found');}}));
vi.mock('@/lib/db/orders',()=>({orderById:m.order}));
vi.mock('@/lib/db/shipping',()=>({getOrderShippingAdmin:async()=>undefined}));
vi.mock('@/lib/db/fulfillment',()=>({orderFulfillmentSummary:m.fulfillment}));
vi.mock('@/lib/db/order-timeline',()=>({orderTimeline:m.timeline}));
vi.mock('@/lib/db/order-adjustments',()=>({orderAdjustmentsSummary:async()=>({adjustments:[],item_adjustments:[]})}));
vi.mock('@/lib/db/payment-provider-records',()=>({paymentProviderSummary:m.providers}));
vi.mock('@/lib/db/order-shipping',()=>({orderShippingContext:async()=>null}));
vi.mock('@/lib/db/order-tax',()=>({orderTaxSummary:async()=>({lines:[],item_lines:[]})}));
vi.mock('@/components/bestellungen/bestellung-editor',()=>({BestellungEditor:(props:unknown)=>{m.editor(props);return <form aria-label="Редактор"><input aria-label="Заметка"/></form>;}}));
vi.mock('@/components/bestellungen/payment-lifecycle',()=>({PaymentLifecycle:()=>null}));
vi.mock('@/components/bestellungen/order-timeline',()=>({OrderTimeline:()=> <p>Timeline records</p>}));
vi.mock('@/components/bestellungen/payment-provider-records-card',()=>({PaymentProviderRecordsCard:()=> <p>Payment records</p>}));
vi.mock('@/app/(admin)/admin/bestellungen/status-chip-select',()=>({StatusChipSelect:()=> <button>Отменить</button>}));
vi.mock('@/app/(admin)/admin/bestellungen/archive-button',()=>({OrderArchiveButton:()=> <button>В архив</button>}));
import Page from '@/app/(admin)/admin/bestellungen/[id]/page';
afterEach(cleanup);
beforeEach(()=>{
  vi.clearAllMocks();
  m.order.mockResolvedValue({id:'one',order_number:4,status:'pending',erstellt_am:'2026-11-23T08:00:00Z',customer_name:'Анна',customer_email:'anna@example.test',customer_type_snapshot:'private',shipping_address:{},payment_status:'unpaid',waehrung:'EUR',subtotal_cents:12300,total_cents:12300,tax_total_cents:0,rabatt_cents:0,items:[{id:'item',produkt_name:'Длинное название антикварного предмета',menge:1,einzelpreis_cents:12300,zeile_total_cents:12300,tax_rate:0}]});
  m.fulfillment.mockResolvedValue({active_reservations:0,active_reserved_quantity:0,fulfillments:[],returns:[],exchanges:[],claims:[]});
  m.timeline.mockResolvedValue([]);m.providers.mockResolvedValue({records:[]});
});
async function show() {return render(await Page({params:Promise.resolve({id:'one'})}));}
function disclosure(title:string) {return screen.getByText(title,{selector:'summary > span:first-child'}).closest('details')!;}
it('keeps primary data and order actions visible outside folded technical sections',async()=>{
  const {container}=await show();
  expect(screen.getByRole('heading',{level:1,name:'Заказ GDT-0004'})).toBeTruthy();
  expect(screen.getByRole('button',{name:'Отменить'}).closest('details')).toBeNull();
  expect(screen.getByText('Анна')).toBeTruthy();
  expect(screen.getByText('Длинное название антикварного предмета')).toBeTruthy();
  expect(screen.getAllByText(/123,00/).length).toBeGreaterThan(0);
  expect(container.querySelector('.record-layout')).toBeNull();
  expect(disclosure('Управление заказом').open).toBe(false);
  expect(m.editor).toHaveBeenCalledWith(expect.objectContaining({hideStatus:true,orderId:'one'}));
});
it('collapses empty secondary blocks but retains keyboard-native access and content',async()=>{
  await show();
  for(const title of ['Отправки, возвраты и обращения','Платёжные операции','Скидки и корректировки','Налоговые строки','История заказа']) expect(disclosure(title).open).toBe(false);
  const details=disclosure('Управление заказом');
  fireEvent.click(details.querySelector('summary')!);
  expect(details.open).toBe(true);
  expect(screen.getByRole('textbox',{name:'Заметка'})).toBeTruthy();
});
it('opens populated operational sections and important history automatically',async()=>{
  m.providers.mockResolvedValue({records:[{id:'provider'}]});
  m.timeline.mockResolvedValue([{severity:'warn'}]);
  await show();
  expect(disclosure('Платёжные операции').open).toBe(true);
  expect(disclosure('История заказа').open).toBe(true);
});
it('keeps existing notes exposed on entry',async()=>{
  const original=await m.order();m.order.mockResolvedValue({...original,interne_notiz:'Позвонить клиенту'});
  await show();expect(disclosure('Управление заказом').open).toBe(true);
});
