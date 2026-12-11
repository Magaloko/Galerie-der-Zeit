// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const m=vi.hoisted(()=>({status:vi.fn(),archive:vi.fn(),refresh:vi.fn()}));
vi.mock('next/navigation',()=>({useRouter:()=>({refresh:m.refresh})}));
vi.mock('@/app/(admin)/admin/bestellungen/actions',()=>({statusInlineAction:m.status}));
vi.mock('@/app/(admin)/admin/bestellungen/archive-action',()=>({orderArchiveAction:m.archive}));
import { StatusChipSelect } from '@/app/(admin)/admin/bestellungen/status-chip-select';
import { OrderArchiveButton } from '@/app/(admin)/admin/bestellungen/archive-button';
afterEach(cleanup);
beforeEach(()=>{vi.resetAllMocks();m.status.mockResolvedValue({ok:true});m.archive.mockResolvedValue({ok:true});});
it('requires explicit confirmation to cancel and preserves the order number and reason',async()=>{
  render(<StatusChipSelect orderId="id" initial="pending" orderNumber={4}/>);
  fireEvent.click(screen.getByRole('button',{name:'Отменить'}));
  expect(screen.getByRole('alertdialog').textContent).toContain('GDT-0004');
  expect(m.status).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('Причина отмены'),{target:{value:'Тестовый заказ'}});
  fireEvent.click(screen.getByRole('button',{name:'Да, отменить'}));
  await waitFor(()=>expect(m.refresh).toHaveBeenCalled());
  expect(m.status).toHaveBeenCalledWith('id','cancelled','Тестовый заказ');
  expect((screen.getByRole('combobox') as HTMLSelectElement).value).toBe('cancelled');
});
it('can dismiss confirmation without changing the order',()=>{
  render(<StatusChipSelect orderId="id" initial="pending"/>);
  fireEvent.click(screen.getByRole('button',{name:'Отменить'}));
  fireEvent.click(screen.getByRole('button',{name:'Назад'}));
  expect(screen.queryByRole('alertdialog')).toBeNull();expect(m.status).not.toHaveBeenCalled();
});
it('shows network errors without an optimistic false success',async()=>{
  m.status.mockRejectedValue(new Error('offline'));
  render(<StatusChipSelect orderId="id" initial="pending"/>);
  fireEvent.click(screen.getByRole('button',{name:'Отменить'}));
  fireEvent.click(screen.getByRole('button',{name:'Да, отменить'}));
  await waitFor(()=>expect(screen.getByRole('alert').textContent).toContain('Нет соединения'));
  expect((screen.getByRole('combobox') as HTMLSelectElement).value).toBe('pending');expect(m.refresh).not.toHaveBeenCalled();
});
it('does not offer backward transitions or direct refunds for paid orders',()=>{
  render(<StatusChipSelect orderId="id" initial="paid"/>);
  expect(screen.getAllByRole('option').map(option=>(option as HTMLOptionElement).value)).toEqual(['paid','fulfilled']);
  expect(screen.queryByRole('button',{name:'Отменить'})).toBeNull();
});
it('archives and restores through explicit commands and reports failures',async()=>{
  const {rerender}=render(<OrderArchiveButton id="id" archived={false}/>);
  fireEvent.click(screen.getByRole('button',{name:'В архив'}));
  expect(m.archive).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:'Назад'}));
  expect(m.archive).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:'В архив'}));
  fireEvent.click(screen.getByRole('button',{name:'Перенести в архив'}));
  await waitFor(()=>expect(m.archive).toHaveBeenCalledWith({id:'id',archived:true}));
  await waitFor(()=>expect(m.refresh).toHaveBeenCalled());
  rerender(<OrderArchiveButton id="id" archived/>);
  m.archive.mockResolvedValue({ok:false,error:'Ошибка архива'});
  fireEvent.click(screen.getByRole('button',{name:'Вернуть из архива'}));
  await waitFor(()=>expect(screen.getByRole('alert').textContent).toBe('Ошибка архива'));
});
