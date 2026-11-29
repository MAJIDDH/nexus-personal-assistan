import type {TaskRecord} from '../tasks/tasks.service';
import {normalizePersianCommand} from './task-command.parser';
import type {ReadPart} from './assistant-read';
import {selectReadDay,readDayLabel,type ReadDay} from './read-date';
export const DAILY_POLICY_VERSION='daily-v1';
export type DailyIntent={preferredProject?:string;memoryQuery?:string;day?:ReadDay};
/** Closed grammar: only a fresh explicit user selection can influence preference. */
export function parseDailyPlan(text:string):{intent:DailyIntent}|{error:string}|null{
 const original=text.split('|').map(p=>p.trim()),head=normalizePersianCommand(original[0].normalize('NFKC')).replace(/^(?:(?:لطفا|خواهشا|میشه|می تونی|میتونی|لطف کنید) )+/,'').replace(/^برام /,'');
 if(!/^(?:برنامه|برای|واسه|یه برنامه|یک برنامه|امروز(?:مو|م)?|فردا(?:مو|م)?)(?: |$)/.test(head))return null;
 if(/^(?:برای|واسه) /.test(head)&&!head.includes('برنامه'))return null;
 if(/^(?:امروز|فردا)/.test(head)&&!head.includes('برنامه')&&!/(?:چیکار|چه کار|چی کار) کنم$/.test(head))return null;
 const selected=selectReadDay(head);if('error' in selected)return selected;
 const parts=[selected.text,...original.slice(1)],command=parts[0];
 const exact=[
  /^برنامه (?:روزانه )?امروز(?: من|مو|م)?(?: (?:(?:را|رو) )?(?:بده|بگو|نشان بده|نشون بده|نشون بدی|بچین)| چیه)?$/,
  /^(?:برای|واسه) امروز(?:م)? (?:یه |یک )?برنامه (?:بده|بریز|بریزیم|بچین)$/,
  /^(?:یه |یک )?برنامه (?:برای|واسه) امروز(?:م)? (?:بده|بریز|بچین)$/,
  /^امروز(?:مو|م| من(?: را| رو)?)? برنامه ریزی کن$/,
  /^برای برنامه ریزی امروز کمکم کن$/,
  /^امروز (?:چیکار|چه کار|چی کار) کنم$/,
 ].some(pattern=>pattern.test(command));
 if(!exact)return selected.day||/^(?:برنامه (?:امروز|روزانه|بریز|بچین)|امروز(?:مو|م)? .*برنامه|(?:برای|واسه) (?:امروز|فردا|پس فردا).*برنامه|(?:یه|یک) برنامه (?:برای|واسه)|برای برنامه ریزی)/.test(command)?{error:'کدام روز و کدام درخواست را می‌خواهید؟ «برنامه امروز»، «برنامه فردا» یا «برنامه ۱۴۰۵/۰۹/۰۱» را مشخص کنید؛ برنامه ساعتی یا تغییر وظیفه انجام نمی‌شود.'}:null;
 const intent:DailyIntent=selected.day?{day:selected.day}:{};
 for(const part of parts.slice(1)){
  const colon=part.indexOf(':'),label=normalizePersianCommand(part.slice(0,colon).normalize('NFKC')).replace(/أ/g,'ا'),value=colon<0?'':part.slice(colon+1).trim();
  const project=/^ترجیح تایید ?شده پروژه$/.test(label)&&value.match(/^(personal|nexus|golddyousefi|bache-mahal)$/);
  if(project&&!intent.preferredProject)intent.preferredProject=project[1];
  else if(label==='حافظه'&&/^.{1,120}$/.test(value)&&!intent.memoryQuery)intent.memoryQuery=value;
  else return {error:'ترجیح مبهم است. فقط «ترجیح تأییدشده پروژه: nexus» یا «حافظه: موضوع» مجاز است؛ هیچ تغییری انجام نشد.'};
 }
 return {intent};
}
export function rankDailyTasks(rows:readonly TaskRecord[],range:{start:number;end:number},preferredProject?:string):TaskRecord[]{
 const due=(t:TaskRecord)=>t.due_at?+new Date(t.due_at):Infinity;
 const critical=(t:TaskRecord)=>due(t)<range.end?1:0;
 return [...rows].sort((a,b)=>critical(b)-critical(a)||b.priority_score-a.priority_score||Number(b.project_key===preferredProject)-Number(a.project_key===preferredProject)||(due(a)-due(b)||0)||a.id.localeCompare(b.id,'en'));
}
export function dailyPlanPart(data:{items:TaskRecord[];total:number;complete:boolean},now:Date,range:{start:number;end:number},intent:DailyIntent):ReadPart{
 const ranked=rankDailyTasks(data.items,range,intent.preferredProject),selected=ranked.slice(0,10),n=(v:number)=>v.toLocaleString('fa-IR');
 const summary=`برنامه پیشنهادی ${intent.day?readDayLabel(intent.day):'امروز'} — کل نامزدها: ${n(data.total)}؛ بررسی‌شده: ${n(data.items.length)}؛ پیشنهادی: ${n(selected.length)}؛ کنارگذاشته از نمایش: ${n(data.items.length-selected.length)}؛ بررسی‌نشده: ${n(Math.max(0,data.total-data.items.length))}.`;
 const warning=!data.complete?'نتیجه ناقص است؛ سقف بررسی رسیده یا داده‌ها در دسترس نیستند. رتبه‌بندی کل تضمین نمی‌شود.':ranked.length>10?'فقط ۱۰ پیشنهاد نخست نمایش داده شده‌اند؛ سایر نامزدهای بررسی‌شده حذف نشده‌اند و خارج از نمایش‌اند.':undefined;
 const note=`${DAILY_POLICY_VERSION}؛ ترتیب: موعد بحرانی، امتیاز، ترجیح تأییدشده، موعد و شناسه. ${intent.preferredProject?'ترجیح همین درخواست: '+intent.preferredProject:'ترجیح تأییدشده‌ای اعمال نشده است'}. فقط پیشنهاد خواندنی؛ نه برنامهٔ ساعتی.${intent.day?' فقط وظایف فعال با موعد روز انتخاب‌شده؛ کارهای عقب‌افتادهٔ روزهای دیگر و بی‌موعد اضافه نشده‌اند. امتیاز بر اساس زمان دریافت گزارش است.':''}`;
 const entries=selected.map(t=>{const due=t.due_at?+new Date(t.due_at):Infinity;const reason=intent.day?'موعد '+readDayLabel(intent.day):due<+now?'موعد گذشته':due<range.end?'موعد امروز':'اولویت بالا';const date=Number.isFinite(due)?new Intl.DateTimeFormat('fa-IR',{timeZone:'Asia/Tehran',dateStyle:'short',timeStyle:'short'}).format(new Date(due)):'بدون موعد';return {id:t.id,text:`${JSON.stringify(t.title)} — دلیل: ${reason}؛ امتیاز ${n(t.priority_score)}${t.project_key===intent.preferredProject?'؛ ترجیح پروژهٔ تأییدشده':''}؛ موعد: ${date}`};});
 const sources=selected.map(t=>({kind:'task' as const,id:t.id,reference:'وظیفه '+t.id}));
 return {section:{kind:'tasks',status:'ok',shown:entries.length,limit:10,incomplete:!data.complete||ranked.length>10,sources,summary,warning,note,entries},text:[summary,warning,note,...entries.map(e=>'• '+e.text+'\nمنبع وظیفه: '+e.id)].filter(Boolean).join('\n')};
}
