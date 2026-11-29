import {useEffect,useRef,useState} from 'react';
import {cancelMemoryWrite,confirmMemoryWrite,memoryRequest,prepareMemoryWrite,type MemoryOperation,type MemoryPlan} from '@/lib/memory';
import type {ChatMessage} from '@/lib/chat';
import {useMemorySession} from './MemorySession';

type Row={expired?:boolean;id:string;version:number;content?:string;category?:string;sensitivity:string;source_type?:string;source_reference?:string;source_conversation_id?:string|null;source_task_id?:string|null;subject_key?:string|null;status?:string;supersedes_id?:string|null;long_term?:boolean;expires_at?:string;sensitive_consent_at?:string|null;title?:string;messages?:ChatMessage[]};
const categories:Record<string,string>={preference:'ترجیحات',fact:'واقعیت تأییدشده',project:'پروژه',business:'کسب‌وکار',decision:'تصمیم',summary:'خلاصهٔ گفتگو'};
const field='mt-1 w-full rounded-lg border border-border bg-background p-2 text-sm';
const button='min-h-11 rounded-lg border border-primary/40 px-3 py-2 text-xs disabled:opacity-40';
const empty={content:'',category:'preference',sensitivity:'sensitive',sensitive_consent:false,source_type:'manual',source_reference:'یادداشت مصنوعی کاربر',source_conversation_id:'',source_task_id:'',retention_days:7,long_term:false,status:'draft',subject_key:'',supersedes_id:'',supersedes_version:0};
const validity:Record<string,string>={draft:'پیش‌نویس؛ خارج از بازیابی چت',confirmed:'تأییدشده توسط کاربر',disputed:'نیازمند بررسی؛ خارج از بازیابی چت',superseded:'جایگزین‌شده؛ خارج از بازیابی چت'};
function rows(value:unknown):Row[]{if(!Array.isArray(value)||value.some(row=>!row||typeof row.id!=='string'||!Number.isInteger(row.version)))throw new Error('فهرست حافظه نامعتبر است.');return value;}
export function MemoryPanel(){
 const session=useMemorySession();
 const[keyInput,setKeyInput]=useState(''),[records,setRecords]=useState<Row[]>([]),[conversations,setConversations]=useState<Row[]>([]);
 const[form,setForm]=useState(empty),[editing,setEditing]=useState<Row|null>(null),[conversationEdit,setConversationEdit]=useState<Row|null>(null);
 const[title,setTitle]=useState('گفتگوی مصنوعی'),[conversationSensitivity,setConversationSensitivity]=useState('sensitive'),[q,setQ]=useState('');
 const[contextRows,setContextRows]=useState<Array<{id:string;content:string;source_reference:string}>>([]);
 const[conversationConsent,setConversationConsent]=useState(false),[conversationLongTerm,setConversationLongTerm]=useState(false),[conversationDays,setConversationDays]=useState(7);
 const[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[preview,setPreview]=useState<MemoryPlan|null>(null);
 const decision=useRef<MemoryPlan|null>(null),pending=useRef<AbortController|null>(null),cancel=useRef<HTMLButtonElement>(null);
 useEffect(()=>{if(preview)cancel.current?.focus()},[preview]);
 useEffect(()=>()=>{pending.current?.abort();pending.current=null},[]);
 const load=async(key:string,signal?:AbortSignal,query=q)=>{const [memory,history]=await Promise.all([memoryRequest(key,'/records?q='+encodeURIComponent(query),{signal}),memoryRequest(key,'/conversations',{signal})]);if(!signal?.aborted){setRecords(rows(memory));setConversations(rows(history));}};
 useEffect(()=>{
  setContextRows([]);setConversationConsent(false);setConversationLongTerm(false);setConversationDays(7);setRecords([]);setConversations([]);setPreview(null);decision.current=null;setMessage('');setEditing(null);setConversationEdit(null);setForm(empty);setTitle('گفتگوی مصنوعی');setQ('');setConversationSensitivity('sensitive');
  if(!session.key)return;
  const controller=new AbortController();pending.current=controller;setBusy(true);
  void load(session.key,controller.signal,'').catch(error=>{if(!controller.signal.aborted)setMessage(error.message)}).finally(()=>{if(!controller.signal.aborted){pending.current=null;setBusy(false)}});
  return()=>{controller.abort();pending.current?.abort();pending.current=null;const cancelled=decision.current;decision.current=null;if(cancelled)void cancelMemoryWrite(session.key,cancelled).catch(()=>{});};
  // A key change discards every prior owner's local view and pending approval.
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[session.key]);
 const stage=async(operation:MemoryOperation,target:string|null,data:Record<string,unknown>)=>{
  if(pending.current||decision.current)return;const controller=new AbortController();pending.current=controller;setBusy(true);setMessage('');
  try{const plan=await prepareMemoryWrite(session.key,operation,target,data,fetch,controller.signal);if(!controller.signal.aborted){decision.current=plan;setPreview(plan)}}catch(error){if(!controller.signal.aborted)setMessage((error as Error).message)}finally{if(!controller.signal.aborted){pending.current=null;setBusy(false)}}
 };
 const cancelPreview=async()=>{
  const plan=decision.current;if(!plan||pending.current)return;decision.current=null;setPreview(null);const controller=new AbortController();pending.current=controller;setBusy(true);setMessage('در حال لغو تأیید در سرور…');
  try{await cancelMemoryWrite(session.key,plan,fetch,controller.signal);if(!controller.signal.aborted)setMessage('لغو در سرور ثبت شد؛ این تأیید دیگر قابل اجرا نیست.');}catch{if(!controller.signal.aborted)setMessage('نمایش بسته شد؛ لغو سرور تأیید نشد. توکن ممکن است تا انقضا معتبر بماند؛ نتیجه را بررسی کنید.');}finally{if(!controller.signal.aborted){pending.current=null;setBusy(false)}}
 };
 const previewContext=async()=>{if(pending.current||!q.trim())return;const controller=new AbortController();pending.current=controller;setBusy(true);setContextRows([]);try{const value=await memoryRequest(session.key,'/context?q='+encodeURIComponent(q),{signal:controller.signal});if(!Array.isArray(value)||value.some(m=>!m||typeof m.id!=='string'||typeof m.content!=='string'||typeof m.source_reference!=='string'))throw Error('پاسخ بازیابی نامعتبر است.');if(!controller.signal.aborted){setContextRows(value);setMessage(value.length?'منابع زیر واجد بازیابی در چت هستند؛ هیچ مدلی فراخوانی و چیزی ذخیره نشد.':'حافظهٔ تأییدشده و غیرحساس مرتبط یافت نشد.');}}catch(e){if(!controller.signal.aborted)setMessage((e as Error).message)}finally{if(!controller.signal.aborted){pending.current=null;setBusy(false)}}};
 const confirm=async()=>{
  const plan=decision.current;if(!plan||pending.current)return;decision.current=null;setPreview(null);const controller=new AbortController();pending.current=controller;setBusy(true);
  try{const result=await confirmMemoryWrite(session.key,plan,fetch,controller.signal);if(controller.signal.aborted)return;
   if(!result||typeof result!=='object'||typeof (result as Row).id!=='string')throw new Error('پاسخ ثبت حافظه نامعتبر است؛ ابتدا فهرست را بررسی کنید.');
   setMessage('عملیات با پاسخ معتبر API انجام شد؛ شناسه: '+(result as Row).id);setEditing(null);setConversationEdit(null);setForm(empty);setConversationConsent(false);setContextRows([]);await load(session.key,controller.signal);
  }catch(error){if(!controller.signal.aborted)setMessage((error as Error).message)}finally{if(!controller.signal.aborted){pending.current=null;setBusy(false)}}
 };
 const readConversation=async(row:Row)=>{if(pending.current||decision.current)return;const controller=new AbortController();pending.current=controller;setBusy(true);
  try{const value=await memoryRequest(session.key,'/conversations/'+row.id,{signal:controller.signal}) as Row;
   if(!Array.isArray(value.messages)||value.messages.some(m=>!['user','assistant'].includes(m.role)||typeof m.content!=='string'))throw new Error('تاریخچه نامعتبر است.');
   if(!controller.signal.aborted){session.restore({id:row.id,messages:value.messages});setMessage('گفتگو در فضای چت بازیابی شد؛ هیچ عملیات یا فرمانی اجرا نمی‌شود.');}
  }catch(error){if(!controller.signal.aborted)setMessage((error as Error).message)}finally{if(!controller.signal.aborted){pending.current=null;setBusy(false)}}
 };
 const formData=()=>({category:form.category,content:form.content,sensitivity:form.sensitivity,sensitive_consent:form.sensitive_consent,source_type:form.source_type,source_reference:form.source_reference,
  ...(form.source_type==='conversation'?{source_conversation_id:form.source_conversation_id}:{}),...(form.source_type==='task'?{source_task_id:form.source_task_id}:{}),
  status:form.status,...(form.subject_key.trim()?{subject_key:form.subject_key}:{}),retention_days:form.retention_days,long_term:form.long_term,
  ...(editing?{version:editing.version}:form.supersedes_id?{supersedes_id:form.supersedes_id,supersedes_version:form.supersedes_version}:{})});
 if(!session.key)return <div dir="rtl" className="space-y-3 text-sm leading-7"><p>حافظهٔ محلی؛ فقط دادهٔ مصنوعی وارد کنید. ذخیره‌سازی همیشه به تأیید صریح نیاز دارد.</p>
  <label className="block">کلید دسترسی محلی<input type="password" autoComplete="off" value={keyInput} onChange={e=>setKeyInput(e.target.value)} className={field}/></label>
  <button type="button" className={button} disabled={busy||keyInput.length<32} onClick={async()=>{if(pending.current)return;const controller=new AbortController();pending.current=controller;setBusy(true);try{await memoryRequest(keyInput,'/records',{signal:controller.signal});if(!controller.signal.aborted){session.unlock(keyInput);setKeyInput('')}}catch(error){if(!controller.signal.aborted)setMessage((error as Error).message)}finally{pending.current=null;setBusy(false)}}}>باز کردن حافظه</button>
  <p role="status">{message}</p><p className="text-xs text-muted-foreground">کلید فقط در حافظهٔ همین صفحه می‌ماند؛ در URL، گفتگو یا localStorage ذخیره نمی‌شود.</p></div>;
 return <div dir="rtl" className="space-y-4 text-sm leading-7">
  <h3>عامل حافظه · ذخیره با نظارت کاربر</h3><p className="text-xs text-warn">فقط دادهٔ مصنوعی. حافظهٔ حساس وارد زمینهٔ خودکار مدل نمی‌شود. انقضا داده را پاک نمی‌کند؛ حذف نیازمند تأیید جداگانه است.</p>
  {preview&&<div role="dialog" aria-label="تأیید ذخیره حافظه" className="glass rounded-xl p-3" onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();void cancelPreview()}}}>
   <p>{preview.summary}</p>{preview.target_id&&<p className="break-words text-xs">رکورد: {preview.target_id} · {(preview.operation.startsWith('memory.')?records:conversations).find(row=>row.id===preview.target_id)?.content??conversations.find(row=>row.id===preview.target_id)?.title}</p>}<p className="text-xs text-primary">{preview.operation.startsWith('memory')?'حافظهٔ ساختاریافته':'تاریخچهٔ گفتگو'} · {preview.data.sensitivity==='sensitive'?'حساس؛ تأیید صریح الزامی':'تأیید این نسخهٔ دقیق الزامی'}</p>
   <pre className="max-h-52 overflow-auto whitespace-pre-wrap break-words text-xs" dir="rtl">{JSON.stringify(preview.data,null,2)}</pre>
   <div className="flex gap-3"><button type="button" className={button} onClick={confirm}>تأیید و اجرا</button><button ref={cancel} type="button" className={button} onClick={()=>{void cancelPreview()}}>انصراف</button></div>
  </div>}
  <p role="status" aria-live="polite">{busy?'در حال ارتباط با حافظه…':message}</p>
  <fieldset disabled={busy||!!preview} className="space-y-4">
   <div className="flex flex-wrap gap-2"><button type="button" className={button} onClick={()=>session.unlock('')}>قفل کردن حافظه</button><button type="button" className={button} onClick={()=>{const c=new AbortController();pending.current=c;setBusy(true);void load(session.key,c.signal).catch(e=>setMessage(e.message)).finally(()=>{pending.current=null;setBusy(false)})}}>تازه‌سازی حافظه</button></div>
   <label className="flex items-start gap-2"><input type="checkbox" checked={session.enabled} onChange={e=>session.setEnabled(e.target.checked)}/>استفاده از حافظهٔ غیرحساس در گفتگو</label>
   <form className="space-y-2 rounded-xl border border-border p-3" onSubmit={e=>{e.preventDefault();void stage(editing?'memory.update':'memory.create',editing?.id??null,formData())}}>
    <h3>{editing?'ویرایش حافظه':'حافظهٔ جدید'}</h3>
    <label className="block">دسته<select className={field} value={form.category} onChange={e=>setForm({...form,category:e.target.value,...(e.target.value==='summary'?{source_type:'conversation'}:{})})}>{Object.entries(categories).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
    <label className="block">متن حافظه<textarea required maxLength={2000} rows={3} className={field} value={form.content} onChange={e=>setForm({...form,content:e.target.value})}/></label>
    <label className="block">حساسیت<select className={field} value={form.sensitivity} onChange={e=>setForm({...form,sensitivity:e.target.value,sensitive_consent:false})}><option value="sensitive">حساس؛ خارج از زمینهٔ خودکار مدل</option><option value="standard">غیرحساس؛ مجاز برای بازیابی اختیاری</option></select></label>
    <label className="block">وضعیت اعتبار<select className={field} value={form.status} onChange={e=>setForm({...form,status:e.target.value})}>{['draft','confirmed','disputed'].map(v=><option key={v} value={v}>{validity[v]}</option>)}</select></label>
   <p className="text-xs">«تأییدشده» انتخاب خود شماست و تضمین صحت بیرونی نیست؛ مدل حق انتخاب آن را ندارد.</p>
   <label className="block">موضوع یکتا برای کنترل تعارض (اختیاری)<input maxLength={120} className={field} value={form.subject_key} onChange={e=>setForm({...form,subject_key:e.target.value})}/></label>
   <p className="text-xs">برای یک موضوع مشخص، رکورد فعال دیگری بدون اصلاح یا جایگزینی صریح پذیرفته نمی‌شود؛ تشخیص معنایی خودکار وجود ندارد.</p>
   {form.supersedes_id&&<p className="break-words">جایگزینی صریح: {form.supersedes_id} · نسخه {form.supersedes_version}</p>}
   <label className="block">نوع منبع<select className={field} value={form.source_type} onChange={e=>setForm({...form,source_type:e.target.value})}><option value="manual">یادداشت دستی</option><option value="conversation">گفتگوی ذخیره‌شدهٔ خودم</option><option value="task">ارجاع به وظیفهٔ اصلی خودم</option></select></label>
   {form.source_type==='conversation'&&<label className="block">شناسهٔ کامل گفتگوی منبع<input required className={field} value={form.source_conversation_id} onChange={e=>setForm({...form,source_conversation_id:e.target.value})}/></label>}
   {form.source_type==='task'&&<label className="block">شناسهٔ کامل وظیفهٔ منبع<input required className={field} value={form.source_task_id} onChange={e=>setForm({...form,source_task_id:e.target.value})}/></label>}
   {form.sensitivity==='sensitive'&&<label className="flex items-start gap-2"><input type="checkbox" checked={form.sensitive_consent} onChange={e=>setForm({...form,sensitive_consent:e.target.checked})}/>صریحاً با ذخیرهٔ همین اطلاعات حساس موافقم</label>}
   <label className="flex items-start gap-2"><input type="checkbox" checked={form.long_term} onChange={e=>setForm({...form,long_term:e.target.checked,retention_days:e.target.checked?form.retention_days:Math.min(30,form.retention_days)})}/>نگهداری بلندمدت را صریحاً انتخاب می‌کنم؛ حذف یا تمدید خودکار انجام نمی‌شود</label>
   <label className="block">مرجع منبع<input required maxLength={200} className={field} value={form.source_reference} onChange={e=>setForm({...form,source_reference:e.target.value})}/></label>
    <label className="block">مدت نگهداری حافظه (روز)<input required type="number" min={1} max={form.long_term?3650:30} className={field} value={form.retention_days} onChange={e=>setForm({...form,retention_days:Number(e.target.value)})}/></label>
    <button className={button} disabled={form.sensitivity==='sensitive'&&!form.sensitive_consent} type="submit">پیش‌نمایش حافظه</button>{editing&&<button type="button" className={button} onClick={()=>{setEditing(null);setForm(empty)}}>انصراف از ویرایش</button>}
   </form>
   <label className="block">جستجوی حافظه<input className={field} maxLength={120} value={q} onChange={e=>{setQ(e.target.value);setContextRows([])}}/></label>
   <button type="button" className={button} disabled={!q.trim()} onClick={()=>void previewContext()}>پیش‌نمایش بازیابی در چت</button>{contextRows.map(m=><article key={m.id} className="rounded-xl border border-primary/30 p-3"><p>{m.content}</p><p className="text-xs">منبع: {m.source_reference} · شناسه: {m.id}</p></article>)}
   <p className="text-xs">برای اعمال جستجو «تازه‌سازی حافظه» را بزنید.</p>
   {!records.length&&<p>حافظه‌ای پیدا نشد.</p>}
   {records.map(row=><article key={row.id} className="rounded-xl border border-border p-3"><p className="whitespace-pre-wrap break-words">{row.content}</p>{row.expires_at&&<p className="text-xs">انقضا: {new Date(row.expires_at).toLocaleString('fa-IR',{timeZone:'Asia/Tehran'})}{row.sensitive_consent_at&&' · رضایت صریح حساس ثبت شده است'}</p>}<p className="break-words text-xs">{validity[row.status??'confirmed']} · {row.long_term?'نگهداری بلندمدت با انتخاب کاربر':'نگهداری محدود'}{row.subject_key&&' · موضوع: '+row.subject_key}{row.supersedes_id&&' · جایگزین: '+row.supersedes_id}{row.source_task_id&&' · وظیفهٔ اصلی: '+row.source_task_id}{row.source_conversation_id&&' · گفتگوی منبع: '+row.source_conversation_id}</p><p className="text-xs text-muted-foreground">{row.expired?'منقضی؛ برای استفاده دوباره ویرایش یا حذف کنید · ':''}{categories[row.category??'']} · {row.sensitivity==='sensitive'?'حساس':'غیرحساس'} · منبع: {row.source_reference}</p><div className="flex gap-2"><button type="button" className={button} disabled={row.status==='superseded'} onClick={()=>{setEditing(row);setForm({...empty,source_type:row.source_type??'manual',source_task_id:row.source_task_id??'',source_conversation_id:row.source_conversation_id??'',status:row.status??'confirmed',subject_key:row.subject_key??'',content:row.content??'',category:row.category??'preference',sensitivity:row.sensitivity,source_reference:row.source_reference??'',retention_days:7})}}>ویرایش حافظه</button><button type="button" className={button} onClick={()=>void stage('memory.delete',row.id,{version:row.version})}>حذف حافظه</button><button type="button" className={button} disabled={!row.subject_key||row.status==='superseded'} onClick={()=>{setEditing(null);setForm({...empty,category:row.category??'preference',subject_key:row.subject_key??'',supersedes_id:row.id,supersedes_version:row.version})}}>جایگزینی با بازبینی</button></div></article>)}
   <section className="space-y-2 border-t border-border pt-3"><h3>تاریخچهٔ گفتگو</h3><p className="text-xs">فقط ۶ پیام اخیر، حداکثر ۲۰۰۰ نویسه از هر پیام، با بازبینی شما ذخیره می‌شوند؛ ذخیرهٔ خودکار یا ثبت خروجی fallback انجام نمی‌شود.</p>
    <label className="block">عنوان گفتگو<input className={field} maxLength={120} value={title} onChange={e=>setTitle(e.target.value)}/></label>
    <label className="block">حساسیت گفتگو<select className={field} value={conversationSensitivity} onChange={e=>{setConversationSensitivity(e.target.value);setConversationConsent(false)}}><option value="sensitive">حساس</option><option value="standard">غیرحساس</option></select></label>
    {conversationSensitivity==='sensitive'&&<label className="flex items-start gap-2"><input type="checkbox" checked={conversationConsent} onChange={e=>setConversationConsent(e.target.checked)}/>صریحاً با ذخیرهٔ همین گفتگوی حساس موافقم</label>}
    <label className="flex items-start gap-2"><input type="checkbox" checked={conversationLongTerm} onChange={e=>{setConversationLongTerm(e.target.checked);if(!e.target.checked)setConversationDays(n=>Math.min(30,n))}}/>نگهداری بلندمدت گفتگو با انتخاب من</label><label className="block">مدت نگهداری گفتگو (روز)<input className={field} type="number" min={1} max={conversationLongTerm?3650:30} value={conversationDays} onChange={e=>setConversationDays(Number(e.target.value))}/></label>
    <button type="button" className={button} disabled={(!conversationEdit&&!session.snapshot.length)||(conversationSensitivity==='sensitive'&&!conversationConsent)} onClick={()=>void stage(conversationEdit?'conversation.update':'conversation.create',conversationEdit?.id??null,{title,sensitivity:conversationSensitivity,sensitive_consent:conversationConsent,retention_days:conversationDays,long_term:conversationLongTerm,...(conversationEdit?{version:conversationEdit.version}:{messages:session.snapshot.slice(-6).map(m=>({role:m.role,content:m.content.slice(0,2000)}))})})}>{conversationEdit?'پیش‌نمایش ویرایش گفتگو':'پیش‌نمایش ذخیره گفتگوی اخیر'}</button>
    {conversationEdit&&<button type="button" className={button} onClick={()=>setConversationEdit(null)}>انصراف از ویرایش گفتگو</button>}
    {conversations.map(row=><article key={row.id} className="rounded-xl border border-border p-3"><p>{row.title}{row.expired?' · منقضی؛ ابتدا تمدید کنید':''}</p><div className="flex flex-wrap gap-2"><button type="button" className={button} disabled={row.expired} onClick={()=>void readConversation(row)}>بازیابی گفتگو</button><button type="button" className={button} onClick={()=>{setConversationEdit(row);setTitle(row.title??'');setConversationSensitivity(row.sensitivity);setConversationConsent(false);setConversationLongTerm(false);setConversationDays(7)}}>ویرایش گفتگو</button><button type="button" className={button} onClick={()=>void stage('conversation.delete',row.id,{version:row.version})}>حذف گفتگو</button></div></article>)}
   </section>
  </fieldset>
 </div>;
}
