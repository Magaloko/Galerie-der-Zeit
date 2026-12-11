import {expect,it,vi} from 'vitest';
const m=vi.hoisted(()=>({query:vi.fn()}));
vi.mock('@/lib/auth/config',()=>({requireAdminSession:async()=>null}));
vi.mock('@/lib/db',()=>({query:m.query}));
import {GET} from '@/app/api/test-loyalty/route';
it('does not expose internal loyalty diagnostics to anonymous clients',async()=>{
 m.query.mockRejectedValue(new Error('Database must not be read anonymously'));
 expect((await GET()).status).toBe(401);expect(m.query).not.toHaveBeenCalled();
});
