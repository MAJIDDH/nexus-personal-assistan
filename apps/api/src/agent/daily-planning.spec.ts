import {routeAssistantRequest} from './agent-router';
import {rankDailyTasks} from './daily-planning';
import {tehranTodayRange} from './task-command.parser';
const now=new Date('2026-11-19T10:00:00Z'),range=tehranTodayRange(now);
const task=(id:string,due:string|null,score:number,project='personal')=>({id,title:'مصنوعی',due_at:due,priority_score:score,project_key:project,status:'open'} as any);
describe('daily planning read-only policy',()=>{
 it.each(['برنامه امروز','برنامه امروزم رو بده','لطفا برای امروز برنامه بده','امروز چیکار کنم؟','برای امروز برنامه بریزیم'])('routes %s deterministically',text=>expect(routeAssistantRequest(text).kind).toBe('daily-plan'));
 it('preserves existing write previews with daily words in titles',()=>expect(routeAssistantRequest('ایجاد وظیفه: برنامه امروز').kind).toBe('task-preview'));
 it('does not accept mixed writes or guessed preferences',()=>expect(routeAssistantRequest('برنامه امروز | حذف کارها').kind).toBe('unsupported'));
 it('ranks critical deadlines before future priority, then priority, confirmed project, stable id',()=>{
 const rows=[task('d',null,20),task('b',now.toISOString(),10),task('a',now.toISOString(),10,'nexus'),task('c',now.toISOString(),20)];
 expect(rankDailyTasks(rows,range,'nexus').map(t=>t.id)).toEqual(['c','a','b','d']);expect(rows[0].id).toBe('d');
 });
 it('uses the Tehran midnight boundary',()=>{expect(new Date(range.end).toISOString()).toBe('2026-11-19T20:30:00.000Z');expect(rankDailyTasks([task('future',new Date(range.end).toISOString(),20),task('today',new Date(range.end-1).toISOString(),4)],range).map(t=>t.id)).toEqual(['today','future']);});
 it.each(['یه برنامه برای امروز بده','یه برنامه واسه امروز بچین','امروزمو برنامه‌ریزی کن','برای برنامه‌ریزی امروز کمکم کن.','برنامه امروزمو بده','لطفاً برای امروزم برنامه بچین','میشه برنامه امروز من رو نشون بدی؟','برنامه امروزم چیه؟'])('routes colloquial %s without a model',text=>expect(routeAssistantRequest(text).kind).toBe('daily-plan'));
 it.each(['برنامه بریز','برای پس فردا برنامه بریز','یه برنامه برای امروز و فردا بده','برنامه امروز | ترجیح پروژه: nexus'])('clarifies %s without guessing',text=>expect(routeAssistantRequest(text).kind).toBe('unsupported'));
 it.each(['تأییدشده','تاییدشده','تأييد شده'])('normalizes the explicit preference label %s',word=>expect(routeAssistantRequest('برنامه امروز | ترجیح '+word+' پروژه: nexus')).toMatchObject({kind:'daily-plan',intent:{preferredProject:'nexus'}}));
 it('preserves raw memory queries and keeps discussion and write preview routes',()=>{
  expect(routeAssistantRequest('برنامه امروز | حافظه: برنامه‌ریزی فارسی')).toMatchObject({kind:'daily-plan',intent:{memoryQuery:'برنامه‌ریزی فارسی'}});
  expect(routeAssistantRequest('گفتگو: امروزمو برنامه‌ریزی کن').kind).toBe('chat');
  expect(routeAssistantRequest('ایجاد وظیفه: امروزمو برنامه‌ریزی کن').kind).toBe('task-preview');
 });

});
