import {routeAssistantRequest} from './agent-router';
import {AgentController} from './agent.controller';
import {readDayRange} from './read-date';
const now=new Date('2026-11-21T18:00:00Z'),owner='11111111-1111-4111-8111-111111111111';
describe('selected read days',()=>{
 beforeEach(()=>jest.useFakeTimers({now}));afterEach(()=>jest.useRealTimers());
 it('accepts whitespace around numeric separators',()=>expect(routeAssistantRequest('وظایف ۱۴۰۵ / ۹ / ۱')).toMatchObject({kind:'assistant-read',intent:{day:{kind:'jalali',year:1405,month:9,day:1}}}));
 it.each(['کارهای ۱/۹','کارهای ۱ آذر','وظایف 1405/9'])('clarifies incomplete dates instead of falling into chat: %s',text=>expect(routeAssistantRequest(text,{mode:'chat'}).kind).toBe('unsupported'));
 it('preserves raw memory query text in selected-day requests',()=>expect(routeAssistantRequest('وظایف فردا | حافظه: پروژه‌ي كيان')).toMatchObject({intent:{day:{kind:'tomorrow'},memoryQuery:'پروژه‌ي كيان'}}));
 it.each(['سفر فردا','سفر ۱۲۳','پروژه‌ي كيان'])('preserves a natural compound memory query: %s',query=>expect(routeAssistantRequest('وظایف فردا و حافظه: '+query)).toMatchObject({kind:'assistant-read',intent:{day:{kind:'tomorrow'},memoryQuery:query}}));
 it.each(['وظایف فردا','کارهایم فردا','وظیفه‌های فردا','کار های فردا','فردا چه کارهایی دارم؟','فردا چه کارایی دارم؟','کارهای فردام چیه؟','کارهای فردام رو نشون بده','وظایف ۱۴۰۵/۰۹/۰۱','وظایف 1405-9-1','وظایف ۱۴۰۵.۹.۱','کارهای روز ۱ آذر ۱۴۰۵ رو نشون بده'])('routes a bounded day read: %s',text=>expect(routeAssistantRequest(text,{mode:'chat'})).toMatchObject({kind:'assistant-read',intent:{tasks:'today',day:expect.any(Object)}}));
 it.each(['برنامه فردا','واسه فردام یه برنامه بچین','برای فردا برنامه بریز','برنامه ۱۴۰۵/۰۹/۰۱'])('routes selected-day planning: %s',text=>expect(routeAssistantRequest(text)).toMatchObject({kind:'daily-plan',intent:{day:expect.any(Object)}}));
 it.each(['وظایف ۱۴۰۴/۱۲/۳۰','وظایف ۱۴۰۵/۱۳/۱','وظایف ۰۱/۰۹/۰۵','وظایف فردا و امروز','برنامه ۱۴۰۵/۰۹/۰۱ و حذف کن'])('clarifies without a write: %s',text=>expect(routeAssistantRequest(text,{mode:'chat'}).kind).toBe('unsupported'));
 it('reads tomorrow only through owner-scoped executor with the exact Tehran interval',async()=>{
  const tasks={plan:routeAssistantRequest,read:jest.fn(async()=>({items:[],total:0,limit:10,offset:0,asOf:now.toISOString(),hasPrevious:false,nextCursor:null,highTotal:0,todayTotal:0})),prepare:jest.fn()};
  const result:any=await new AgentController(tasks as any).route({memoryOwner:owner,headers:{}} as any,{text:'وظایف فردا'});
  expect(tasks.read).toHaveBeenCalledWith(owner,'today',undefined,now,{start:Date.parse('2026-11-21T20:30:00Z'),end:Date.parse('2026-11-22T20:30:00Z')},true);
  expect(result.message).toContain('فردا');expect(tasks.prepare).not.toHaveBeenCalled();
 });
 it('plans only matching due dates without silently including overdue/high tasks',async()=>{
  const tasks={plan:routeAssistantRequest,dailyCandidates:jest.fn(async()=>({items:[],total:0,complete:true})),prepare:jest.fn()};
  const result:any=await new AgentController(tasks as any).route({memoryOwner:owner,headers:{}} as any,{text:'برنامه فردا'});
  expect(tasks.dailyCandidates).toHaveBeenCalledWith(owner,now,{start:Date.parse('2026-11-21T20:30:00Z'),end:Date.parse('2026-11-22T20:30:00Z')},'today');
  expect(result.message).toContain('فردا');expect(result.message).toContain('عقب');expect(tasks.prepare).not.toHaveBeenCalled();
 });
});

describe('Jalali calendar and Tehran civil boundaries',()=>{
 it.each(['Asia/Tehran','America/Los_Angeles','UTC'])('is independent of host timezone %s',zone=>{
  const previous=process.env.TZ;try{process.env.TZ=zone;expect(readDayRange({kind:'jalali',year:1405,month:9,day:1},now)).toEqual({start:Date.parse('2026-11-21T20:30:00Z'),end:Date.parse('2026-11-22T20:30:00Z')});}finally{if(previous===undefined)delete process.env.TZ;else process.env.TZ=previous}
 });
 it.each([
  [1403,12,30,'2025-03-19T20:30:00.000Z','2025-03-20T20:30:00.000Z'],
  [1404,1,1,'2025-03-20T20:30:00.000Z','2025-03-21T20:30:00.000Z'],
  [1399,12,30,'2021-03-19T20:30:00.000Z','2021-03-20T20:30:00.000Z'],
  [1400,1,2,'2021-03-21T20:30:00.000Z','2021-03-22T19:30:00.000Z'],
  [1405,6,31,'2026-09-21T20:30:00.000Z','2026-09-22T20:30:00.000Z'],
 ])('resolves %s/%s/%s exactly',(year,month,day,start,end)=>{
  const result=readDayRange({kind:'jalali',year,month,day},now);
  expect(new Date(result.start).toISOString()).toBe(start);expect(new Date(result.end).toISOString()).toBe(end);
 });
 it('moves tomorrow across Tehran midnight and Jalali new year',()=>{
  const result=readDayRange({kind:'tomorrow'},new Date('2025-03-20T20:29:59.999Z'));
  expect(new Date(result.start).toISOString()).toBe('2025-03-20T20:30:00.000Z');
 });
 it.each([[1404,12,30],[1405,7,31],[1405,0,1],[1299,1,1],[1500,1,1]])('rejects invalid/out-of-range %s/%s/%s',(year,month,day)=>expect(()=>readDayRange({kind:'jalali',year,month,day},now)).toThrow());
});
