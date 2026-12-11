'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, LayoutList, Rows3, RefreshCw, Search, SquarePen, ShoppingBag } from 'lucide-react';
import type { DashboardOrder } from '@/lib/db/statistiken';
import type { OrderStatus } from '@/types/commerce';
import { ORDER_STATUS_LABELS } from '@/lib/order-admin';
import { formatPreis, type Currency } from '@/lib/utils/preis';
import { StatusChipSelect } from '@/app/(admin)/admin/bestellungen/status-chip-select';
import { OrderArchiveButton } from '@/app/(admin)/admin/bestellungen/archive-button';

export function OrderWorkspace({orders}:{orders:DashboardOrder[]|null}) {
  const [search,setSearch]=useState('');
  const [status,setStatus]=useState('');
  const [compact,setCompact]=useState(false);
  const [pending,start]=useTransition();
  const router=useRouter();
  const rows=(orders??[]).filter(order=>(!status||order.status===status)&&
    `${order.order_number} GDT-${String(order.order_number).padStart(4,'0')} ${order.customer_name??''} ${order.customer_email}`.toLocaleLowerCase('ru').includes(search.trim().toLocaleLowerCase('ru')));
  return <section className="classic-dashboard-section dashboard-orders" aria-label="Последние заказы">
    <header className="dashboard-section-heading"><h2><ShoppingBag size={20} aria-hidden="true"/>Последние заказы</h2><Link href="/admin/bestellungen" className="classic-section-link">Все заказы<ArrowRight size={17} aria-hidden="true"/></Link></header>
    <div className="dashboard-orders-tools">
      <label className="dashboard-order-search"><Search size={18} aria-hidden="true"/><input type="search" aria-label="Поиск в последних заказах" placeholder="Номер, клиент или email" value={search} onChange={event=>setSearch(event.target.value)}/></label>
      <select aria-label="Фильтр последних заказов" value={status} onChange={event=>setStatus(event.target.value)}><option value="">Все статусы</option>{Object.entries(ORDER_STATUS_LABELS).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select>
      <div className="dashboard-view-switch" role="group" aria-label="Вид списка"><button type="button" title="Подробный вид" aria-label="Подробный вид" aria-pressed={!compact} onClick={()=>setCompact(false)}><LayoutList size={19}/></button><button type="button" title="Компактный вид" aria-label="Компактный вид" aria-pressed={compact} onClick={()=>setCompact(true)}><Rows3 size={19}/></button></div>
      <button type="button" className="dashboard-refresh" aria-label="Обновить заказы" title="Обновить заказы" disabled={pending} onClick={()=>start(()=>router.refresh())}><RefreshCw size={18} className={pending?'animate-spin':''}/></button>
    </div>
    {orders===null?<p role="alert" className="dashboard-orders-empty">Не удалось загрузить заказы.</p>:<>
      <p className="dashboard-order-count" role="status">Показано: {rows.length} из {orders.length}</p>
      {rows.length===0?<div className="dashboard-orders-empty"><ShoppingBag size={28} aria-hidden="true"/><p>{orders.length?'Заказы не найдены':'Пока нет заказов'}</p>{(search||status)&&<button type="button" onClick={()=>{setSearch('');setStatus('');}}>Сбросить фильтры</button>}</div>:
        <div className="dashboard-order-list" data-compact={compact||undefined}>{rows.map(order=>{
          const number=`GDT-${String(order.order_number).padStart(4,'0')}`;
          const known=Object.hasOwn(ORDER_STATUS_LABELS,order.status);
          const currency:Currency=['EUR','USD','RUB','KZT'].includes(order.waehrung??'')?order.waehrung as Currency:'KZT';
          return <article className="dashboard-order" key={order.id}>
            <div className="dashboard-order-main"><div className="dashboard-order-person"><div className="dashboard-order-identity"><Link href={`/admin/bestellungen/${order.id}`}>{number}</Link><span className="dashboard-order-status" data-status={order.status}>{known?ORDER_STATUS_LABELS[order.status as OrderStatus]:'Неизвестный статус'}</span></div><p className="dashboard-order-customer">{order.customer_name||'Гость'}</p><p className="dashboard-order-email">{order.customer_email}</p><time dateTime={new Date(order.erstellt_am).toISOString()}>{new Date(order.erstellt_am).toLocaleString('ru-RU',{timeZone:'Asia/Almaty',dateStyle:'short',timeStyle:'short'})} · Алматы</time></div><p className="dashboard-order-amount">{formatPreis(order.total_cents/100,currency)}</p></div>
            <div className="dashboard-order-actions"><Link href={`/admin/bestellungen/${order.id}`}><SquarePen size={16} aria-hidden="true"/>Изменить</Link>{known&&<StatusChipSelect key={`${order.id}:${order.status}`} orderId={order.id} initial={order.status as OrderStatus} orderNumber={order.order_number}/>} <OrderArchiveButton id={order.id} archived={false} orderNumber={order.order_number}/></div>
          </article>;
        })}</div>}
    </>}
  </section>;
}
