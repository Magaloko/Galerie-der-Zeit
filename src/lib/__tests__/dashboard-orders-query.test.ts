import { expect, it, vi } from 'vitest';
const query=vi.hoisted(()=>vi.fn());
vi.mock('@/lib/db/index',()=>({query}));
import { letzteOrders } from '@/lib/db/statistiken';
it('excludes archived orders from the recent dashboard query without changing history',async()=>{
  query.mockResolvedValue({rows:[]});
  expect(await letzteOrders(6)).toEqual([]);
  expect(query).toHaveBeenCalledWith(expect.stringContaining('WHERE admin_archived_at IS NULL'),[6]);
});
