'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { Ban, LoaderCircle, Save } from 'lucide-react';
import { useFocusTrap } from '@/hooks/use-focus-trap';
import { ORDER_STATUS_LABELS, orderStatusChoices } from '@/lib/order-admin';
import type { OrderStatus } from '@/types/commerce';
import { statusInlineAction } from './actions';
import './order-controls.css';

export function StatusChipSelect({orderId,initial,orderNumber}:{orderId:string;initial:OrderStatus;orderNumber?:number}) {
  const [status,setStatus]=useState(initial);
  const [next,setNext]=useState<OrderStatus|null>(null);
  const [reason,setReason]=useState('');
  const [pending,setPending]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const locked=useRef(false);
  const dialog=useFocusTrap<HTMLDivElement>(next!==null);
  const title=useId();
  const router=useRouter();
  useEffect(()=>{
    if(!next)return;
    const before=document.body.style.overflow;
    document.body.style.overflow='hidden';
    return()=>{document.body.style.overflow=before;};
  },[next]);
  async function save() {
    if(!next||locked.current)return;
    locked.current=true;setPending(true);setError('');setNotice('');
    try {
      const result=await statusInlineAction(orderId,next,reason);
      if(!result.ok){setError(result.error);return;}
      setStatus(next);setNext(null);setReason('');setNotice(result.message??'Saved');router.refresh();
    }catch{setError('Connection lost. Change not confirmed; please refresh the order before retrying.');}
    finally{locked.current=false;setPending(false);}
  }
  return <div className="order-status-control">
    <div className="order-control-buttons">
      <select aria-label="Order status" value={status} disabled={pending||orderStatusChoices(status).length===1} onChange={event=>{setError('');setNotice('');setNext(event.target.value as OrderStatus);}}>
        {orderStatusChoices(status).map(value=><option key={value} value={value}>{ORDER_STATUS_LABELS[value]}</option>)}
      </select>
      {status==='pending'&&<button type="button" onClick={()=>{setError('');setNext('cancelled');}} disabled={pending}><Ban size={16} aria-hidden="true" />Cancel</button>}
    </div>
    {error&&!next&&<p role="alert" className="order-control-error">{error}</p>}
    {notice&&<p role="status" className="order-control-notice">{notice}</p>}
    {next&&createPortal(<div className="order-confirm-overlay"><div ref={dialog} tabIndex={-1} role="alertdialog" aria-modal="true" aria-labelledby={title} className="order-confirm-panel" onKeyDown={event=>{if(event.key==='Escape'&&!locked.current)setNext(null);}}>
      <h2 id={title}>{next==='cancelled'?'Cancel order?':next==='paid'?'Confirm payment?':'Change order status?'}</h2>
      {orderNumber!==undefined&&<p className="order-confirm-number">GDZ-{String(orderNumber).padStart(4,'0')}</p>}
      <p>{ORDER_STATUS_LABELS[status]} → {ORDER_STATUS_LABELS[next]}</p>
      {next==='cancelled'&&<><p>Active item reservations will be released. Order history is preserved.</p><label>Cancellation reason<textarea value={reason} maxLength={500} onChange={event=>setReason(event.target.value)} disabled={pending} rows={2}/></label></>}
      {error&&<p role="alert" className="order-control-error">{error}</p>}
      <div className="order-confirm-buttons"><button type="button" disabled={pending} onClick={()=>setNext(null)}>Back</button><button type="button" disabled={pending} onClick={save}>{pending?<LoaderCircle size={17} className="animate-spin" aria-hidden="true"/>:<Save size={17} aria-hidden="true"/>}{pending?'Saving…':next==='cancelled'?'Yes, cancel':'Confirm'}</button></div>
    </div></div>,document.body)}
  </div>;
}
