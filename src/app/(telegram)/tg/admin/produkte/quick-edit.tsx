"use client";

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Produktbild } from '@/types/produkt';
import { normalizeProductLocation } from '@/lib/product-location';
import { saveProductQuickEditAction, loadProductQuickImagesAction, setProductQuickMainImageAction, uploadProductQuickImageAction } from './quick-edit-action';

interface Props {
  id: string; name: string; preis: number; location?: string | null; currency: string;
  disabled: boolean; onBusyChange: (busy: boolean) => void;
}

export function ProductQuickEdit(p: Props) {
  const router = useRouter();
  const [name, setName] = useState(p.name);
  const [price, setPrice] = useState(String(p.preis));
  const [location, setLocation] = useState(normalizeProductLocation(p.location));
  const [saved, setSaved] = useState({ name: p.name, price: String(p.preis), location: normalizeProductLocation(p.location) });
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [photosOpen, setPhotosOpen] = useState(false);
  const [images, setImages] = useState<Produktbild[] | null>(null);
  const dirty = name !== saved.name || price !== saved.price || location !== saved.location;
  const disabled = p.disabled || busy;

  async function perform(task: () => Promise<void>) {
    if (p.disabled || lock.current) return;
    lock.current = true; setBusy(true); p.onBusyChange(true); setError(null); setMessage(null);
    try { await task(); }
    catch { setError('Не удалось подтвердить сохранение. Обновите список перед повторной попыткой.'); }
    finally { lock.current = false; setBusy(false); p.onBusyChange(false); }
  }

  function save() {
    const normalized = price.trim().replace(',', '.');
    const amount = Number(normalized);
    if (name.trim().length < 2 || name.trim().length > 300 || !/^\d+(?:\.\d{1,2})?$/.test(normalized) || !Number.isFinite(amount) || amount <= 0) {
      setError('Укажите название от 2 до 300 символов и положительную цену, максимум два знака после запятой.'); return;
    }
    void perform(async () => {
      const result = await saveProductQuickEditAction({id:p.id,name:name.trim(),preis:amount,versandstandort:location});
      if (!result.ok) { setError(result.error); return; }
      setName(name.trim()); setPrice(String(amount)); setSaved({name:name.trim(),price:String(amount),location});
      setMessage(result.warning ? `Изменения сохранены. ${result.warning}` : 'Изменения сохранены.'); router.refresh();
    });
  }

  function loadPhotos() {
    void perform(async () => {
      const result = await loadProductQuickImagesAction(p.id);
      if (result.ok) setImages(result.bilder); else setError(result.error);
    });
  }

  function togglePhotos() {
    if (disabled) return;
    setPhotosOpen(!photosOpen);
    if (!photosOpen && images === null) loadPhotos();
  }

  function upload(file?: File) {
    if (!file) return;
    void perform(async () => {
      const data = new FormData(); data.set('produktId', p.id); data.set('file', file);
      const result = await uploadProductQuickImageAction(data).catch(() => ({ok: false as const, error: 'Не удалось подтвердить загрузку.'}));
      if (!result.ok) {
        setImages(null);
        const gallery = await loadProductQuickImagesAction(p.id);
        if (gallery.ok) setImages(gallery.bilder);
        setError(`${result.error} Проверьте фотографии перед повторной загрузкой.`); return;
      }
      if (result.bild) setImages(previous => [...(previous ?? []), result.bild!]);
      else setImages(null);
      setMessage(`Фото добавлено.${result.warning ? ` ${result.warning}` : ''}`); router.refresh();
    });
  }

  return <section aria-label="Быстрое редактирование" className="space-y-3">
    <p className="text-sm font-semibold">Быстрое редактирование</p>
    <label className="block text-sm">Название
      <input className="tg-editor-control mt-1 min-h-11 w-full px-3 py-2 text-base" value={name} maxLength={300} disabled={disabled} onChange={e=>setName(e.target.value)}/>
    </label>
    <label className="block text-sm">Цена, {p.currency}
      <input className="tg-editor-control mt-1 min-h-11 w-full px-3 py-2 text-base" inputMode="decimal" value={price} disabled={disabled} onChange={e=>setPrice(e.target.value)}/>
    </label>
    <label className="block text-sm">Местонахождение
      <select className="tg-editor-control mt-1 min-h-11 w-full px-3 py-2 text-base" value={location} disabled={disabled} onChange={e=>setLocation(normalizeProductLocation(e.target.value))}>
        <option value="unknown">Не указано</option><option value="almaty">Алматы</option><option value="austria">Австрия</option>
      </select>
    </label>
    <button type="button" className="tg-editor-chip min-h-11 w-full px-3 py-2 font-semibold disabled:opacity-40" disabled={disabled || !dirty} onClick={save}>Сохранить изменения</button>
    {dirty && <p className="text-xs">Есть несохранённые изменения.</p>}
    <button type="button" className="tg-editor-chip min-h-11 w-full px-3 py-2" disabled={disabled} aria-expanded={photosOpen} onClick={togglePhotos}>Фото</button>
    {photosOpen && <div className="space-y-2">
      <p className="text-xs">Фото сохраняются сразу. Выберите снимок, который будет главным.</p>
      <div className="grid grid-cols-3 gap-2">{images?.map((image,index)=><button type="button" key={image.id} className="tg-editor-chip min-w-0 overflow-hidden p-1 disabled:opacity-60" disabled={disabled || image.ist_hauptbild} aria-label={image.ist_hauptbild ? `Главное фото ${index+1}` : `Сделать главным фото ${index+1}`} onClick={()=>void perform(async()=>{
        const result=await setProductQuickMainImageAction({id:p.id,bildId:image.id});
        if (!result.ok) {setError(result.error);return;}
        setImages(current=>current?.map(item=>({...item,ist_hauptbild:item.id===image.id}))??null);
        setMessage(`Главное фото сохранено.${result.warning ? ` ${result.warning}` : ''}`);router.refresh();
      })}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={image.url_thumb || image.url} alt={`Фото ${index+1}`} className="aspect-square w-full rounded-lg object-cover"/>
        <span className="block py-1 text-xs">{image.ist_hauptbild ? 'Главное' : 'Выбрать'}</span>
      </button>)}</div>
      {images?.length===0 && <p className="text-sm">Фото пока нет.</p>}
      <label className="block text-sm">Добавить фото
        <input type="file" accept="image/*" disabled={disabled || images===null} className="mt-1 block min-h-11 w-full min-w-0 text-sm" onChange={e=>{upload(e.target.files?.[0]);e.target.value='';}}/>
      </label>
      {images===null && !busy && <button type="button" className="tg-editor-chip min-h-11 w-full" onClick={loadPhotos}>Загрузить фото повторно</button>}
    </div>}
    {error && <p role="alert" className="text-sm" style={{color:'var(--tg-app-destructive-text)'}}>{error}</p>}
    {message && <p role="status" className="text-sm">{message}</p>}
  </section>;
}
