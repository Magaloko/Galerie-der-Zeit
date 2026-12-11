import {expect,it,vi} from 'vitest';
import type { NextConfig } from 'next';
vi.mock('@sentry/nextjs',()=>({withSentryConfig:(config:NextConfig)=>config}));
import config from '../../../next.config';
it.each(['/admin/loyalty/scan','/app/loyalty/scan'])('allows the scanner at %s to request the camera without enabling microphones',async path=>{
 const rules=await config.headers!();
 const headers=rules.filter(r=>r.source==='/(.*)'||r.source===path).flatMap(r=>r.headers);
 const policy=headers.filter(h=>h.key.toLowerCase()==='permissions-policy').at(-1)!.value;
 expect(policy).toContain('camera=(self)');expect(policy).toContain('microphone=()');
});
