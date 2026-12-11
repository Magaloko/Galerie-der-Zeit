'use client';
import { useRef, useState, type FormEvent } from 'react';
import { signIn } from 'next-auth/react';
import { useRouter } from 'next/navigation';

export function SocialCompleteForm() {
  const router=useRouter();
  const lock=useRef(false);
  const [pending,setPending]=useState(false);
  const [error,setError]=useState(false);
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(lock.current)return;
    const data=new FormData(event.currentTarget);
    lock.current=true;setPending(true);setError(false);
    try {
      const result=await signIn('social-complete',{
        accountType:String(data.get('accountType') ?? ''),
        password:String(data.get('password') ?? ''),
        totpCode:String(data.get('totpCode') ?? ''),
        redirect:false,redirectTo:'/post-login',
      });
      if(!result || result.error || !result.ok){setError(true);return;}
      router.replace('/post-login');router.refresh();
    } catch {setError(true);}
    finally {lock.current=false;setPending(false);}
  }
  return <form onSubmit={submit} className="space-y-4">
    <p>Выберите существующий аккаунт. При первом подключении Google введите пароль этого аккаунта. Новые аккаунты и права администратора здесь не создаются.</p>
    <label className="block">Аккаунт<select name="accountType" className="block w-full min-h-12" defaultValue="customer"><option value="customer">Покупатель</option><option value="admin">Администратор</option></select></label>
    <label className="block">Пароль существующего аккаунта<input name="password" type="password" autoComplete="current-password" maxLength={256} className="block w-full min-h-12"/></label>
    <label className="block">Код 2FA<input name="totpCode" inputMode="text" autoComplete="one-time-code" maxLength={8} pattern="[0-9]{6}|[A-Za-z0-9_\-]{8}" title="Код из приложения или резервный код" className="block w-full min-h-12"/></label>
    <p className="text-sm">Если у администратора включена 2FA, код обязателен при каждом входе. Подтверждение действует 5 минут, не более 5 попыток.</p>
    {error && <p role="alert">Не удалось подтвердить вход. Проверьте тип аккаунта, пароль первой привязки и код 2FA. Если аккаунт не привязан или подтверждение истекло, начните вход заново.</p>}
    <button type="submit" disabled={pending} className="btn-coral w-full min-h-12">{pending?'Проверка…':'Подтвердить вход'}</button>
    <a href="/login">Начать заново</a>
  </form>;
}
