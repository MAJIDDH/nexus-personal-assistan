import type {AssistantReport} from '@/lib/backend-agent';
export function AssistantReadResult({report,busy,onPage}:{report:AssistantReport;busy:boolean;onPage:(cursor?:string)=>void}){
 const page=report.sections.find(section=>section.page)?.page;
 return <div className="assistant-read-report">
  <div className="assistant-report-text whitespace-pre-wrap break-words">{report.message}</div>
  <div className="assistant-report-mobile">
   <header className="assistant-report-summary">
    <p>{new Intl.DateTimeFormat('fa-IR',{timeZone:'Asia/Tehran',dateStyle:'medium'}).format(new Date(report.generatedAt))} · تهران</p>
    {report.sections.map(section=><div key={section.kind}>
     <p>{section.page?`${section.summary.split(' — ')[0]} — ${section.shown.toLocaleString('fa-IR')} از ${section.page.total.toLocaleString('fa-IR')}`:section.summary}</p>
     {section.note&&(section.kind!=='tasks'||section.page)&&<p>{section.note}</p>}
     {section.warning&&<p className="assistant-report-warning">{section.page?(section.page.nextCursor?'نتایج ادامه دارند؛ صفحهٔ بعد را ببینید.':'این صفحه بخشی از نتایج است؛ از ابتدا مرور کنید.'):section.warning}</p>}
    </div>)}
   </header>
   {report.sections.map(section=><section key={section.kind} aria-label={section.kind==='tasks'?'موارد وظایف':'موارد حافظه'}>
    <ul>{section.entries.map(entry=><li key={entry.id}>{entry.text.replace(/^عنوان \(داده\): /,'')}</li>)}</ul>
   </section>)}
   {report.sections.filter(section=>section.kind==='tasks'&&!section.page&&section.note).map(section=><details key={section.kind} className="assistant-report-sources"><summary>سیاست پیشنهادها</summary><p>{section.note}</p></details>)}
   <details className="assistant-report-sources"><summary>منابع و شناسه‌ها</summary>
    <ul>{report.sections.flatMap(section=>section.sources).map(source=><li key={source.kind+source.id}>{source.reference}<br/><bdi dir="ltr">{source.id}</bdi></li>)}</ul>
   </details>
  </div>
  {page&&(page.nextCursor||page.hasPrevious)&&<nav className="assistant-report-pages" aria-label="صفحات گزارش">
   {page.nextCursor&&<button type="button" disabled={busy} onClick={()=>onPage(page.nextCursor!)}>صفحهٔ بعد</button>}
   {page.hasPrevious&&<button type="button" disabled={busy} onClick={()=>onPage()}>از ابتدا</button>}
  </nav>}
 </div>;
}
