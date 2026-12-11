import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
it('offers the same social entry on admin and customer login without removing passwords',()=>{
  for(const file of ['src/app/(auth)/login/page.tsx','src/app/kunde/anmelden/form.tsx']){
    const source=readFileSync(file,'utf8');
    expect(source).toContain('<SocialLogin');
    expect(source).toContain('name="password"');
    expect(source.indexOf('<SocialLogin')).toBeLessThan(source.indexOf('<form'));
  }
});
