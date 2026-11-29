import {prepareTaskCreation,prepareTaskStatusChange,type TaskWritePlan} from './task-write-commands.ts';
import {formatTask,isTask,type Task} from './task-commands.ts';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const login='برای ادامه با کلید دسترسی محلی در پنل حافظه وارد شوید؛ هیچ درخواستی اجرا نشد.';
export function ownerRequest(key:string,request:typeof fetch=fetch):typeof fetch{return async(input,options={})=>{
 if(typeof input!=='string'||!/^\/api\/[a-z0-9/?=&%_.-]+$/i.test(input)||input.includes('..'))throw new Error('مسیر درخواست محلی نامعتبر است.');
 const protectedPath=/^\/api\/(?:tasks|audit-events|feedback|chat|agent|memory)(?:[/?]|$)/.test(input);
 if(!protectedPath)return request(input,options);
 if(!/^[A-Za-z0-9_-]{32,128}$/.test(key))throw new Error(login);
 const headers=new Headers(options.headers);headers.set('Authorization','Bearer '+key);return request(input,{...options,headers,redirect:'error'});
};}
async function json(request:typeof fetch,url:string,options:RequestInit){
 const timeout=AbortSignal.timeout(10000);let r:Response;
 try{r=await request(url,{...options,signal:options.signal?AbortSignal.any([options.signal,timeout]):timeout});}
 catch(error){throw new Error(options.signal?.aborted?'درخواست لغو شد؛ نتیجهٔ عملیات تأییدشده را پیش از تلاش دوباره بررسی کنید.':timeout.aborted||(error as Error)?.name==='TimeoutError'?'مهلت ارتباط با سرور تمام شد؛ اتصال را بررسی کنید. درخواست خودکار تکرار نمی‌شود.':'ارتباط با سرور برقرار نشد؛ اتصال محلی را بررسی کنید و دوباره تلاش کنید. هیچ درخواست خودکاری تکرار نمی‌شود.');}
 if(!r.ok)throw new Error(r.status===401||r.status===503?login:r.status===409?'داده‌ها یا تأیید تغییر کرده‌اند؛ گزارش را از ابتدا یا پیش‌نمایش تازه بگیرید.':r.status===404?'رکورد متعلق به این کاربر یافت نشد.':'درخواست یا صفحه نامعتبر است یا سرور پاسخ نداد؛ گزارش را از ابتدا بگیرید. هیچ اجرای تأییدنشده‌ای انجام نمی‌شود.');
 try{return await r.json();}catch{throw new Error('پاسخ سرور خوانا نیست؛ نتیجه را بررسی کنید. درخواست خودکار تکرار نمی‌شود.');}
}
export function serverTaskPlan(value:unknown):TaskWritePlan{
 if(!value||typeof value!=='object')throw new Error('پیش‌نمایش سرور نامعتبر است.');const p=value as Record<string,any>;
 if(!uuid.test(p.id)||p.requires_confirmation!==true||!Number.isInteger(p.version)||p.version<0||typeof p.summary!=='string'||!p.summary.trim()||p.summary.length>12000||!p.data||typeof p.data!=='object'||Array.isArray(p.data))throw new Error('پیش‌نمایش سرور نامعتبر است.');
 let parsed;
 if(p.operation==='task.create'&&p.target_id===null){if(Object.keys(p.data).some(k=>!['title','description','project_key','importance','urgency','due_at'].includes(k)))throw new Error('فیلد پیش‌نمایش نامعتبر است.');parsed=prepareTaskCreation(p.data);}
 else if(p.operation==='task.status'&&uuid.test(p.target_id)&&Object.keys(p.data).length===1)parsed=prepareTaskStatusChange(p.target_id,p.data.status);
 else throw new Error('عملیات پیش‌نمایش پشتیبانی نمی‌شود.');
 if(!parsed.plan)throw new Error('محتوای پیش‌نمایش نامعتبر است.');
 const body=Object.freeze({...p.data});return Object.freeze({url:parsed.plan.url,body,summary:p.summary+'\n'+JSON.stringify(body,null,2),approvalId:p.id});
}
export async function prepareServerTask(plan:TaskWritePlan,request:typeof fetch=fetch,signal?:AbortSignal){
 const status=plan.url.match(/^\/api\/tasks\/([0-9a-f-]{36})\/status$/i);if(plan.url!=='/api/tasks'&&!status)throw new Error('مسیر وظیفه نامعتبر است.');
 const result=await json(request,'/api/tasks/approvals',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({operation:status?'task.status':'task.create',target_id:status?.[1]??null,data:plan.body}),signal});return serverTaskPlan(result);
}
export async function cancelServerTask(plan:TaskWritePlan,request:typeof fetch=fetch){if(plan.approvalId)await json(request,'/api/tasks/approvals/'+plan.approvalId,{method:'DELETE'});}
export type AssistantSection={kind:'tasks'|'memory';status:'ok'|'consent_required'|'unavailable';shown:number;limit:number;incomplete:boolean;sources:Array<{kind:'task'|'memory';id:string;reference:string}>;summary:string;warning?:string;note?:string;entries:Array<{id:string;text:string}>;page?:{total:number;offset:number;nextCursor:string|null;hasPrevious:boolean;asOf:string}};
export type AssistantReport={generatedAt:string;message:string;sections:AssistantSection[]};
export type ServerAgentRoute={kind:'chat';text:string}|{kind:'task-preview';plan:TaskWritePlan}|{kind:'task-result';message:string}|{kind:'read-result';message:string;report?:AssistantReport}|{kind:'unsupported';message:string}|{kind:'memory-panel';message:string};
export async function requestAgentRoute(text:string,mode:'chat'|'commands',request:typeof fetch=fetch,signal?:AbortSignal,includeMemory=false,cursor?:string):Promise<ServerAgentRoute>{
 const raw=await json(request,'/api/agent/route',{method:'POST',headers:{'Content-Type':'application/json',...(includeMemory?{'X-Nexus-Memory':'true'}:{})},body:JSON.stringify({text,mode,...(cursor===undefined?{}:{cursor})}),signal});
 const value=raw?.kind==='task-result'&&raw.report!==undefined?raw.report:raw;
 if(value?.kind==='read-result'&&value.agent==='assistant'&&value.version===1&&value.timeZone==='Asia/Tehran'&&typeof value.generatedAt==='string'&&Number.isFinite(Date.parse(value.generatedAt))&&typeof value.message==='string'&&value.message.trim()&&value.message.length<=16000&&Array.isArray(value.sections)&&value.sections.length>=1&&value.sections.length<=2&&new Set(value.sections.map((s:any)=>s?.kind)).size===value.sections.length&&value.sections.every((s:any)=>{
  const limit=s?.kind==='tasks'?10:s?.kind==='memory'?4:0;
  return limit&&s.limit===limit&&['ok','consent_required','unavailable'].includes(s.status)&&Number.isInteger(s.shown)&&s.shown>=0&&s.shown<=limit&&typeof s.incomplete==='boolean'&&Array.isArray(s.sources)&&s.sources.length===s.shown&&s.sources.every((source:any)=>source?.kind===(s.kind==='tasks'?'task':'memory')&&uuid.test(source.id)&&typeof source.reference==='string'&&source.reference.length<=300);
 })){
  if(value.sections.some((s:any)=>s.entries!==undefined||s.summary!==undefined||s.page!==undefined)){
   const boundedText=(t:unknown,max:number)=>typeof t==='string'&&t.length<=max;
   if(!value.sections.every((s:any)=>boundedText(s.summary,1000)&&(s.warning===undefined||boundedText(s.warning,1000))&&(s.note===undefined||boundedText(s.note,1000))&&Array.isArray(s.entries)&&s.entries.length===s.shown&&s.entries.every((e:any,i:number)=>e?.id===s.sources[i].id&&boundedText(e.text,3200))&&(s.page===undefined||s.kind==='tasks'&&s.status==='ok'&&Number.isSafeInteger(s.page.total)&&s.page.total>=s.shown&&Number.isSafeInteger(s.page.offset)&&s.page.offset>=0&&s.page.offset+s.shown<=s.page.total&&typeof s.page.hasPrevious==='boolean'&&s.page.hasPrevious===(s.page.offset>0)&&s.page.asOf===value.generatedAt&&(s.page.nextCursor===null||typeof s.page.nextCursor==='string'&&s.page.nextCursor.length<=2048&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(s.page.nextCursor)))))throw new Error('جزئیات یا صفحهٔ پاسخ سرور نامعتبر است؛ هیچ عملیاتی اجرا نشد.');
   const sections=value.sections.map((s:AssistantSection)=>({kind:s.kind,status:s.status,shown:s.shown,limit:s.limit,incomplete:s.incomplete,sources:s.sources.map(source=>({kind:source.kind,id:source.id,reference:source.reference})),summary:s.summary,warning:s.warning,note:s.note,entries:s.entries.map(entry=>({id:entry.id,text:entry.text})),...(s.page?{page:{total:s.page.total,offset:s.page.offset,nextCursor:s.page.nextCursor,hasPrevious:s.page.hasPrevious,asOf:s.page.asOf}}:{})}));
   return {kind:'read-result',message:value.message,report:{generatedAt:value.generatedAt,message:value.message,sections}};
  }
  return {kind:'read-result',message:value.message};
 }
 if(value!==raw)throw new Error('گزارش وظایف سرور نامعتبر است؛ هیچ عملیاتی اجرا نشد.');
 if(value?.kind==='task-preview')return {kind:'task-preview',plan:serverTaskPlan(value.approval)};
 if(value?.kind==='task-result'&&Array.isArray(value.data)&&value.data.length<=200&&value.data.every(isTask)&&typeof value.details==='boolean'&&typeof value.high==='boolean'){
  const data=value.data as Task[];return {kind:'task-result',message:value.details?data.map(formatTask).join('\n\n'):(value.high?'وظایف با اولویت بالا':'وظایف باز')+':\n'+(data.length?data.map(t=>`${t.title} — امتیاز: ${t.priority_score}\nشناسه: ${t.id}`).join('\n\n'):'موردی یافت نشد.')+'\nنتایج محدود به ۲۰۰ وظیفه متعلق به همین کاربر است.'};
 }
 if(value?.kind==='chat'&&typeof value.text==='string'&&value.text.trim()&&value.text.length<=12000)return {kind:'chat',text:value.text};
 if(['unsupported','memory-panel'].includes(value?.kind)&&typeof value.message==='string'&&value.message.length<=2000)return {kind:value.kind,message:value.message};
 throw new Error('پاسخ مسیریاب سرور نامعتبر است؛ هیچ عملیاتی اجرا نشد.');
}
