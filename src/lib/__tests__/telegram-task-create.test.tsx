// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const mocks=vi.hoisted(()=>({create:vi.fn(),push:vi.fn(),refresh:vi.fn()}));
vi.mock('next/navigation',()=>({useRouter:()=>({push:mocks.push,refresh:mocks.refresh})}));
vi.mock('@/app/(telegram)/tg/admin/tasks/actions',()=>({createTelegramTaskAction:mocks.create}));
import { NewTaskForm } from '@/app/(telegram)/tg/admin/tasks/neu/task-form';
afterEach(cleanup);
beforeEach(()=>{vi.resetAllMocks();mocks.create.mockResolvedValue({ok:true});});
it('creates a real task and returns to the worklist',async()=>{
  render(<NewTaskForm/>);
  fireEvent.change(screen.getByLabelText('Название'),{target:{value:'Позвонить'}});
  fireEvent.change(screen.getByLabelText('Следующий шаг'),{target:{value:'Уточнить доставку'}});
  fireEvent.click(screen.getByRole('button',{name:'Создать задачу'}));
  await waitFor(()=>expect(mocks.push).toHaveBeenCalledWith('/tg/admin/tasks'));
  expect(mocks.create).toHaveBeenCalledWith({title:'Позвонить',note:'Уточнить доставку',priority:'normal',due:'',claim:true});
  expect(mocks.refresh).toHaveBeenCalled();
  expect((screen.getByRole('button',{name:'Создание…'}) as HTMLButtonElement).disabled).toBe(true);
});
it('submits an absolute deadline and allows leaving the task unassigned',async()=>{
  render(<NewTaskForm/>);
  fireEvent.change(screen.getByLabelText('Название'),{target:{value:'Позвонить'}});
  fireEvent.change(screen.getByLabelText('Срок (время устройства)'),{target:{value:'2026-11-25T12:30'}});
  fireEvent.click(screen.getByLabelText('Назначить себе'));
  fireEvent.click(screen.getByRole('button',{name:'Создать задачу'}));
  await waitFor(()=>expect(mocks.push).toHaveBeenCalled());
  expect(mocks.create).toHaveBeenCalledWith(expect.objectContaining({due:new Date('2026-11-25T12:30').toISOString(),claim:false}));
});
it('keeps entered fields on failure for retry',async()=>{
  mocks.create.mockResolvedValue({ok:false,error:'Ошибка сохранения'});
  render(<NewTaskForm/>);
  fireEvent.change(screen.getByLabelText('Название'),{target:{value:'Позвонить'}});
  fireEvent.click(screen.getByRole('button',{name:'Создать задачу'}));
  await waitFor(()=>expect(screen.getByRole('alert').textContent).toBe('Ошибка сохранения'));
  expect((screen.getByLabelText('Название') as HTMLInputElement).value).toBe('Позвонить');
  expect(mocks.push).not.toHaveBeenCalled();
});
it('blocks duplicate submits while the first save is pending',async()=>{
  let done!:(value:{ok:boolean})=>void;
  mocks.create.mockImplementation(()=>new Promise(resolve=>{done=resolve;}));
  const {container}=render(<NewTaskForm/>);
  fireEvent.change(screen.getByLabelText('Название'),{target:{value:'Позвонить'}});
  fireEvent.submit(container.querySelector('form')!);
  fireEvent.submit(container.querySelector('form')!);
  expect(mocks.create).toHaveBeenCalledTimes(1);
  expect((screen.getByRole('button',{name:'Создание…'}) as HTMLButtonElement).disabled).toBe(true);
  done({ok:true});
  await waitFor(()=>expect(mocks.push).toHaveBeenCalled());
});
