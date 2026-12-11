'use client';
import { useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Archive, ArchiveRestore, LoaderCircle } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { orderArchiveAction } from './archive-action';
import { useFocusTrap } from '@/hooks/use-focus-trap';
import './order-controls.css';

export function OrderArchiveButton({id,archived,orderNumber}:{id:string;archived:boolean;orderNumber?:number}) {
  const [confirm,setConfirm]=useState(false);
  const [pending,setPending]=useState(false);
  const [error,setError]=useState('');
  const locked=useRef(false);
  const panel=useFocusTrap<HTMLDivElement>(confirm);
  const title=useId();
  const description=useId();
  const router=useRouter();
  async function save(){
    if(locked.current)return;
    locked.current=true;setPending(true);setError('');
    try{
      const result=await orderArchiveAction({id,archived:!archived});
      if(!result.ok){setError(result.error??'Failed to update archive.');return;}
      setConfirm(false);
      router.refresh();
    }catch{setError('Connection lost. Refresh the list and try again.');}
    finally{locked.current=false;setPending(false);}
  }
  return <div className="order-archive-control">
    <button type="button" disabled={pending} onClick={()=>{
      if(archived){void save();return;}
      setError('');setConfirm(true);
    }}>
      {pending?<LoaderCircle size={16} className="animate-spin" aria-hidden="true"/>:archived?<ArchiveRestore size={16} aria-hidden="true"/>:<Archive size={16} aria-hidden="true"/>}
      {archived?'Restore':'Archive'}
    </button>
    {!confirm&&error&&<p role="alert" className="order-control-error">{error}</p>}
    {confirm&&createPortal(<div className="order-confirm-overlay">
      <div ref={panel} tabIndex={-1} role="alertdialog" aria-modal="true" aria-labelledby={title} aria-describedby={description} className="order-confirm-panel" onKeyDown={event=>{if(event.key==='Escape'&&!locked.current){setError('');setConfirm(false);}}}>
        <h2 id={title}>Move order to archive?</h2>
        {orderNumber!==undefined&&<p className="order-confirm-number">GDZ-{String(orderNumber).padStart(4,'0')}</p>}
        <p id={description}>The order will be hidden from the active list. Payments, shipping, and reservations remain unchanged. You can restore it anytime.</p>
        {error&&<p role="alert" className="order-control-error">{error}</p>}
        <div className="order-confirm-buttons">
          <button type="button" disabled={pending} onClick={()=>{setError('');setConfirm(false);}}>Back</button>
          <button type="button" disabled={pending} onClick={save}><Archive size={16} aria-hidden="true"/>{pending?'Saving…':'Move to archive'}</button>
        </div>
      </div>
    </div>,document.body)}
  </div>;
}
