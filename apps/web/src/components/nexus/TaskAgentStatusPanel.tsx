import {useEffect,useMemo,useState} from 'react';
import {ownerRequest} from '@/lib/backend-agent';
import {readTaskAgentStatus,executionMessage,type TaskAgentStatus} from '@/lib/task-agent-status';
import {useMemorySession} from './MemorySession';
export function TaskAgentStatusPanel({onOpenTasks}:{onOpenTasks:()=>void}){
 const session=useMemorySession(),request=useMemo(()=>ownerRequest(session.key),[session.key]);
 const[reload,setReload]=useState(0),[result,setResult]=useState<{owner:string;data:TaskAgentStatus|null;error:string;loading:boolean}|null>(null);
 useEffect(()=>{const owner=session.key,controller=new AbortController();if(!owner)return;setResult({owner,data:null,error:'',loading:true});readTaskAgentStatus(request,controller.signal).then(data=>{if(!controller.signal.aborted)setResult({owner,data,error:'',loading:false})}).catch(()=>{if(!controller.signal.aborted)setResult({owner,data:null,error:'وضعیت واقعی اجرا دریافت نشد؛ هیچ موفقیتی تأیید نشده است.',loading:false})});return()=>controller.abort()},[session.key,request,reload]);
 const current=result?.owner===session.key?result:null;
 return <section className="agent-capability" aria-label="وضعیت عامل وظایف"><h3>عامل وظایف · اجرای امن سروری</h3><p>خواندن با هویت کاربر؛ نوشتن فقط با تأیید صریح. عامل‌های تخصصی هفت‌گانه مستقل از این ابزار باقی می‌مانند.</p><div role="status" aria-live="polite">{!session.key?'برای مشاهدهٔ وضعیت واقعی، ورود محلی لازم است.':current?.loading||!current?'در حال دریافت وضعیت از سرور…':current.error||executionMessage(current.data!.latest)}</div>{current?.data?.latest&&<p>آخرین درخواست تأیید: <code>{current.data.latest.operation}</code> · <time dateTime={current.data.latest.at}>{new Date(current.data.latest.at).toLocaleString('fa-IR',{timeZone:'Asia/Tehran'})}</time></p>}<p>این وضعیت، آخرین تأیید وظایف در همهٔ مسیرهای موجود است؛ اجرای در حال انجام یا وضعیت فعلی خود وظیفه را نشان نمی‌دهد. پس از قطع ارتباط، پیش از تکرار عملیات وضعیت و audit را بررسی کنید.</p><button type="button" disabled={!session.key||!!current?.loading} onClick={()=>setReload(n=>n+1)}>تازه‌سازی وضعیت عامل</button><button type="button" onClick={onOpenTasks}>باز کردن وظایف و تأیید عملیات</button></section>;
}
