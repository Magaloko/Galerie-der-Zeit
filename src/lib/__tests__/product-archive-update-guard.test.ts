import { beforeEach,expect,it,vi } from 'vitest';
const m=vi.hoisted(()=>({ query:vi.fn() }));
vi.mock('@/lib/db',()=>({query:m.query,withTransaction:vi.fn()}));
vi.mock('@/lib/cache/public-catalog',()=>({revalidatePublicCatalogCache:vi.fn()}));
import { produktAktualisieren } from '@/lib/db/produkte';
beforeEach(()=>{vi.resetAllMocks();m.query.mockResolvedValue({rows:[],rowCount:0});});
it('atomically rejects a stale visible save after the product was archived',async()=>{
  await expect(produktAktualisieren('p',{aktiv:true,b2c_mode:'visible'})).rejects.toThrow('архив');
  expect(m.query.mock.calls[0][0]).toContain("NULLIF(meta->>'admin_archived_at','') IS NULL");
});
