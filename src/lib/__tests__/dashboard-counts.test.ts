import {it,expect,vi,beforeEach} from 'vitest';
const {query}=vi.hoisted(()=>({query:vi.fn()}));
vi.mock('../db/index',()=>({query}));
import {adminBadgeCounts,__clearBadgeCache} from '../db/dashboard-v2';
beforeEach(()=>{__clearBadgeCache();vi.clearAllMocks();});
it('propagates database failures to strict dashboard consumers',async()=>{
 query.mockRejectedValue(new Error('offline'));
 await expect(adminBadgeCounts({strict:true})).rejects.toThrow('offline');
});
it('retains the legacy badge fallback for other consumers',async()=>{
 query.mockRejectedValue(new Error('offline'));
 const warning=vi.spyOn(console,'warn').mockImplementation(()=>{});
 await expect(adminBadgeCounts()).resolves.toMatchObject({orders_pending:0,crm_tasks_today:0});
 warning.mockRestore();
});