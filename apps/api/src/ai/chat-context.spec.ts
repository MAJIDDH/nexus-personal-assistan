import {ChatContextManager,CONTEXT_BYTES} from './chat-context';
describe('bounded temporary context',()=>{
 let now=1000;let manager:ChatContextManager;
 beforeEach(()=>{now=1000;manager=new ChatContextManager(()=>now)});
 afterEach(()=>manager.destroy());
 const begin=(id='a',owner='owner',memory=false)=>manager.begin(owner,id,memory,false);
 it('expires, trims whole turns and reports lost context',()=>{
  let lease=begin();manager.finish(lease,'سلام','پاسخ');
  now+=30*60*1000+1;lease=begin();expect(lease.reset).toBe(true);expect(lease.history).toEqual([]);manager.release(lease);
  for(let i=0;i<20;i++){lease=begin();manager.finish(lease,'سؤال '+i,'پاسخ '+i)}
  lease=begin();expect(lease.history.length).toBeLessThanOrEqual(24);
  const context=manager.input(lease,'سلام',[]);expect(Buffer.byteLength(JSON.stringify(context))).toBeLessThanOrEqual(CONTEXT_BYTES);
 });
 it('never silently truncates a long answer or stores orphan messages',()=>{
  const lease=begin();const meta=manager.finish(lease,'سلام','x'.repeat(7000));expect(meta.truncated).toBe(true);
  expect(begin().history).toEqual([]);
 });
 it('clears memory-tainted history on consent change',()=>{
  const lease=begin('a','owner',true);manager.finish(lease,'حافظه','پاسخ');
  expect(begin('a','owner',false).history).toEqual([]);
 });
 it('enforces capacity without evicting live/busy conversations',()=>{
  for(let i=0;i<4;i++)begin(String(i));expect(()=>begin('5')).toThrow();
  expect(()=>begin('0','another')).toThrow();
 });
 it('enforces the global cap independently of owner caps',()=>{
  for(let i=0;i<100;i++)begin(String(i),'owner-'+i);
  expect(()=>begin('over','owner-over')).toThrow();
 });
 it('rejects oversized current input even without history',()=>{
  const lease=begin();expect(()=>manager.input(lease,'ژ'.repeat(4000),[])).toThrow();
 });
 it('bounds restored seed even when the next model request fails',()=>{
  const lease=manager.begin('owner','seed',false,false,Array.from({length:6},(_,i)=>({role:i%2?'assistant':'user',content:'ژ'.repeat(2000)})));
  manager.release(lease);const next=manager.begin('owner','seed',false,false);
  expect(Buffer.byteLength(JSON.stringify(next.history))).toBeLessThanOrEqual(CONTEXT_BYTES-100);expect(next.truncated).toBe(true);
 });
 it('a disposed generation cannot commit into a recreated session',()=>{
  const old=begin();manager.dispose('owner','a');const fresh=begin();
  manager.finish(old,'قدیمی','دیررس');expect(fresh.history).toEqual([]);expect(old.controller.signal.aborted).toBe(true);
 });
 it('does not commit a response after idle expiry even before the sweep timer',()=>{
  const lease=begin();now+=30*60*1000+1;manager.finish(lease,'قدیمی','پاسخ');expect(lease.session.messages).toEqual([]);
 });
});
