// @vitest-environment jsdom
import React from 'react';
import Link from 'next/link';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const mocks=vi.hoisted(()=>({auth:vi.fn(),badges:vi.fn(),unread:vi.fn()}));
vi.mock('@/lib/auth/config',()=>({auth:mocks.auth}));
vi.mock('next/navigation',()=>({redirect:(href:string)=>{throw new Error(`redirect:${href}`);}}));
vi.mock('@/lib/db/dashboard-v2',()=>({adminBadgeCounts:mocks.badges}));
vi.mock('@/lib/notifications/lead-notify',()=>({ungeleseneCount:mocks.unread}));
vi.mock('@/components/layout/admin-sidebar',()=>({AdminSidebar:()=> <button>Открыть меню</button>}));
vi.mock('@/components/layout/admin-bell',()=>({AdminBell:()=> <Link href="/admin/leads">Обращения</Link>}));
vi.mock('@/components/layout/command-menu',()=>({CommandMenu:()=> <button>Поиск</button>}));
vi.mock('@/components/layout/order-peek',()=>({OrderPeek:()=> <button>Заказы</button>}));
vi.mock('@/components/layout/session-provider',()=>({AuthSessionProvider:({children}:{children:React.ReactNode})=>children}));
import Layout from '@/app/(admin)/admin/layout';
afterEach(cleanup);
beforeEach(()=>{vi.resetAllMocks();mocks.auth.mockResolvedValue({user:{name:'Admin',role:'admin'}});mocks.badges.mockResolvedValue({});mocks.unread.mockResolvedValue(0);});
it('keeps the classic shell, menu, search and view switch around the actual content',async()=>{
  const {container}=render(await Layout({children:<h1>Обзор</h1>}));
  expect(container.querySelector('.classic-admin-shell .classic-admin-topbar')).toBeTruthy();
  expect(screen.getByRole('main').textContent).toContain('Обзор');
  expect(screen.getByRole('button',{name:'Открыть меню'})).toBeTruthy();
  expect(screen.getByRole('button',{name:'Поиск'})).toBeTruthy();
});
it.each([['customer','/kunde'],['affiliate','/affiliate'],['unknown','/login']])('does not grant %s access after the visual changes',async(role,href)=>{
  mocks.auth.mockResolvedValue({user:{role}});
  await expect(Layout({children:<div>Private</div>})).rejects.toThrow(`redirect:${href}`);
  expect(mocks.badges).not.toHaveBeenCalled();
});
it('retains the login redirect for unauthenticated visitors',async()=>{
  mocks.auth.mockResolvedValue(null);
  await expect(Layout({children:<div>Private</div>})).rejects.toThrow('redirect:/login');
});
