'use client';

import { useEffect, useRef, type RefObject } from 'react';
import { X } from 'lucide-react';
import { KontaktClient } from './kontakt/kontakt-client';
import type { DiscoverProduct } from '@/lib/discovery/model';

export function DiscoveryInquiry({ product, onClose, returnFocus }: { product: DiscoverProduct; onClose: () => void; returnFocus?: RefObject<HTMLButtonElement | null> }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    const previous = document.activeElement as HTMLElement | null;
    const focusTarget = returnFocus?.current ?? previous;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (typeof element.showModal === 'function') element.showModal(); else element.setAttribute('open', '');
    element.querySelector('textarea')?.focus();
    return () => {
      if (typeof element.close === 'function') element.close();
      document.body.style.overflow = overflow;
      focusTarget?.focus();
    };
  }, [returnFocus]);
  return <dialog ref={dialog} className="discover-dialog" aria-label="Piece inquiry" aria-modal="true"
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}
    onKeyDown={event => {
      if (event.key === 'Escape') { event.preventDefault(); onClose(); return; }
      if (event.key !== 'Tab') return;
      const controls = [...event.currentTarget.querySelectorAll<HTMLElement>('button,a[href],textarea,input,select,[tabindex]')].filter(element => element.tabIndex >= 0 && !element.hasAttribute('disabled'));
      const first = controls[0], last = controls.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }}>
    <button type="button" className="discover-dialog-close discover-control" onClick={onClose} aria-label="Close inquiry"><X aria-hidden="true" size={20} /></button>
    <KontaktClient key={product.id} produktId={product.id} produktName={product.name} produktSlug={product.slug} produktFoto={product.photo} embedded />
  </dialog>;
}
