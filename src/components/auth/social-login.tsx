'use client';
import { useEffect, useState } from 'react';
import { getProviders, signIn } from 'next-auth/react';

export function SocialLogin() {
  const [providers,setProviders]=useState<string[]>([]);
  const [pending,setPending]=useState(false);
  const [error,setError]=useState(false);
  useEffect(()=>{let active=true;void getProviders().then(result=>{if(active)setProviders(['google'].filter(id=>result?.[id]));}).catch(()=>{if(active)setError(true);});return()=>{active=false;};},[]);
  return <div className="space-y-3 mt-6">
    {providers.map(id=><button key={id} type="button" disabled={pending} className="btn-coral w-full min-h-12" onClick={async()=>{if(pending)return;setPending(true);try{await signIn(id,{redirectTo:'/login/social'});}catch{setError(true);setPending(false);}}}>Войти через Google</button>)}
    {error && <p role="alert">Не удалось открыть вход. Попробуйте позже.</p>}
    {providers.length>0 && <p className="text-sm">Существующие аккаунты: Google подключается с подтверждением паролем. Права доступа не меняются.</p>}
  </div>;
}
