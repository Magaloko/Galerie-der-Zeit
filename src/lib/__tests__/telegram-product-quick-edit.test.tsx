// @vitest-environment jsdom
import React from 'react';
import { beforeEach, afterEach, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
const m = vi.hoisted(() => ({ save: vi.fn(), load: vi.fn(), main: vi.fn(), upload: vi.fn(), refresh: vi.fn(), busy: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: m.refresh }) }));
vi.mock('@/app/(telegram)/tg/admin/produkte/quick-edit-action', () => ({ saveProductQuickEditAction: m.save, loadProductQuickImagesAction: m.load, setProductQuickMainImageAction: m.main, uploadProductQuickImageAction: m.upload }));
import { ProductQuickEdit } from '@/app/(telegram)/tg/admin/produkte/quick-edit';
const props = { id: 'product-1', name: 'Жемчуг', preis: 551000, location: 'almaty', currency: 'KZT', disabled: false, onBusyChange: m.busy };
beforeEach(() => { vi.resetAllMocks(); m.save.mockResolvedValue({ok:true}); m.load.mockResolvedValue({ok:true,bilder:[]}); });
afterEach(cleanup);
it('saves all quick fields, preserving decimal comma and trimming name', async () => {
 render(<ProductQuickEdit {...props}/>);
 fireEvent.change(screen.getByLabelText('Название'), {target:{value:'  Новое имя  '}});
 fireEvent.change(screen.getByLabelText('Цена, KZT'), {target:{value:'125,50'}});
 fireEvent.change(screen.getByLabelText('Местонахождение'), {target:{value:'austria'}});
 fireEvent.click(screen.getByRole('button',{name:'Сохранить изменения'}));
 await waitFor(()=>expect(m.save).toHaveBeenCalledWith({id:props.id,name:'Новое имя',preis:125.5,versandstandort:'austria'}));
 expect(await screen.findByText('Изменения сохранены.')).toBeVisible();
});
it('rejects partial numbers without sending a mutation', () => {
 render(<ProductQuickEdit {...props}/>);
 fireEvent.change(screen.getByLabelText('Цена, KZT'),{target:{value:'125abc'}});
 fireEvent.click(screen.getByRole('button',{name:'Сохранить изменения'}));
 expect(m.save).not.toHaveBeenCalled(); expect(screen.getByRole('alert')).toBeVisible();
});
it('loads photos only on request and retains unsaved field drafts through a photo change', async () => {
 m.load.mockResolvedValue({ok:true,bilder:[{id:'img-1',url:'/one.jpg',ist_hauptbild:false}]}); m.main.mockResolvedValue({ok:true,warning:'Канал не обновлён'});
 render(<ProductQuickEdit {...props}/>);
 expect(m.load).not.toHaveBeenCalled();
 fireEvent.change(screen.getByLabelText('Название'),{target:{value:'Черновик имени'}});
 fireEvent.click(screen.getByRole('button',{name:'Фото'}));
 fireEvent.click(await screen.findByRole('button',{name:'Сделать главным фото 1'}));
 await waitFor(()=>expect(m.main).toHaveBeenCalledWith({id:props.id,bildId:'img-1'}));
 expect(screen.getByLabelText('Название')).toHaveValue('Черновик имени');
 expect(await screen.findByText(/Канал не обновлён/)).toBeVisible();
});
it('locks duplicate saves and releases the row after failures', async () => {
 let resolve!: (v:unknown)=>void; m.save.mockReturnValue(new Promise(r=>{resolve=r;}));
 render(<ProductQuickEdit {...props}/>);
 fireEvent.change(screen.getByLabelText('Название'),{target:{value:'Новое имя'}});
 const save=screen.getByRole('button',{name:'Сохранить изменения'}); fireEvent.click(save); fireEvent.click(save);
 expect(m.save).toHaveBeenCalledOnce(); expect(m.busy).toHaveBeenCalledWith(true);
 resolve({ok:false,error:'Не сохранено'});
 expect(await screen.findByRole('alert')).toHaveTextContent('Не сохранено');
 await waitFor(()=>expect(m.busy).toHaveBeenLastCalledWith(false));
});
it('retries photo loading after failure and uploads without losing dirty fields', async () => {
 m.load.mockResolvedValueOnce({ok:false,error:'Ошибка загрузки'}).mockResolvedValueOnce({ok:true,bilder:[]});
 m.upload.mockResolvedValue({ok:true,bild:{id:'new',url:'/new.jpg',ist_hauptbild:true},warning:'Проверьте канал'});
 render(<ProductQuickEdit {...props}/>);
 fireEvent.change(screen.getByLabelText('Название'),{target:{value:'Несохранённое имя'}});
 fireEvent.click(screen.getByRole('button',{name:'Фото'}));
 expect(await screen.findByRole('alert')).toHaveTextContent('Ошибка загрузки');
 fireEvent.click(screen.getByRole('button',{name:'Загрузить фото повторно'}));
 const input = await screen.findByLabelText('Добавить фото');
 await waitFor(()=>expect(input).toBeEnabled());
 const file = new File(['photo'],'pearl.jpg',{type:'image/jpeg'});
 fireEvent.change(input,{target:{files:[file]}});
 await waitFor(()=>expect(m.upload).toHaveBeenCalledOnce());
 const data=m.upload.mock.calls[0][0] as FormData;
 expect(data.get('produktId')).toBe(props.id); expect(data.get('file')).toBe(file);
 expect(await screen.findByRole('button',{name:'Главное фото 1'})).toBeDisabled();
 expect(screen.getByLabelText('Название')).toHaveValue('Несохранённое имя');
 expect(screen.getByRole('status')).toHaveTextContent('Проверьте канал');
});

it('reloads actual photos after an uncertain upload before allowing another attempt', async () => {
 m.load.mockResolvedValueOnce({ok:true,bilder:[]}).mockResolvedValueOnce({ok:true,bilder:[{id:'persisted',url:'/saved.jpg',ist_hauptbild:true}]});
 m.upload.mockResolvedValue({ok:false,error:'Ошибка после записи'});
 render(<ProductQuickEdit {...props}/>);
 fireEvent.click(screen.getByRole('button',{name:'Фото'}));
 const input=await screen.findByLabelText('Добавить фото');
 await waitFor(()=>expect(input).toBeEnabled());
 fireEvent.change(input,{target:{files:[new File(['photo'],'saved.jpg',{type:'image/jpeg'})]}});
 expect(await screen.findByRole('button',{name:'Главное фото 1'})).toBeVisible();
 expect(screen.getByRole('alert')).toHaveTextContent('Проверьте фотографии перед повторной загрузкой');
 expect(m.upload).toHaveBeenCalledOnce();
});
