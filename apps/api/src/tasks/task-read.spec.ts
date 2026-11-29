import {TasksService} from './tasks.service';
const owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
const now=new Date('2026-11-01T10:00:00Z'),range={start:Date.parse('2026-10-31T20:30Z'),end:Date.parse('2026-11-01T20:30Z')};
const items=Array.from({length:11},(_,i)=>({id:`33333333-3333-4333-8333-${String(i).padStart(12,'0')}`,title:'مصنوعی '+i,status:'open',due_at:null,priority_score:20,version:1}));
describe('owned task report pagination',()=>{
 it('does not relabel a selected-day cursor as ordinary today',async()=>{
  const query=jest.fn(async()=>({rows:[{items,total:201,high_total:201,today_total:1,revision:'a'.repeat(32)}]}));
  const tasks=new TasksService({query} as any);
  const first=await tasks.read(owner,'today',undefined,now,range,undefined,true);
  query.mockClear();await expect(tasks.read(owner,'today',first.nextCursor!,now,range)).rejects.toThrow();expect(query).not.toHaveBeenCalled();
 });
 it('rejects a selected-day cursor on a different requested date',async()=>{
  const query=jest.fn(async()=>({rows:[{items,total:201,high_total:201,today_total:1,revision:'a'.repeat(32)}]}));
  const tasks=new TasksService({query} as any);
  const first=await tasks.read(owner,'today',undefined,now,range);
  query.mockClear();
  await expect((tasks.read as any)(owner,'today',first.nextCursor,now,{start:range.start+86400000,end:range.end+86400000},undefined,true)).rejects.toThrow();
  expect(query).not.toHaveBeenCalled();
 });
 const setup=()=>{const query=jest.fn(async(_sql?:string,_values?:unknown[])=>({rows:[{items,total:201,high_total:201,today_total:1,revision:'a'.repeat(32)}]}));const tasks=new TasksService({query} as any);const read=(who=owner,filter='summary',cursor?:string,at=now)=>(tasks as any).read(who,filter,cursor,at,range);return {query,read}};
 it('reports exact totals, bounds pages and signs the next keyset',async()=>{const {read}=setup();const p=await read();expect(p.items).toHaveLength(10);expect(p).toMatchObject({total:201,limit:10,offset:0,asOf:now.toISOString(),hasPrevious:false});expect(typeof p.nextCursor).toBe('string');expect((await read(owner,'summary',p.nextCursor)).offset).toBe(10)});
 it('rejects invalid identities, filters and forged cursors before querying',async()=>{const {read,query}=setup();await expect(read('invalid')).rejects.toThrow();await expect(read(owner,'delete')).rejects.toThrow();await expect(read(owner,'summary','forged')).rejects.toThrow();expect(query).not.toHaveBeenCalled()});
 it('binds cursors to owner, filter and expiry',async()=>{const {read,query}=setup(),p=await read();query.mockClear();for(const [who,filter,at]of [[other,'summary',now],[owner,'today',now],[owner,'summary',new Date(+now+601000)]] as const)await expect(read(who,filter,p.nextCursor,at)).rejects.toThrow();expect(query).not.toHaveBeenCalled()});
 it('rejects changed datasets rather than skipping/repeating rows',async()=>{const {read,query}=setup(),p=await read();query.mockResolvedValueOnce({rows:[{items,total:201,high_total:201,today_total:1,revision:'b'.repeat(32)}]});await expect(read(owner,'summary',p.nextCursor)).rejects.toThrow('تغییر')});
 it('keeps exact totals on an empty page and does not create another cursor',async()=>{const {read,query}=setup();query.mockResolvedValueOnce({rows:[{items:[],total:0,high_total:0,today_total:0,revision:'a'.repeat(32)}]});expect(await read()).toMatchObject({items:[],total:0,nextCursor:null})});
 it('rejects non-canonical cursor encodings before accessing data',async()=>{const {read,query}=setup(),p=await read();query.mockClear();await expect(read(owner,'summary',p.nextCursor+'!')).rejects.toThrow();expect(query).not.toHaveBeenCalled()});
 it('freezes the Tehran day and score time when midnight passes between pages',async()=>{const {read,query}=setup(),before=new Date('2026-11-01T20:29:59Z'),after=new Date('2026-11-01T20:31:00Z'),p=await read(owner,'summary',undefined,before);await read(owner,'summary',p.nextCursor,after);expect(query.mock.calls[1][1]).toEqual(expect.arrayContaining([before.toISOString(),new Date(range.start).toISOString(),new Date(range.end).toISOString()]))});
});
