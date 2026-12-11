// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import SocialPage from '@/app/(auth)/login/social/page';
import { SocialCompleteForm } from '@/app/(auth)/login/social/form';
import { SocialLogin } from '@/components/auth/social-login';
const m=vi.hoisted(()=>({signIn:vi.fn(),providers:vi.fn(),replace:vi.fn(),refresh:vi.fn()}));
vi.mock('next/navigation',()=>({useRouter:()=>({replace:m.replace,refresh:m.refresh})}));
vi.mock('next-auth/react',()=>({signIn:m.signIn,getProviders:m.providers}));
afterEach(()=>{cleanup();vi.clearAllMocks();});
it('renders a confirmation page without consuming the proof on GET',()=>{
  render(<SocialPage/>);
  expect(screen.getByRole('button',{name:'Подтвердить вход'})).toBeTruthy();
  expect(m.signIn).not.toHaveBeenCalled();
  expect(screen.getByText(/Telegram:.*бот/)).toBeTruthy();
});
it('completes selected existing account with no client-supplied identity and redirects only on success',async()=>{
  m.signIn.mockResolvedValue({ok:true});
  render(<SocialCompleteForm/>);
  fireEvent.change(screen.getByLabelText('Аккаунт'),{target:{value:'admin'}});
  fireEvent.change(screen.getByLabelText('Пароль существующего аккаунта'),{target:{value:'test-pass'}});
  fireEvent.change(screen.getByLabelText('Код 2FA'),{target:{value:'123456'}});
  fireEvent.click(screen.getByRole('button',{name:'Подтвердить вход'}));
  await waitFor(()=>expect(m.signIn).toHaveBeenCalledWith('social-complete',{accountType:'admin',password:'test-pass',totpCode:'123456',redirect:false,redirectTo:'/post-login'}));
  await waitFor(()=>expect(m.replace).toHaveBeenCalledWith('/post-login'));
});
it('shows only configured provider buttons and starts OIDC without requesting roles',async()=>{
  m.providers.mockResolvedValue({google:{id:'google'},telegram:{id:'telegram'}});
  render(<SocialLogin/>);
  fireEvent.click(await screen.findByRole('button',{name:'Войти через Google'}));
  expect(m.signIn).toHaveBeenCalledWith('google',{redirectTo:'/login/social'});
  const telegram=screen.getByRole('button',{name:'Войти через Telegram'});
  expect(screen.getAllByRole('button')[0].textContent).toBe('Войти через Google');
  expect(telegram.className).not.toContain('btn-coral');
});
