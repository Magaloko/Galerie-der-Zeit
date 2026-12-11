'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, ImageOff } from 'lucide-react';
import { classifySwipe, type DiscoverProduct, type SwipeDecision } from '@/lib/discovery/model';
import { formatPreis } from '@/lib/utils/preis';
import { productLocationLabel } from '@/lib/product-location';

export function DiscoveryCard({ product, disabled, onDecision, onFresh, onAvailability }: {
  product: DiscoverProduct; disabled: boolean; onDecision: (kind: SwipeDecision) => void;
  onFresh: (product: DiscoverProduct) => void; onAvailability: (id: string, available: boolean) => void;
}) {
  const [images, setImages] = useState(product.photo ? [product.photo] : []);
  const [photo, setPhoto] = useState(0);
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [fallback, setFallback] = useState<string | null>(null);
  const knownMain = useRef(product.photo);
  const [drag, setDrag] = useState({ x: 0, y: 0 });
  const start = useRef<{ x: number; y: number; pointer: number } | null>(null);
  useEffect(() => {
    const controller = new AbortController(); let disposed = false;
    const timer = setTimeout(() => controller.abort(), 10000);
    void (async () => {
      try {
        const response = await fetch(`/api/telegram/discover?slug=${encodeURIComponent(product.slug)}`, { signal: controller.signal, cache: 'no-store' });
        if (response.status === 404) { if (!disposed) { setError('Piece is no longer available'); onAvailability(product.id, false); } return; }
        const data = await response.json();
        if (!response.ok || data.product?.id !== product.id || !Array.isArray(data.images)) throw new Error('Could not load all photos.');
        if (disposed) return;
        setImages(data.images); setPhoto(0); setMissing(false); setFallback(null); setError(null);
        onAvailability(product.id, true); onFresh(data.product);
      } catch { if (!disposed) setError('Could not load all photos.'); }
      finally { clearTimeout(timer); }
    })();
    return () => { disposed = true; clearTimeout(timer); controller.abort(); };
  }, [product.id, product.slug, retry, onFresh, onAvailability]);

  const turnPhoto = (direction: number) => { setPhoto(index => (index + direction + images.length) % Math.max(images.length, 1)); setMissing(false); setFallback(null); };
  const retryPhotos = () => { setMissing(false); setFallback(null); setError(null); setRetry(value => value + 1); };
  const release = (event: React.PointerEvent<HTMLDivElement>) => {
    const initial = start.current; start.current = null;
    if (!initial || initial.pointer !== event.pointerId) return;
    const x = event.clientX - initial.x, y = event.clientY - initial.y;
    setDrag({ x: 0, y: 0 });
    if (disabled) return;
    const decision = classifySwipe(x, y);
    if (decision) { onDecision(decision); return; }
    if (Math.hypot(x, y) < 10 && images.length > 1) {
      const bounds = event.currentTarget.getBoundingClientRect();
      turnPhoto(event.clientX < bounds.left + bounds.width / 2 ? -1 : 1);
    }
  };
  const intent = classifySwipe(drag.x, drag.y);
  const locationLabel = productLocationLabel(product.location, true);
  return <article className="discover-card" style={{ transform: `translate3d(${drag.x}px,${drag.y}px,0) rotate(${drag.x / 30}deg)` }}>
    <div className="discover-photo" aria-label="Item photo. Tap the edge for another photo or swipe the card."
      onPointerDown={event => {
        if (disabled || event.isPrimary === false || (event.pointerType === 'mouse' && event.button !== 0)) return;
        start.current = { x: event.clientX, y: event.clientY, pointer: event.pointerId };
        event.currentTarget.setPointerCapture?.(event.pointerId);
      }}
      onPointerMove={event => { const initial = start.current; if (initial?.pointer === event.pointerId) setDrag({ x: event.clientX - initial.x, y: event.clientY - initial.y }); }}
      onPointerUp={release} onPointerCancel={() => { start.current = null; setDrag({ x: 0, y: 0 }); }} onLostPointerCapture={() => { start.current = null; setDrag({ x: 0, y: 0 }); }}>
      {images[photo] && !missing
        // Gallery URLs are public and may use legacy origins outside Next Image's allowlist.
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={fallback ?? images[photo]} alt={`${product.name} — photo ${photo + 1}`} draggable={false} onError={() => {
          if (!fallback && knownMain.current && knownMain.current !== images[photo]) { setPhoto(0); setFallback(knownMain.current); }
          else setMissing(true);
          setError('Could not open photo.');
        }} />
        : <div className="discover-placeholder"><ImageOff aria-hidden="true" /><span>Photo unavailable</span></div>}
      {intent && <span className={`discover-intent discover-intent-${intent}`}>{intent === 'save' ? 'Save' : intent === 'skip' ? 'Next' : 'Inquire'}</span>}
    </div>
    <div className="discover-photo-controls">
      <button type="button" aria-label="Previous photo" disabled={images.length < 2 || disabled} onClick={() => turnPhoto(-1)}><ChevronLeft aria-hidden="true" size={19} /></button>
      <span>{images.length ? photo + 1 : 0} / {images.length}</span>
      <button type="button" aria-label="Next photo" disabled={images.length < 2 || disabled} onClick={() => turnPhoto(1)}><ChevronRight aria-hidden="true" size={19} /></button>
    </div>
    <div className="discover-description">
      <p className="discover-category">{product.category}</p>
      <h2 aria-live="polite">{product.name}</h2>
      <p className="discover-price">{product.price == null ? 'Price on request' : formatPreis(product.price, product.currency)}</p>
      {locationLabel && <p className="discover-location">{locationLabel}</p>}
      <Link className="discover-control" href={`/tg/produkt/${product.slug}`}>View piece details</Link>
      {error && <p className="discover-image-error" role="status">{error}{error !== 'Piece is no longer available' && <button type="button" onClick={retryPhotos}>Retry photo</button>}</p>}
    </div>
  </article>;
}
