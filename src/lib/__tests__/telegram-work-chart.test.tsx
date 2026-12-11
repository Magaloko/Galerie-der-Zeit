// @vitest-environment jsdom
import React from 'react';
import {render,screen,cleanup} from '@testing-library/react';
import {afterEach,it,expect} from 'vitest';
import {AdminWorkChart} from '@/app/(telegram)/tg/admin/work-chart';
const zero={orders_pending:0,crm_tasks_today:0,leads_unread:0,kontakt_neu:0,b2b_pending:0,auszahlungen_pending:0};
afterEach(cleanup);
it('keeps zero counts as empty bars rather than invented activity',()=>{
 const {container}=render(<AdminWorkChart counts={zero}/>);
 expect(container.querySelectorAll('.tg-work-fill').length).toBe(4);
 for(const bar of container.querySelectorAll<HTMLElement>('.tg-work-fill'))expect(bar.style.width).toBe('0%');
});
it('shows unavailable data without chart values',()=>{
 const {container}=render(<AdminWorkChart counts={null}/>);
 expect(screen.getByText(/Данные временно недоступны/)).toBeTruthy();
 expect(container.querySelector('.tg-work-fill')).toBeNull();
});
it('uses a shared scale and accessible values with native links',()=>{
 const {container}=render(<AdminWorkChart counts={{...zero,orders_pending:4,crm_tasks_today:2}}/>);
 expect(screen.getByRole('link',{name:'Заказы в работе: 4'}).getAttribute('href')).toBe('/tg/admin/orders');
 expect(screen.getByRole('link',{name:'Задачи к выполнению: 2'}).getAttribute('href')).toBe('/tg/admin/tasks');
 const bars=container.querySelectorAll<HTMLElement>('.tg-work-fill');
 expect(bars[0].style.width).toBe('100%');expect(bars[1].style.width).toBe('50%');
});
it('preserves full category names and large counts in the compact rows',()=>{
 const {container}=render(<AdminWorkChart counts={{...zero,leads_unread:12345}}/>);
 expect(screen.getByRole('link',{name:'Новые обращения: 12345'}).getAttribute('href')).toBe('/tg/admin/inbox');
 expect(screen.getByText('Сообщения с сайта')).toBeTruthy();
 expect(container.querySelector('.tg-work-list')?.children.length).toBe(4);
 expect(container.querySelector('.space-y-3')).toBeNull();
});
