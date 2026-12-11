import { expect, it, vi } from 'vitest';
const m=vi.hoisted(()=>({issue:vi.fn(),invalidate:vi.fn(),mail:vi.fn(),url:vi.fn()}));
vi.mock('@/lib/db/benutzer',()=>({benutzerSetupTokenSetzen:m.issue,benutzerSetupTokenVerwerfen:m.invalidate}));
vi.mock('@/lib/email',()=>({sendEmailStrict:m.mail}));
vi.mock('@/lib/site-url',()=>({siteUrl:m.url}));
vi.mock('@/lib/utils/rate-limit',()=>({rateLimitAsync:async()=>({erlaubt:true})}));
vi.mock('next/headers',()=>({headers:async()=>new Headers({'x-real-ip':'192.0.2.45'})}));
import { adminPasswortVergessenAction } from '@/app/(auth)/passwort-vergessen/actions';

it('revokes this request token if reset-link construction fails before delivery',async()=>{
  m.issue.mockResolvedValue('c'.repeat(48));
  m.invalidate.mockResolvedValue(undefined);
  m.url.mockImplementation(()=>{throw new Error('synthetic missing site URL');});
  const log=vi.spyOn(console,'error').mockImplementation(()=>{});
  try {
    const form=new FormData();form.set('email','url-failure@test.invalid');
    expect(await adminPasswortVergessenAction(null,form)).toEqual({ok:true});
    expect(m.invalidate).toHaveBeenCalledWith('url-failure@test.invalid','c'.repeat(48));
    expect(m.mail).not.toHaveBeenCalled();
    expect(JSON.stringify(log.mock.calls)).not.toContain('synthetic missing site URL');
  } finally {log.mockRestore();}
});
