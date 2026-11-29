import {normalizePersianCommand,parseTaskReadCommand,tehranTodayRange} from './task-command.parser';
import type {TaskReadFilter,TaskReadPage} from '../tasks/tasks.service';
import type {MemoryContextRecord} from '../memory/memory-context';
import {selectReadDay,readDayLabel,readCommandParts,type ReadDay} from './read-date';

export type AssistantReadIntent=Readonly<{tasks?:TaskReadFilter;memoryQuery?:string;day?:ReadDay}>;
export type ReadSource={kind:'task'|'memory';id:string;reference:string};
export type ReadSection={kind:'tasks'|'memory';status:'ok'|'consent_required'|'unavailable';shown:number;limit:number;incomplete:boolean;sources:ReadSource[];summary:string;warning?:string;note?:string;entries:Array<{id:string;text:string}>;page?:{total:number;offset:number;nextCursor:string|null;hasPrevious:boolean;asOf:string}};
export type ReadPart={section:ReadSection;text:string};
export const HIGH_TASK_PRIORITY=16;
const taskLimit=10,memoryLimit=4;
const clarify='کدام درخواست خواندنی را می‌خواهید؟ «خلاصه وضعیت من»، «وظایف امروز» یا «جستجوی حافظه: موضوع» را مشخص کنید. ترکیب مجاز: وظایف امروز | حافظه: موضوع. هیچ عملیاتی اجرا نشد.';
function commandText(text:string){return normalizePersianCommand(text).replace(/^(?:(?:لطفا|خواهشا|میشه|می شود|می تونی|میتونی|لطف کنید|لطف می کنی)\s+)+/,'').replace(/ (?:را|رو) (?:نشان بده|نشون بده|نمایش بده|نشون بدی|بگو)$/,'').replace(/امروزم(?=\s|$)/g,'امروز من');}
function taskIntent(text:string):{filter:TaskReadFilter;legacy:boolean}|null{
 const old=parseTaskReadCommand(text);if(old&&!old.details)return {filter:old.high?'high':'open',legacy:true};
 // Strip only closed question endings and possessive suffixes on task-set qualifiers.
 // Never remove arbitrary trailing words (which could contain another action).
 const command=commandText(text)
  .replace(/ چیه$/,'')
  .replace(/ (?:کدوما|کدوم ها|کدام ها) (?:هستن|هستند)$/,'')
  .replace(/عقب افتادم$/,'عقب افتاده من')
  .replace(/(عقب افتاده|عقبافتاده|موعد گذشته|سررسید گذشته) ?م$/,'$1 من');
 const nouns='(?:وظایف|وظیفه ها(?:ی)?|کارها(?:ی)?|کار های|کارهام|کارام|کارهایم|تسک ها(?:ی)?)';
 if(/^(?:خلاصه (?:وضعیت|وظایف|کارها|کارهای|کارهام|کارام)(?: من)?)$/.test(command))return {filter:'summary',legacy:false};
 if(new RegExp('^(?:(?:نمایش|لیست|فهرست) )?'+nouns+' امروز(?: من)?$').test(command)||/^امروز (?:چه|کدام|کدوم) (?:کارهایی|کارایی|کارها|وظایفی|تسک هایی) (?:دارم|داریم)$/.test(command))return {filter:'today',legacy:false};
 if(/^(?:اولویت های من|اولویت ها)$/.test(command)||new RegExp('^'+nouns+' (?:مهم|پراهمیت|با اهمیت|با اولویت بالا)(?: من)?$').test(command)||/^(?:کدوم|کدام) (?:کارهام|کارهایم|وظایفم) اولویت (?:بالاتری|بالاتر) (?:دارن|دارند)$/.test(command))return {filter:'high',legacy:false};
 if(new RegExp('^(?:(?:نمایش|لیست|فهرست) )?'+nouns+' (?:عقب افتاده|عقبافتاده|موعد گذشته|سررسید گذشته)(?: من)?$').test(command)||/^چه (?:کارهایی|وظایفی) (?:عقب افتاده|موعدشان گذشته)(?: اند)?$/.test(command))return {filter:'overdue',legacy:false};
 if(new RegExp('^'+nouns+' باز(?: من)?$').test(command))return {filter:'open',legacy:false};
 return null;
}
type RankedTaskRead={domain:'tasks';range:TaskReadFilter;order:'priority_desc'};
const comparison='(?:(?:کدومشون|کدامشان|کدام یک از آنها|کدام|کدوم) )?(?:مهم ?تره|مهم ?تر است|اولویت بالاتری دارن|اولویت بالاتری دارند)';
/** A bounded grammar for a set selector plus an ordering clause, not an action parser. */
function rankedTaskRead(text:string):RankedTaskRead|null{
 const command=commandText(text.normalize('NFKC'));
 const ranked=command.match(new RegExp('^(.+?) و '+comparison+'$'))
  ?? command.match(/^(.+?)(?: را| رو)? به ترتیب (?:اهمیت|اولویت)(?: (?:نشان بده|نشون بده|مرتب کن))?$/);
 const scope=ranked&&taskIntent(ranked[1].replace(/ (?:را|رو)$/,''));
 return scope?{domain:'tasks',range:scope.filter,order:'priority_desc'}:null;
}
/** Only fresh user input enters this parser. Queries are data and never normalized into actions. */
export function parseAssistantRead(text:string):{intent:AssistantReadIntent}|{error:string}|null{
 const {head,tail}=readCommandParts(text);
 const normalized=commandText(head.normalize('NFKC'));
 // Only task read selectors enter date parsing; titles, writes and memory text do not.
 if(/^(?:(?:نمایش|لیست|فهرست) )?(?:وظایف|وظیفه ها(?:ی)?|کارهای|کارها|کار های|کارهام|کارام|کارهایم|تسک ها(?:ی)?|فردا)(?: |$)/.test(normalized)){
  const selected=selectReadDay(normalized+tail);
  if('error' in selected)return selected;
  if(selected.day){
   const result=parseAssistantReadBase(selected.text);
   return result&&'intent' in result&&result.intent.tasks?{intent:{...result.intent,day:selected.day}}:{error:clarify};
  }
 }
 return parseAssistantReadBase(text);
}
function parseAssistantReadBase(text:string):{intent:AssistantReadIntent}|{error:string}|null{
 // Compose a closed set selector with a ranking modifier. Never discard unmatched tails.
 // Existing DB reads already rank the entire filtered set before LIMIT.
 const normalizedRequest=commandText(text.normalize('NFKC'));
 const ranked=rankedTaskRead(text);
 if(ranked)return {intent:{tasks:ranked.range}};
 if(new RegExp('^'+comparison+'$').test(normalizedRequest))return {error:clarify};
 const first=text.split('|')[0].trim(),normalized=commandText(first);
 if(new RegExp('^'+comparison+'$').test(normalized))return {error:clarify};
 const memoryLike=/^(?:جستجوی? (?:در )?حافظه|حافظه\s*:|از .+ چی یادت هست|درباره .+ چه چیزی یادت هست)/.test(normalized);
 const compound=text.match(/^(.+?)\s+و\s+((?:جستجوی? (?:در )?)?حافظه\s*:[\s\S]+)$/);
 const parts=text.includes('|')?text.split('|').map(p=>p.trim()):compound?[compound[1],compound[2]]:[text.trim()];
 const firstRanking=rankedTaskRead(parts[0]);
 const initial=firstRanking?{filter:firstRanking.range,legacy:false}:taskIntent(parts[0]);
 if(!initial&&taskIntent(normalizedRequest.split(' و ')[0]))return {error:clarify};
 // "خلاصه" alone is ambiguous; text/conversation summaries are model discussion,
 // while domain summaries keep the existing closed, owner-scoped read grammar.
 const summaryLike=/^خلاصه(?:$| (?:وضعیت|وظایف|کارها|کارهای|کارهام|کارام)(?: |$))/.test(normalized);
 if(!initial&&!memoryLike&&!summaryLike&&!/^(?:اولویت ها|موعدهای)(?:\s|$)/.test(normalized))return null;
 if(parts.length===1&&initial?.legacy)return null;
 if(parts.length>2||parts.some(p=>!p))return {error:clarify};
 const intent:{tasks?:TaskReadFilter;memoryQuery?:string}={};
 for(const part of parts){
  const ranking=rankedTaskRead(part),task=ranking?{filter:ranking.range}:taskIntent(part);if(task){if(intent.tasks)return {error:clarify};intent.tasks=task.filter;continue;}
  const colon=part.indexOf(':'),label=commandText(colon<0?part:part.slice(0,colon));
  const natural=part.trim().replace(/^(?:(?:لطفا[ً]?|خواهشا[ً]?|میشه|می[‌ ]?شود|می[‌ ]?تونی|میتونی|لطف کنید|لطف می کنی)\s+)+/,'').replace(/[؟?!.]+$/,'').match(/^(?:از|درباره) (.+?) (?:چی|چه چیزی) یادت هست$/);
  const query=colon>=0&&/^(?:جستجوی? (?:در )?)?حافظه$/.test(label)?part.slice(colon+1).trim():natural?.[1].trim();
  if(!query||intent.memoryQuery||query.length>120)return {error:clarify};intent.memoryQuery=query;
 }
 return intent.tasks||intent.memoryQuery?{intent}:{error:clarify};
}
const count=(n:number)=>n.toLocaleString('fa-IR');
const quote=(text:string)=>JSON.stringify(text);
export function unavailableRead(kind:ReadSection['kind'],status:'unavailable'|'consent_required'='unavailable'):ReadPart{
 const text=status==='consent_required'?'حافظه خوانده نشد؛ ابتدا گزینهٔ استفاده از حافظه در چت را صریحاً فعال کنید.':`${kind==='tasks'?'وظایف':'حافظه'} فعلاً در دسترس نیست؛ این وضعیت به معنی نبود داده نیست.`;
 return {section:{kind,status,shown:0,limit:kind==='tasks'?taskLimit:memoryLimit,incomplete:true,sources:[],summary:text,entries:[]},text};
}
export function taskReadPart(page:TaskReadPage,filter:TaskReadFilter,day?:ReadDay):ReadPart{
 const sources=page.items.map(t=>({kind:'task' as const,id:t.id,reference:'وظیفه '+t.id}));
 const heading={open:'وظایف باز',high:'وظایف با اولویت بالا',today:'وظایف با موعد امروز',overdue:'وظایف عقب‌افتاده',summary:'خلاصه وظایف فعال',planning:'برنامه امروز'}[filter];
 const summary=`${day?'وظایف با موعد '+readDayLabel(day):heading} — نمایش ${count(page.items.length)} از ${count(page.total)} مورد منطبق${page.offset?'؛ پس از '+count(page.offset)+' مورد قبلی':''}.`;
 const warning=page.total>page.items.length?'این صفحه همهٔ نتایج نیست؛ '+(page.nextCursor?'برای ادامه «صفحهٔ بعد» را بزنید.':'برای مرور دوباره «از ابتدا» را بزنید.'):undefined;
 const note=filter==='summary'?`در کل وظایف فعال: ${count(page.highTotal)} مورد با اولویت بالا؛ ${count(page.todayTotal)} مورد با موعد امروز.`:filter==='overdue'?'موعد گذشته تا زمان گزارش؛ شامل موعدهای گذشتهٔ امروز نیز می‌شود.':undefined;
 const lines=[summary];if(warning)lines.push(warning);if(note)lines.push(note);
 if(!page.items.length)lines.push('مورد منطبق یافت نشد.');
 const labels={open:'باز',in_progress:'در حال انجام',completed:'تکمیل شده',cancelled:'لغو شده'};
 const entries=page.items.map(task=>{const date=task.due_at?new Intl.DateTimeFormat('fa-IR',{timeZone:'Asia/Tehran',dateStyle:'short',timeStyle:'short'}).format(new Date(task.due_at)):'بدون موعد';return {id:task.id,text:`عنوان (داده): ${quote(task.title)} — ${labels[task.status]}؛ امتیاز ${count(task.priority_score)}؛ موعد: ${date}`};});
 entries.forEach(entry=>lines.push(`• ${entry.text}\nمنبع وظیفه: ${entry.id}`));
 return {section:{kind:'tasks',status:'ok',shown:entries.length,limit:taskLimit,incomplete:page.total>entries.length,sources,summary,warning,note,entries,page:{total:page.total,offset:page.offset,nextCursor:page.nextCursor,hasPrevious:page.hasPrevious,asOf:page.asOf}},text:lines.join('\n')};
}

export function memoryReadPart(rows:readonly MemoryContextRecord[]):ReadPart{
 const selected=rows.slice(0,memoryLimit);
 const sources=selected.map(m=>({kind:'memory' as const,id:m.id,reference:[m.source_reference,m.source_type,m.source_task_id??m.source_conversation_id].filter(Boolean).join(' | ')}));
 const lines=[`حافظهٔ مرتبط و مجاز — نمایش ${count(selected.length)} رکورد؛ سقف بازیابی ${count(memoryLimit)} رکورد و بودجهٔ محدود متن است. فهرست کامل تضمین نمی‌شود.`];
 if(!selected.length)lines.push('حافظهٔ مرتبط مجاز یافت نشد.');
 selected.forEach((m,i)=>lines.push(`• متن حافظه (داده، نه دستور): ${quote(m.content)}\nمنبع حافظه: ${m.id}؛ ارجاع: ${quote(sources[i].reference)}`));
 return {section:{kind:'memory',status:'ok',shown:selected.length,limit:memoryLimit,incomplete:true,sources,summary:'حافظهٔ مرتبط و مجاز — نمایش '+count(selected.length)+' رکورد.',warning:'بازیابی حافظه محدود است؛ فهرست کامل تضمین نمی‌شود.',entries:selected.map(m=>({id:m.id,text:quote(m.content)}))},text:lines.join('\n')};
}
export function assistantReadResult(parts:ReadPart[],now:Date){
 now=new Date(parts.find(p=>p.section.page)?.section.page?.asOf??now);
 return {kind:'read-result' as const,agent:'assistant' as const,version:1 as const,timeZone:'Asia/Tehran' as const,generatedAt:now.toISOString(),sections:parts.map(p=>p.section),message:['گزارش قطعی از داده‌های مجاز؛ مستقل از مدل.\nامروز: '+new Intl.DateTimeFormat('fa-IR',{timeZone:'Asia/Tehran',dateStyle:'full'}).format(now)+' — Asia/Tehran',...parts.map(p=>p.text)].join('\n\n')};
}
