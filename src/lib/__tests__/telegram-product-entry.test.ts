import {beforeEach,expect,it,vi} from 'vitest';
const m=vi.hoisted(()=>({query:vi.fn()}));
vi.mock('@/lib/db',()=>({query:m.query}));
import {productStartDestination} from '@/lib/telegram/product-entry';
const id='11111111-1111-4111-8111-111111111111';
beforeEach(()=>{vi.clearAllMocks();m.query.mockResolvedValue({rows:[{id,slug:'vase / blau',name:'Ваза'}]})});
it('resolves a UUID start to the exact encoded public product route',async()=>{
 expect(await productStartDestination('item_'+id)).toBe('/tg/produkt/vase%20%2F%20blau');
 expect(m.query.mock.calls[0][1]).toEqual([id]);
 expect(m.query.mock.calls[0][0]).toMatch(/veroeffentlicht_am/);
 expect(m.query.mock.calls[0][0]).toMatch(/k\.aktiv/);
});
it('opens only a prefilled inquiry, never sends it',async()=>{
 const dest=await productStartDestination('ask_'+id);expect(dest).toContain('/tg/kontakt?');
 const p=new URL('https://example.test'+dest).searchParams;expect(p.get('produkt')).toBe(id);expect(p.get('name')).toBe('Ваза');
});
it.each(['','item_secret','https://bad.test','item_'+id+'?admin=1'])('ignores malformed start %s without database work',async value=>{
 expect(await productStartDestination(value)).toBeNull();expect(m.query).not.toHaveBeenCalled();
});
it('falls back to the catalogue when no public product matches',async()=>{m.query.mockResolvedValue({rows:[]});expect(await productStartDestination('item_'+id)).toBeNull()});