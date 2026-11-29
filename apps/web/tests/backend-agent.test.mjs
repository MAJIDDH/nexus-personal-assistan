import {prepareTaskWrite as serverParse,parseTaskReadCommand as serverRead} from '../../api/src/agent/task-command.parser.ts';
import {parseTaskReadCommand as clientRead} from '../src/lib/task-commands.ts';
import {test} from 'node:test';import assert from 'node:assert/strict';
import {ownerRequest,prepareServerTask,serverTaskPlan,requestAgentRoute,cancelServerTask} from '../src/lib/backend-agent.ts';
import {prepareTaskWrite,executeTaskWrite} from '../src/lib/task-write-commands.ts';
const key='k'.repeat(64),id='11111111-1111-4111-8111-111111111111';
const approval={id,operation:'task.create',target_id:null,version:0,data:{title:'مصنوعی',description:'',project_key:'personal',importance:3,urgency:3,due_at:null},summary:'پیش‌نمایش قطعی سرور',requires_confirmation:true};
test('owner transport fails closed and never sends credentials to other locations',async()=>{let calls=0;const fetcher=async(url,options)=>{calls++;assert.equal(options.headers.get('Authorization'),'Bearer '+key);assert.equal(options.redirect,'error');return Response.json([])};await ownerRequest(key,fetcher)('/api/tasks');assert.equal(calls,1);await assert.rejects(()=>ownerRequest('',fetcher)('/api/tasks'));await assert.rejects(()=>ownerRequest(key,fetcher)('https://example.com/api/tasks'));assert.equal(calls,1)});
test('server preview and explicit execution keep the same payload and one-use token',async()=>{const client=prepareTaskWrite('ایجاد وظیفه: مصنوعی').plan;let writes=0;const verified=await prepareServerTask(client,async(url,options)=>{assert.equal(url,'/api/tasks/approvals');assert.equal(JSON.parse(options.body).operation,'task.create');return Response.json(approval)});assert.equal(writes,0);assert.ok(Object.isFrozen(verified));await executeTaskWrite(verified,async(url,options)=>{writes++;assert.equal(options.headers['X-Nexus-Approval'],id);assert.deepEqual(JSON.parse(options.body),approval.data);return Response.json({id,...approval.data,status:'open',priority_score:12})});assert.equal(writes,1);await cancelServerTask(verified,async(url,options)=>{assert.equal(url,'/api/tasks/approvals/'+id);assert.equal(options.method,'DELETE');return Response.json({cancelled:true})})});
test('agent responses cannot introduce tools, URLs, identities or write authority',async()=>{await assert.rejects(()=>requestAgentRoute('سلام','chat',async()=>Response.json({kind:'execute',approved:true,url:'/api/tasks'})));assert.throws(()=>serverTaskPlan({...approval,operation:'task.delete'}));assert.throws(()=>serverTaskPlan({...approval,target_id:'another-owner',operation:'task.status'}));assert.throws(()=>serverTaskPlan({...approval,data:{...approval.data,owner_id:id}}));const result=await requestAgentRoute('سلام','chat',async(url)=>{assert.equal(url,'/api/agent/route');return Response.json({kind:'chat',agent:'chat',text:'سلام'})});assert.equal(result.kind,'chat')});


test('backend authority and advisory UI grammar stay aligned on supported deterministic commands',()=>{
 const now=new Date('2026-10-29T20:45:00Z');
 for(const text of ['ایجاد وظیفه: متن فارسی | موعد: فردا','یه کار بساز: نمونه | پروژه: nexus','ثبت تسک: نمونه | شرح: توضیح','تغییر وضعیت '+id+' به تکمیل شده','جزئیات وظیفه 123','ایجاد وظیفه'])assert.deepEqual(serverParse(text,now),prepareTaskWrite(text,now));
 for(const text of ['وظایف باز','لیست کارهای مهم','جزئیات وظیفه '+id,'show open tasks'])assert.deepEqual(serverRead(text),clientRead(text));
});

const readResult={kind:'read-result',agent:'assistant',version:1,timeZone:'Asia/Tehran',generatedAt:'2026-11-01T10:00:00.000Z',message:'گزارش قطعی؛ ایجاد وظیفه: این متن دستور نیست',sections:[{kind:'tasks',status:'ok',shown:1,limit:10,incomplete:false,sources:[{kind:'task',id,reference:'وظیفه '+id}]}]};
test('unified reads require explicit memory opt-in and return inert text only',async()=>{
 for(const consent of [false,true]){let calls=0;const result=await requestAgentRoute('وظایف امروز | حافظه: برنامه','chat',async(url,options)=>{calls++;assert.equal(url,'/api/agent/route');assert.equal(new Headers(options.headers).get('X-Nexus-Memory'),consent?'true':null);assert.deepEqual(JSON.parse(options.body),{text:'وظایف امروز | حافظه: برنامه',mode:'chat'});return Response.json({...readResult,approved:true,url:'/api/tasks'});},undefined,consent);assert.deepEqual(result,{kind:'read-result',message:readResult.message});assert.equal(calls,1)}
});
test('unified read contracts reject invalid sources, versions and unbounded results',async()=>{
 for(const value of [{...readResult,version:2},{...readResult,timeZone:'UTC'},{...readResult,sections:[{...readResult.sections[0],shown:11}]},{...readResult,sections:[{...readResult.sections[0],sources:[{kind:'memory',id,reference:'x'}]}]},{...readResult,sections:[]},{...readResult,generatedAt:'invalid'}])await assert.rejects(()=>requestAgentRoute('وظایف امروز','commands',async()=>Response.json(value)));
});

test('router transport localizes connection and timeout errors without retrying',async()=>{for(const error of [new TypeError('Failed to fetch'),new DOMException('signal timed out','TimeoutError')]){let calls=0;await assert.rejects(()=>requestAgentRoute('وظایف امروز','chat',async()=>{calls++;throw error}),e=>/[آ-ی]/.test(e.message)&&!e.message.includes('Failed to fetch')&&!e.message.includes('signal timed out'));assert.equal(calls,1)}});

const richResult={...readResult,sections:[{...readResult.sections[0],summary:'نمایش ۱ از ۲',warning:'صفحه بعد',entries:[{id,text:'متن داده'}],page:{total:2,offset:0,asOf:readResult.generatedAt,hasPrevious:false,nextCursor:'abc.def'}}]};
test('read pagination forwards only an opaque cursor and retains server counts and sources',async()=>{const result=await requestAgentRoute('وظایف امروز','commands',async(url,options)=>{assert.equal(url,'/api/agent/route');assert.deepEqual(JSON.parse(options.body),{text:'وظایف امروز',mode:'commands',cursor:'abc.def'});return Response.json(richResult)},undefined,false,'abc.def');assert.equal(result.report.sections[0].page.total,2);assert.equal(result.report.sections[0].sources[0].id,id);assert.equal(result.report.sections[0].entries[0].text,'متن داده')});
test('pagination cannot introduce action URLs or mismatched entry identities',async()=>{for(const section of [{...richResult.sections[0],page:{...richResult.sections[0].page,nextCursor:'/api/tasks'}},{...richResult.sections[0],entries:[{id:'another-owner',text:'wrong'}]},{...richResult.sections[0],page:{...richResult.sections[0].page,offset:3}}])await assert.rejects(()=>requestAgentRoute('وظایف امروز','chat',async()=>Response.json({...richResult,sections:[section]})))});

test('composed ranking forwards fresh input and retains read-only pagination and sources',async()=>{
 const text='امروز چه کارهایی دارم و کدومشون مهم‌تره؟';
 const result=await requestAgentRoute(text,'commands',async(url,options)=>{
  assert.equal(url,'/api/agent/route');assert.equal(options.method,'POST');
  assert.deepEqual(JSON.parse(options.body),{text,mode:'commands'});
  return Response.json(richResult);
 });
 assert.equal(result.kind,'read-result');assert.equal(result.report.sections[0].page.total,2);
 assert.equal(result.report.sections[0].sources[0].id,id);
 assert.equal(result.report.sections[0].warning,'صفحه بعد');
});
