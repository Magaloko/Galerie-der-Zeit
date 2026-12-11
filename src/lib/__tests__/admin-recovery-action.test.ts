import { expect, it, vi, beforeEach } from 'vitest';
const mocks=vi.hoisted(()=>({issue:vi.fn(),mail:vi.fn(),limit:vi.fn(),invalidate:vi.fn()}));
vi.mock('@/lib/db/benutzer',()=>({benutzerSetupTokenSetzen:mocks.issue,benutzerSetupTokenVerwerfen:mocks.invalidate}));
vi.mock('@/lib/email',()=>({sendEmailStrict:mocks.mail}));
vi.mock('@/lib/utils/rate-limit',()=>({rateLimitAsync:mocks.limit}));
vi.mock('next/headers',()=>({headers:async()=>new Headers({'x-real-ip':'127.0.0.1'})}));
import { adminPasswortVergessenAction } from '@/app/(auth)/passwort-vergessen/actions';
const form=()=>{const f=new FormData();f.set('email',' Admin@Test.Invalid ');return f;};
beforeEach(()=>{vi.clearAllMocks();mocks.limit.mockResolvedValue({erlaubt:true});mocks.issue.mockResolvedValue('a'.repeat(48));mocks.mail.mockResolvedValue(undefined);mocks.invalidate.mockResolvedValue(undefined);});
it('issues a one-hour admin link and awaits strict delivery',async()=>{
 let release!:()=>void; mocks.mail.mockImplementation(()=>new Promise<void>(r=>{release=r;}));
 let settled=false;const task=adminPasswortVergessenAction(null,form()).then(r=>{settled=true;return r;});
 await vi.waitFor(()=>expect(mocks.mail).toHaveBeenCalled());expect(settled).toBe(false);release();
 expect(await task).toEqual({ok:true});expect(mocks.issue).toHaveBeenCalledWith('admin@test.invalid',1);
 expect(mocks.mail.mock.calls[0][0].htmlContent).toContain('/passwort-setzen?token=');
});
it('does not disclose absent accounts or send mail for them',async()=>{mocks.issue.mockResolvedValue(null);expect(await adminPasswortVergessenAction(null,form())).toEqual({ok:true});expect(mocks.mail).not.toHaveBeenCalled();});
it('rate limits before issuing tokens without disclosing account existence',async()=>{mocks.limit.mockResolvedValue({erlaubt:false});expect(await adminPasswortVergessenAction(null,form())).toEqual({ok:true});expect(mocks.issue).not.toHaveBeenCalled();});
it('handles email failure without logging bearer tokens or enumerating accounts',async()=>{mocks.mail.mockRejectedValue(new Error('secret token'));const log=vi.spyOn(console,'error').mockImplementation(()=>{});expect(await adminPasswortVergessenAction(null,form())).toEqual({ok:true});expect(JSON.stringify(log.mock.calls)).not.toContain('secret token');log.mockRestore();});

it('awaits exact-token invalidation before acknowledging failed delivery',async()=>{
  const log=vi.spyOn(console,'error').mockImplementation(()=>{});
  mocks.mail.mockRejectedValue(new Error('mock-provider-sensitive-message'));
  let release!:()=>void;
  mocks.invalidate.mockImplementation(()=>new Promise<void>(r=>{release=r;}));
  let settled=false;
  const task=adminPasswortVergessenAction(null,form()).then(result=>{settled=true;return result;});
  await vi.waitFor(()=>expect(mocks.invalidate).toHaveBeenCalledWith('admin@test.invalid','a'.repeat(48)));
  expect(settled).toBe(false);
  release();
  expect(await task).toEqual({ok:true});
  expect(JSON.stringify(log.mock.calls)).not.toContain('mock-provider-sensitive-message');
  log.mockRestore();
});
