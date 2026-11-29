import {AgentWorkspace,CalendarPanel,WorkspaceSettings} from './AgentWorkspace';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type RefObject } from "react";
import { Send, X, Construction, RefreshCw, Grid2X2, ShieldCheck, Mic, SlidersHorizontal, History, ChevronDown, Settings, Search, Bell, Plus, ListChecks, Lightbulb, MessageSquare } from "lucide-react";
import { cn } from "@/lib/utils";
import { MODULES, HOME_MODULE_IDS, getModule, type ModuleId } from "@/lib/modules";
import {ownerRequest,prepareServerTask,cancelServerTask,requestAgentRoute,type AssistantReport} from "@/lib/backend-agent";
import {AssistantReadResult} from './AssistantReadResult';
import { routeAssistantRequest } from "@/lib/agent-orchestrator";
import { confirmTaskWrite, prepareTaskCreation, prepareTaskStatusChange, executeTaskWrite, type TaskWritePlan } from "@/lib/task-write-commands";
import { sendChatMessage, disposeChatSession, type ChatMessage, type ChatResult } from "@/lib/chat";

import type { AssistantState } from "./NeuralField";
import { TaskWriteConfirmation } from "./TaskWriteConfirmation";
import { MemoryPanel } from "./MemoryPanel";
import { useMemorySession } from "./MemorySession";

type Task = { id: string; title: string; description: string; project_key: string; status: "open" | "in_progress" | "completed" | "cancelled"; priority_score: number; due_at: string | null };
type Idea = { id: string; title: string; concept: string; objective: string; status: string };
type ApiState = "checking" | "connected" | "offline";

export function NavRail({ active, onSelect }: { active: ModuleId; onSelect: (id: ModuleId) => void }) {
  const [expanded, setExpanded] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!expanded) return;
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setExpanded(false); };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [expanded]);
  return <div ref={root} className="context-navigation" onKeyDown={event=>{if(event.key==='Escape'){event.stopPropagation();setExpanded(false);root.current?.querySelector('button')?.focus();}}}>
    <button type="button" aria-label="ابزارها" aria-expanded={expanded} aria-controls="all-tools" onClick={()=>setExpanded(value=>!value)}><Grid2X2 size={18}/><span>ابزارها</span></button>
    {expanded && <nav id="all-tools" aria-label="ناوبری اصلی" className="tool-picker">
      {MODULES.filter(module=>HOME_MODULE_IDS.includes(module.id)).map(module=>{const Icon=module.icon;return <button key={module.id} type="button" aria-label={module.label} aria-current={active===module.id?'page':undefined} onClick={()=>{setExpanded(false);root.current?.querySelector('button')?.focus();onSelect(module.id);}}><Icon size={17}/><span>{module.label}</span>{!module.ready && <small>به‌زودی</small>}</button>;})}
    </nav>}
  </div>;
}

export function TopBar({ onSettings, onSearch }: { onSettings: () => void; onSearch: () => void }) {
  const [api, setApi] = useState<ApiState>("checking");
  useEffect(() => {
    let alive = true;
    const check = async () => {
      try {
        const response = await fetch("/api/health/ready");
        if (!response.ok) throw new Error("API unavailable");
        const result = await response.json();
        if (alive) setApi(result.status === "ready" && result.dependencies?.database === "ok" ? "connected" : "offline");
      } catch { if (alive) setApi("offline"); }
    };
    void check();
    const id = window.setInterval(check, 15000);
    return () => { alive = false; window.clearInterval(id); };
  }, []);
  const label = api === "connected" ? "API و پایگاه داده متصل" : api === "checking" ? "در حال بررسی اتصال" : "اتصال برقرار نیست";
  return <header className="top-bar">
    <div className="identity-group"><h1 className="wordmark" dir="ltr"><span className="nexus-emblem">N</span>NEXUS</h1><button type="button" aria-label="تنظیمات نکسوس" onClick={onSettings}><Settings size={19}/></button><button type="button" disabled aria-label="اعلان‌ها؛ هنوز پیاده‌سازی نشده" title="اعلان‌ها هنوز پیاده‌سازی نشده"><Bell size={19}/></button><button type="button" aria-label="رفتن به ورودی گفتگو" onClick={onSearch}><Search size={19}/></button></div>
    <div className="flex items-center gap-3 text-xs text-muted-foreground" dir="rtl">
      <span className={cn("rounded-full border whitespace-nowrap px-2.5 py-0.5", api === "connected" ? "border-primary/40 text-primary" : "border-warn/40 text-warn")}>{label}</span>
    </div>
  </header>;
}

function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return <div className="rounded-lg border border-warn/30 p-3 text-xs leading-6 text-muted-foreground"><p>{message}</p><button onClick={onRetry} className="mt-2 inline-flex items-center gap-1 text-primary"><RefreshCw className="h-3 w-3" /> تلاش دوباره</button></div>;
}

export function ContextPanel({ active, onClose, onOpenMemory, onSelectModule }: { active: ModuleId; onClose: () => void; onOpenMemory?:()=>void; onSelectModule?:(id:ModuleId)=>void }) {
  const session=useMemorySession();
  const ownerFetch=useMemo(()=>ownerRequest(session.key),[session.key]);
  const panelIdentity=useRef(session.key);panelIdentity.current=session.key;
  const m = getModule(active); const Icon = m.icon;
  const panel = useRef<HTMLElement>(null);
  useEffect(() => { panel.current?.focus(); }, [active]);
  const [tasks, setTasks] = useState<Task[]>([]); const [ideas, setIdeas] = useState<Idea[]>([]);
  const [loading, setLoading] = useState(false); const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [ideaTitle, setIdeaTitle] = useState("");
  const [ideaConcept, setIdeaConcept] = useState("");
  const [ideaObjective, setIdeaObjective] = useState("grow_followers");
  const [savingIdea, setSavingIdea] = useState(false);
  const [editingIdeaId, setEditingIdeaId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editConcept, setEditConcept] = useState("");
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDescription, setTaskDescription] = useState("");
  const [taskImportance, setTaskImportance] = useState(3);
  const [taskUrgency, setTaskUrgency] = useState(3);
  const [savingTask, setSavingTask] = useState(false);
  type PanelDecision = { write: TaskWritePlan; kind: 'create' | 'status' };
  const [taskPreview, setTaskPreview] = useState<PanelDecision | null>(null);
  const [taskWriteMessage, setTaskWriteMessage] = useState('');
  const taskDecision = useRef<PanelDecision | null>(null);
  const taskRequest = useRef<AbortController | null>(null);
  const taskOrigin = useRef<HTMLElement | null>(null);
  const taskGeneration=useRef(0);
  const restoreTaskFocus = () => requestAnimationFrame(() => {
    if (taskOrigin.current?.isConnected) taskOrigin.current.focus();
    else panel.current?.focus();
  });
  useLayoutEffect(() => {
    taskGeneration.current++;setTasks([]);setIdeas([]);setIdeaTitle('');setIdeaConcept('');setEditingIdeaId(null);setEditTitle('');setEditConcept('');setSavingIdea(false);setTaskTitle('');setTaskDescription('');setTaskImportance(3);setTaskUrgency(3);
    setTaskPreview(null); setTaskWriteMessage(''); setSavingTask(false);
    return () => { taskRequest.current?.abort(); taskRequest.current = null; taskDecision.current = null; };
  }, [active,session.key]);
  const stageTaskWrite = async (write: TaskWritePlan, kind: PanelDecision['kind']) => {
    if (taskDecision.current || taskRequest.current) return;
    taskGeneration.current++;taskOrigin.current=document.activeElement as HTMLElement;
    const controller=new AbortController(),identity=session.key;taskRequest.current=controller;setSavingTask(true);setTaskWriteMessage('در حال اعتبارسنجی پیش‌نمایش در سرور…');
    try { const verified=await prepareServerTask(write,ownerFetch,controller.signal);
      if(controller.signal.aborted||panelIdentity.current!==identity)return;
      const decision={write:verified,kind};taskDecision.current=decision;setTaskPreview(decision);setTaskWriteMessage('');setError('');
    } catch(error){if(!controller.signal.aborted&&panelIdentity.current===identity)setTaskWriteMessage((error as Error).message)}
    finally{if(!controller.signal.aborted&&panelIdentity.current===identity){taskRequest.current=null;setSavingTask(false)}}
  };
  const cancelTaskWrite = () => {
    if (!taskDecision.current || taskRequest.current) return;
    const cancelled=taskDecision.current.write,generation=++taskGeneration.current,identity=session.key;void cancelServerTask(cancelled,ownerFetch).catch(()=>{if(taskGeneration.current===generation&&panelIdentity.current===identity)setTaskWriteMessage('پیش‌نمایش بسته شد؛ تأیید سرور ممکن است تا انقضا فعال بماند. هیچ وظیفه‌ای اجرا نشد.');});
    taskDecision.current = null; setTaskPreview(null);
    setTaskWriteMessage('عملیات لغو شد؛ هیچ درخواست نوشتنی ارسال نشد.'); restoreTaskFocus();
  };
  const confirmPanelTaskWrite = async () => {
    const decision = taskDecision.current;taskGeneration.current++;
    if (!decision || taskRequest.current) return;
    const identity=session.key;const controller = new AbortController();
    taskRequest.current = controller; taskDecision.current = null;
    setTaskPreview(null); setSavingTask(true); setTaskWriteMessage('در حال ارسال درخواست تأییدشده به API…');
    if (decision.kind === 'create') {
      setTaskTitle(''); setTaskDescription(''); setTaskImportance(3); setTaskUrgency(3);
    }
    try {
      const result = await executeTaskWrite(decision.write, ownerFetch, controller.signal);
      if (controller.signal.aborted || panelIdentity.current!==identity) return;
      setTaskWriteMessage(result.message);
      if (result.ok) {
        const task = result.task;
        setTasks(previous => decision.kind === 'create' ? [task, ...previous] : previous.map(item => item.id === task.id ? task : item));
      }
    } finally {
      if (!controller.signal.aborted && panelIdentity.current===identity) { taskRequest.current = null; setSavingTask(false); restoreTaskFocus(); }
    }
  };
  useEffect(() => {
    if (active !== "tasks" && active !== "ideas") return;
    if(!session.key){setTasks([]);setLoading(false);setError('برای دسترسی به وظایف، با کلید محلی در پنل حافظه وارد شوید.');return;}
    const identity=session.key;const controller = new AbortController(); setLoading(true); setError("");
    const endpoint = active === "tasks" ? "/api/tasks?project=golddyousefi" : "/api/content-ideas";
    ownerFetch(endpoint, { signal: controller.signal })
      .then(async response => { if (!response.ok) throw new Error("درخواست به API ناموفق بود."); return response.json(); })
      .then((data: Task[] | Idea[]) => { if(controller.signal.aborted||panelIdentity.current!==identity)return;if (active === "tasks") setTasks(data as Task[]); else setIdeas(data as Idea[]); })
      .catch(err => { if (err.name !== "AbortError") setError("دریافت اطلاعات ممکن نشد؛ بررسی کن API نکسوس اجرا باشد."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [active, reload, session.key,ownerFetch]);

  const createTask = (event: FormEvent) => {
    event.preventDefault();
    if (loading || taskDecision.current || taskRequest.current) return;
    const prepared = prepareTaskCreation({ title: taskTitle, description: taskDescription, project_key: 'golddyousefi', importance: taskImportance, urgency: taskUrgency });
    if (prepared.error) { setTaskWriteMessage(prepared.error); return; }
    if (prepared.plan) stageTaskWrite(prepared.plan, 'create');
  };

  const createIdea = async (event: FormEvent) => {
    event.preventDefault();
    if (!ideaTitle.trim() || !ideaConcept.trim()) return;
    const identity=session.key;
    setSavingIdea(true); setError("");
    try {
      const response = await ownerFetch("/api/content-ideas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: ideaTitle.trim(), concept: ideaConcept.trim(), objective: ideaObjective }),
      });
      if (!response.ok) throw new Error("Idea create failed");
      const created: Idea = await response.json();
      if(panelIdentity.current!==identity)return;
      setIdeas(old => [created, ...old]);
      setIdeaTitle(""); setIdeaConcept(""); setIdeaObjective("grow_followers");
    } catch {
      if(panelIdentity.current!==identity)return;
      setError("ذخیرهٔ ایده انجام نشد؛ اتصال API را بررسی کن و دوباره تلاش کن.");
    } finally { if(panelIdentity.current===identity)setSavingIdea(false); }
  };

  const saveIdeaEdit = async (idea: Idea) => {
    const identity=session.key;
    if (!editTitle.trim() || !editConcept.trim()) return;
    setError("");
    try {
      const response = await ownerFetch(`/api/content-ideas/${idea.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: editTitle.trim(), concept: editConcept.trim() }),
      });
      if (!response.ok) throw new Error("Idea update failed");
      const updated: Idea = await response.json();
      if(panelIdentity.current!==identity)return;
      setIdeas(old => old.map(item => item.id === updated.id ? updated : item));
      setEditingIdeaId(null);
    } catch {
      if(panelIdentity.current!==identity)return;
      setError("ویرایش ذخیره نشد؛ فقط پیش‌نویس‌ها قابل ویرایش هستند.");
    }
  };

  const submitIdeaForReview = async (idea: Idea) => {
    const identity=session.key;
    setError("");
    try {
      const response = await ownerFetch(`/api/content-ideas/${idea.id}/submit-for-review`, { method: "POST" });
      if (!response.ok) throw new Error("Idea review submission failed");
      const updated: Idea = await response.json();
      if(panelIdentity.current!==identity)return;
      setIdeas(old => old.map(item => item.id === updated.id ? updated : item));
    } catch {
      if(panelIdentity.current!==identity)return;
      setError("ارسال برای بررسی انجام نشد؛ احتمالاً ایده دیگر در وضعیت پیش‌نویس نیست.");
    }
  };

  const changeTaskStatus = (task: Task, checked: boolean) => {
    if (loading || taskDecision.current || taskRequest.current) return;
    const prepared = prepareTaskStatusChange(task.id, checked ? 'completed' : 'open', task);
    if (prepared.error) { setTaskWriteMessage(prepared.error); return; }
    if (prepared.plan) stageTaskWrite(prepared.plan, 'status');
  };

  return <aside ref={panel} id="context-tool" tabIndex={-1} dir="rtl" aria-label={m.label} className="context-panel" onKeyDown={event=>{if(event.key==='Escape'){event.stopPropagation();if(taskDecision.current)cancelTaskWrite();else if(!taskRequest.current)onClose();}}}>
    <div className="mb-4 flex items-center justify-between"><div className="flex items-center gap-2.5"><span className="grid h-8 w-8 place-items-center rounded-lg bg-accent text-primary"><Icon className="h-4 w-4" /></span><h2 className="text-sm font-semibold">{m.label}</h2></div>
      {active !== "assistant" && <button disabled={savingTask} onClick={onClose} aria-label="بستن" className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"><X className="h-4 w-4" /></button>}
    </div>
    {active === "agents" ? <AgentWorkspace onOpen={id=>onSelectModule?.(id)}/> : active === "calendar" ? <CalendarPanel onLogin={onOpenMemory}/> : active === "settings" ? <WorkspaceSettings onLogin={onOpenMemory}/> : !m.ready ? <div className="rounded-lg border border-dashed border-warn/40 p-4 text-center"><Construction className="mx-auto mb-2 h-5 w-5 text-warn" /><p className="text-sm text-warn">در حال توسعه</p><p className="mt-1 text-xs leading-6 text-muted-foreground">این بخش هنوز ساخته نشده و به هیچ سرویسی متصل نیست.</p></div>
    : active === "tasks" ? <div className="max-h-[70vh] space-y-3 overflow-y-auto pe-1">
      {!session.key&&<p>برای دسترسی به وظایف، ورود محلی لازم است. <button type="button" onClick={onOpenMemory} className="text-primary underline">ورود محلی</button></p>}
      {taskPreview && <TaskWriteConfirmation write={taskPreview.write} onConfirm={confirmPanelTaskWrite} onCancel={cancelTaskWrite}/>}
      <div role="status" aria-label="نتیجه عملیات وظیفه" aria-live="polite" aria-busy={savingTask} className="whitespace-pre-wrap break-words text-xs leading-6">{taskWriteMessage}</div>
      <fieldset disabled={!session.key || loading || savingTask || !!taskPreview} className="space-y-3">
      <form onSubmit={createTask} className="space-y-2 rounded-lg border border-border/70 p-3">
        <p className="text-xs font-medium">وظیفهٔ جدید · گالری طلا یوسفی</p>
        <label className="block text-xs text-muted-foreground">عنوان وظیفه
          <input value={taskTitle} onChange={e => setTaskTitle(e.target.value)} maxLength={200} required placeholder="مثلاً آماده‌کردن سناریوی ریل" className="mt-1 h-9 w-full rounded-md border border-border bg-background px-2 text-sm text-foreground" />
        </label>
        <label className="block text-xs text-muted-foreground">توضیحات (اختیاری)
          <textarea value={taskDescription} onChange={e => setTaskDescription(e.target.value)} maxLength={5000} rows={2} placeholder="جزئیات انجام کار…" className="mt-1 w-full rounded-md border border-border bg-background p-2 text-sm text-foreground" />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="block text-xs text-muted-foreground">اهمیت: {taskImportance}/5
            <input type="range" min={1} max={5} value={taskImportance} onChange={e => setTaskImportance(Number(e.target.value))} className="mt-2 block w-full accent-primary" />
          </label>
          <label className="block text-xs text-muted-foreground">فوریت: {taskUrgency}/5
            <input type="range" min={1} max={5} value={taskUrgency} onChange={e => setTaskUrgency(Number(e.target.value))} className="mt-2 block w-full accent-primary" />
          </label>
        </div>
        <button type="submit" disabled={savingTask || !taskTitle.trim()} className="w-full rounded-md bg-primary px-3 py-2 text-xs font-medium text-primary-foreground disabled:opacity-50">{savingTask ? "در حال ذخیره…" : "ثبت وظیفه"}</button>
      </form>
      <div className="flex items-center justify-between"><p className="text-[11px] text-muted-foreground">وظایف واقعی · گالری طلا یوسفی</p><button onClick={() => setReload(v => v + 1)} aria-label="بارگذاری مجدد" className="text-muted-foreground"><RefreshCw className="h-3 w-3" /></button></div>
      <div className="flex items-center justify-between"><p className="text-[11px] text-muted-foreground">وظایف واقعی · گالری طلا یوسفی</p><button onClick={() => setReload(v => v + 1)} aria-label="بارگذاری مجدد" className="text-muted-foreground"><RefreshCw className="h-3 w-3" /></button></div>
      {loading && <p className="text-xs text-muted-foreground">در حال بارگذاری…</p>}{error && <LoadError message={error} onRetry={() => setReload(v => v + 1)} />}
      {!loading && !error && tasks.length === 0 && <p className="rounded-lg bg-secondary px-3 py-3 text-xs text-muted-foreground">وظیفه‌ای برای این پروژه ثبت نشده است.</p>}
      {tasks.map(task => <label key={task.id} className="flex items-start gap-2 rounded-lg bg-secondary px-3 py-2 text-sm"><input type="checkbox" aria-label={`تغییر وضعیت ${task.title}`} checked={task.status === "completed"} disabled={task.status === "cancelled" || task.status === "completed"} onChange={e => void changeTaskStatus(task, e.target.checked)} className="mt-1 accent-primary" /><span className={cn(task.status === "completed" && "text-muted-foreground line-through")}><span className="block">{task.title}</span><span className="mt-1 block text-[10px] text-muted-foreground">اولویت {task.priority_score} · {task.status === "in_progress" ? "در حال انجام" : task.status === "completed" ? "تکمیل‌شده" : task.status === "cancelled" ? "لغوشده" : "باز"}</span></span></label>)}
      </fieldset>
    </div>
    : active === "ideas" ? <div className="max-h-[70vh] space-y-3 overflow-y-auto pe-1">
      <p className="text-[11px] text-muted-foreground">ایده‌های محتوا · ذخیره‌شده در پایگاه داده</p>
      <form onSubmit={createIdea} className="space-y-2 rounded-lg border border-border/70 p-3">
        <label className="block text-xs text-muted-foreground">عنوان ایده
          <input value={ideaTitle} onChange={e => setIdeaTitle(e.target.value)} maxLength={160} required placeholder="مثلاً معرفی زنجیرهای جدید" className="mt-1 h-9 w-full rounded-md border border-border bg-background px-2 text-sm text-foreground" />
        </label>
        <label className="block text-xs text-muted-foreground">سناریو یا توضیح
          <textarea value={ideaConcept} onChange={e => setIdeaConcept(e.target.value)} maxLength={5000} required rows={3} placeholder="ایدهٔ ویدیو، پیام اصلی و نحوهٔ اجرا…" className="mt-1 w-full rounded-md border border-border bg-background p-2 text-sm text-foreground" />
        </label>
        <label className="block text-xs text-muted-foreground">هدف
          <select value={ideaObjective} onChange={e => setIdeaObjective(e.target.value)} className="mt-1 h-9 w-full rounded-md border border-border bg-background px-2 text-sm text-foreground">
            <option value="grow_followers">رشد دنبال‌کننده</option>
            <option value="increase_sales">افزایش فروش</option>
            <option value="increase_engagement">افزایش تعامل</option>
            <option value="educate">آموزش مخاطب</option>
          </select>
        </label>
        <button type="submit" disabled={savingIdea || !ideaTitle.trim() || !ideaConcept.trim()} className="w-full rounded-md bg-primary px-3 py-2 text-xs font-medium text-primary-foreground disabled:opacity-50">{savingIdea ? "در حال ذخیره…" : "ذخیرهٔ پیش‌نویس"}</button>
      </form>
      {loading && <p className="text-xs text-muted-foreground">در حال بارگذاری…</p>}
      {error && <LoadError message={error} onRetry={() => setReload(v => v + 1)} />}
      {!loading && !error && ideas.length === 0 && <p className="rounded-lg bg-secondary px-3 py-3 text-xs text-muted-foreground">هنوز ایده‌ای ثبت نشده است.</p>}
      {ideas.map(idea => <div key={idea.id} className="space-y-2 rounded-lg bg-secondary px-3 py-3">
        {editingIdeaId === idea.id ? <div className="space-y-2">
          <input value={editTitle} onChange={e => setEditTitle(e.target.value)} maxLength={160} aria-label="عنوان ویرایش‌شده" className="h-9 w-full rounded-md border border-border bg-background px-2 text-sm text-foreground" />
          <textarea value={editConcept} onChange={e => setEditConcept(e.target.value)} maxLength={5000} rows={3} aria-label="توضیح ویرایش‌شده" className="w-full rounded-md border border-border bg-background p-2 text-sm text-foreground" />
          <div className="flex gap-2"><button type="button" onClick={() => void saveIdeaEdit(idea)} className="rounded-md bg-primary px-3 py-1.5 text-xs text-primary-foreground">ذخیره</button><button type="button" onClick={() => setEditingIdeaId(null)} className="rounded-md border border-border px-3 py-1.5 text-xs">انصراف</button></div>
        </div> : <><p className="text-sm font-medium">{idea.title}</p><p className="whitespace-pre-wrap text-xs leading-5 text-muted-foreground">{idea.concept}</p><p className="text-[10px] text-muted-foreground">{idea.status === "draft" ? "پیش‌نویس" : idea.status === "in_review" ? "در انتظار بررسی" : idea.status === "approved" ? "تأییدشده" : "بایگانی‌شده"}</p>
          {idea.status === "draft" && <div className="flex flex-wrap gap-2"><button type="button" onClick={() => { setEditingIdeaId(idea.id); setEditTitle(idea.title); setEditConcept(idea.concept); }} className="rounded-md border border-border px-2 py-1 text-[11px]">ویرایش</button><button type="button" onClick={() => void submitIdeaForReview(idea)} className="rounded-md border border-primary/40 px-2 py-1 text-[11px] text-primary">ارسال برای بررسی</button></div>}
        </>}
      </div>)}
    </div>
    : active === "memory" ? <MemoryPanel/>
    : <div className="space-y-3 text-sm leading-7 text-muted-foreground"><p>سلام! من نکسوس هستم. یک گره را روی شبکه انتخاب کنید یا در کادر پایین بنویسید.</p><p className="text-xs">برای گفتگو با مدل، حالت «گفتگوی فارسی» را در نوار پایین انتخاب کنید؛ وضعیت پاسخ مدل همان‌جا نمایش داده می‌شود.</p></div>}
  </aside>;
}

export function CommandBar({ onStateChange, inputRef, onOpenMemory, chatRequest=0 }: { chatRequest?:number; onStateChange?: (state: AssistantState) => void; inputRef?: RefObject<HTMLInputElement | null>; onOpenMemory?: () => void }) {
  const memorySession = useMemorySession();
  const ownerFetch=useMemo(()=>ownerRequest(memorySession.key),[memorySession.key]);
  const commandGeneration=useRef(0);
  const priorMemoryKey = useRef(memorySession.key);
  const currentMemoryKey = useRef(memorySession.key);
  currentMemoryKey.current = memorySession.key;
  const handledRestore = useRef<typeof memorySession.restored>(null);
  const [mode, setMode] = useState<'commands' | 'chat'>('chat');
  const [chatHistory, setChatHistory] = useState<Array<ChatMessage & { provider?: 'local' | 'remote' }>>([]);
  const [chatStatus, setChatStatus] = useState<ChatResult | null>(null);
  const chatSession=useRef(crypto.randomUUID());
  const chatSeed=useRef<ChatMessage[]|undefined>(undefined);
  const priorOptIn=useRef(memorySession.enabled);
  const [contextNotice,setContextNotice]=useState('گفتگو موقت است؛ با بستن نشست یا راه‌اندازی مجدد سرور از بین می‌رود. ذخیرهٔ حافظه فقط با انتخاب شماست.');
  const disposal=useRef({id:chatSession.current,request:ownerFetch});disposal.current={id:chatSession.current,request:ownerFetch};
  const resetConversation=()=>{
    const old=chatSession.current;chatSession.current=crypto.randomUUID();chatSeed.current=undefined;
    // Consent/context changes must never cancel or alter an already confirmed task write.
    setChatHistory([]);setChatStatus(null);
    if(!writing){pending.current?.abort();pending.current=null;setLoading(false);setText('');setMode('chat');setResult('');setReadReport(null);setHistoryOpen(true);}
    setContextNotice('موضوع تازه؛ زمینهٔ گفتگوی قبلی برای پاسخ بعدی استفاده نمی‌شود.');
    if(memorySession.key)void disposeChatSession(old,ownerFetch).catch(error=>setContextNotice(error.message));
  };
  const [text, setText] = useState("");
  const [result, setResult] = useState("");
  const [readReport,setReadReport]=useState<AssistantReport|null>(null);
  const lastRead=useRef('');
  const [loading, setLoading] = useState(false);
  const [writePlan, setWritePlan] = useState<TaskWritePlan | null>(null);
  const [writing, setWriting] = useState(false);
  const [focused, setFocused] = useState(false);
  const [presenting, setPresenting] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(true);
  const [controlsOpen, setControlsOpen] = useState(false);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const localInput = useRef<HTMLInputElement>(null);
  const composerInput = inputRef ?? localInput;
  const help = useRef<HTMLDetailsElement>(null);
  const controlButton = useRef<HTMLButtonElement>(null);
  const restoringConfirmation = useRef(false);
  const pending = useRef<AbortController | null>(null);
  const handledChatRequest=useRef(0);
  useEffect(()=>{if(!chatRequest||handledChatRequest.current===chatRequest||loading||writing||writePlan)return;handledChatRequest.current=chatRequest;setMode('chat');setHistoryOpen(true);composerInput.current?.focus();},[chatRequest,loading,writing,writePlan,composerInput]);
  useEffect(() => () => { pending.current?.abort();const old=disposal.current;void disposeChatSession(old.id,old.request).catch(()=>{}); }, []);
  useEffect(() => { memorySession.setSnapshot(chatHistory.map(({role,content})=>({role,content}))); }, [chatHistory, memorySession.setSnapshot]);
  useLayoutEffect(() => {
    if (priorMemoryKey.current === memorySession.key) return;
    if(priorMemoryKey.current)void disposeChatSession(chatSession.current,ownerRequest(priorMemoryKey.current)).catch(()=>{});
    chatSession.current=crypto.randomUUID();chatSeed.current=undefined;
    commandGeneration.current++;priorMemoryKey.current = memorySession.key; setChatHistory([]); setChatStatus(null); setText(''); setWritePlan(null); setResult('');setReadReport(null);lastRead.current='';
    pending.current?.abort(); pending.current = null; setLoading(false); setWriting(false);
    if (writing) { setMode('commands'); setResult('هویت تغییر کرد؛ درخواست تأییدشدهٔ قبلی ممکن است ثبت شده باشد. لغو نمایش به معنی برگشت عملیات نیست؛ پیش از تلاش دوباره فهرست و audit را بررسی کنید.'); }
  }, [memorySession.key, writing]);
  useLayoutEffect(()=>{if(priorOptIn.current===memorySession.enabled)return;priorOptIn.current=memorySession.enabled;resetConversation();setContextNotice('تنظیم رضایت حافظه تغییر کرد؛ برای جلوگیری از انتقال زمینهٔ قبلی، گفتگو تازه شد.');},[memorySession.enabled]);
  useEffect(() => {
    const restored = memorySession.restored;
    if (!restored || handledRestore.current === restored || writePlan || writing) return;
    handledRestore.current = restored; pending.current?.abort(); pending.current = null; setLoading(false);
    void disposeChatSession(chatSession.current,ownerFetch).catch(()=>{});chatSession.current=crypto.randomUUID();chatSeed.current=restored.messages.slice(-6);
    setMode('chat'); setChatHistory(restored.messages.slice(-6)); setChatStatus(null); setHistoryOpen(true);setContextNotice('شش پیام اخیر گفتگوی انتخاب‌شده به‌عنوان زمینهٔ موقت استفاده می‌شود؛ چیزی خودکار ذخیره نمی‌شود.');
  }, [memorySession.restored, writePlan, writing]);

  useEffect(() => {
    if (writePlan) {
      restoringConfirmation.current = true;
      setControlsOpen(false);
      if (help.current) help.current.open = false;
      cancelButton.current?.focus();
    } else if (restoringConfirmation.current && !loading) {
      restoringConfirmation.current = false;
      composerInput.current?.focus();
    }
  }, [writePlan, loading, composerInput]);
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (chatStatus?.status !== 'ok') { setPresenting(false); return; }
    setPresenting(true);
    const timer = window.setTimeout(() => setPresenting(false), 2800);
    return () => window.clearTimeout(timer);
  }, [chatStatus]);
  useEffect(() => {
    onStateChange?.(writing ? 'executing' : loading ? 'thinking' : mode === 'chat' && chatStatus && chatStatus.status !== 'ok' ? 'error' : mode === 'chat' && presenting ? 'speaking' : focused ? 'listening' : 'idle');
  }, [loading, writing, mode, presenting, focused, chatStatus, onStateChange]);
  useEffect(() => { if (log.current) log.current.scrollTop = readReport?0:log.current.scrollHeight; }, [chatHistory, result, loading, chatStatus, historyOpen,readReport]);
  useEffect(() => { if (loading || result || chatStatus) setHistoryOpen(true); }, [loading, result, chatStatus]);
  const runCommand = async (command:string,cursor?:string) => {
    if(!command||pending.current||writePlan)return;
    if(!cursor){setReadReport(null);lastRead.current='';}
    commandGeneration.current++;setControlsOpen(false);if(help.current)help.current.open=false;
    if(!memorySession.key){
      const local=routeAssistantRequest(command,{mode});
      setMode('commands');setResult('برای ادامه با کلید دسترسی محلی در پنل حافظه وارد شوید؛ هیچ عملیاتی اجرا نشد.');
      if(local.kind==='memory-panel')onOpenMemory?.();return;
    }
    const requestIdentity=memorySession.key,controller=new AbortController();pending.current=controller;setLoading(true);setChatStatus(null);setResult('');
    try {
      const route=await requestAgentRoute(command,mode,ownerFetch,controller.signal,memorySession.enabled,cursor);
      if(controller.signal.aborted||currentMemoryKey.current!==requestIdentity)return;
      if(route.kind==='unsupported'||route.kind==='memory-panel'||route.kind==='task-result'||route.kind==='read-result'){
        if(route.kind==='read-result'&&route.report){setReadReport(route.report);lastRead.current=command;}
        setMode('commands');setResult(route.message);setText('');if(route.kind==='memory-panel')onOpenMemory?.();return;
      }
      if(route.kind==='task-preview'){setMode('commands');setWritePlan(route.plan);return;}
      setMode('chat');setChatHistory([...chatHistory,{role:'user' as const,content:route.text}].slice(-24));
      const seed=chatSeed.current;chatSeed.current=undefined;
      const reply=await sendChatMessage(route.text,[],ownerFetch,controller.signal,{key:requestIdentity,includeMemory:memorySession.enabled},{sessionId:chatSession.current,...(seed?{seed}:{})});
      if(!controller.signal.aborted&&currentMemoryKey.current===requestIdentity){setChatStatus(reply);setText('');
        if(reply.context)setContextNotice(reply.context.truncated?'بخشی از پیام‌های قدیمی یا پاسخ بلند در زمینهٔ مدل نگه داشته نشد؛ اگر مرجع مبهم است آن را دوباره بگویید.':reply.context.reset&&chatHistory.length?'زمینهٔ سرور تازه یا منقضی شده است؛ پیام‌های قبلیِ روی صفحه لزوماً در اختیار مدل نیستند.':'زمینهٔ گفتگو فقط موقت و محدود است؛ حافظهٔ بلندمدت خودکار ذخیره نمی‌شود.');
        if(reply.status!=='ok')setContextNotice('نوبت ناموفق در زمینهٔ مدل نگه داشته نشد؛ اگر پاسخ به پیام قبلی وابسته است آن را دوباره بگویید.');
        if(reply.status==='ok')setChatHistory(previous=>[...previous,{role:'assistant' as const,content:reply.text,provider:reply.provider}].slice(-24));}
    }catch(error){if(!controller.signal.aborted&&currentMemoryKey.current===requestIdentity){setMode('commands');setReadReport(null);setResult((error as Error).message);if(cursor)setText(command);}}
    finally{if(!controller.signal.aborted&&currentMemoryKey.current===requestIdentity){pending.current=null;setLoading(false)}}
  };
  const submit = (e:FormEvent)=>{e.preventDefault();void runCommand(text.trim());};
  const confirmWrite = async () => {
    if (!writePlan || pending.current) return;
    commandGeneration.current++;const requestIdentity = memorySession.key;
    if (!memorySession.key || !writePlan.approvalId) { setWritePlan(null); setResult('ورود محلی و پیش‌نمایش معتبر سرور لازم است.'); return; }
    const controller = new AbortController();
    pending.current = controller;
    const confirmed = writePlan;
    setWritePlan(null);
    setLoading(true);
    setWriting(true);
    setText("");
    try {
      const reply = await confirmTaskWrite(confirmed, ownerFetch, controller.signal);
      if (!controller.signal.aborted && currentMemoryKey.current === requestIdentity) setResult(reply);
    } finally {
      if (!controller.signal.aborted && currentMemoryKey.current === requestIdentity) { pending.current = null; setLoading(false); setWriting(false); }
    }
  };
  const hasConversation = loading || (mode === 'chat' ? chatHistory.length > 0 || !!chatStatus : !!result);
  return <section dir="rtl" className="command-workspace" data-has-conversation={!!hasConversation} data-history-open={historyOpen && !!hasConversation && !writePlan} aria-label="فضای گفتگو و فرمان">
    <div hidden={!historyOpen || !hasConversation || !!writePlan} id="conversation-history" ref={log} role="log" aria-label="نتیجه فرمان" aria-live="polite" aria-busy={loading} tabIndex={hasConversation ? 0 : -1} className="conversation-log" onKeyDown={event=>{if(event.key==='Escape'){setHistoryOpen(false);composerInput.current?.focus();}}}><div className="history-heading"><span>گفتگو با نکسوس</span><button type="button" aria-label="جمع کردن تاریخچه" onClick={()=>{setHistoryOpen(false);composerInput.current?.focus();}}><ChevronDown size={17}/></button></div>
      {mode === 'chat' && <div className="space-y-2" data-chat-state={chatStatus?.status}>
        <p role="status" className="chat-context-notice text-xs text-muted-foreground">{contextNotice}</p>
        {chatHistory.map((message, index) => <div key={index} className={cn("chat-bubble whitespace-pre-wrap break-words text-sm leading-7", message.role === 'user' && "user-bubble")}>
          <p className="text-xs text-primary">{message.role === 'user' ? 'شما' : message.provider === 'local' ? 'پاسخ مدل محلی (Ollama)' : 'پاسخ مدل راه‌دور'}</p>
          <p>{message.content}</p>
        </div>)}
        {chatStatus && chatStatus.status !== 'ok' && <div role="status" className="glass rounded-xl border border-warn/30 p-3 text-sm leading-7">
          <p className="font-semibold">{chatStatus.status === 'cancelled'?'دریافت پاسخ متوقف شد':chatStatus.status === 'mock' ? 'حالت mock — مدل واقعی فعال نیست' : chatStatus.status === 'timeout' ? 'پایان مهلت پاسخ مدل' : chatStatus.status === 'fallback' ? 'Fallback — پاسخ مدل معتبر دریافت نشد' : 'خطای ارتباط گفتگو'}</p>
          <p>{chatStatus.text}</p>
        </div>}
      </div>}
      {(loading || (mode === 'commands' && result)) && <div className="command-result whitespace-pre-wrap break-words text-sm leading-7">{loading ? (mode === 'chat' ? "در حال بررسی درخواست و دریافت پاسخ…" : writing ? "در حال ارسال درخواست تأییدشده به API…" : "در حال دریافت داده‌های مجاز از API…") : readReport?<AssistantReadResult report={readReport} busy={loading} onPage={cursor=>void runCommand(lastRead.current,cursor)}/>:result}</div>}
    </div>
    {writePlan && <TaskWriteConfirmation write={writePlan} cancelRef={cancelButton} onConfirm={confirmWrite}
      onCancel={() => { const cancelled=writePlan,generation=++commandGeneration.current,identity=memorySession.key;setWritePlan(null);setResult('عملیات لغو شد؛ درخواست اجرای وظیفه ارسال نشد.');void cancelServerTask(cancelled,ownerFetch).catch(()=>{if(commandGeneration.current===generation&&currentMemoryKey.current===identity)setResult('پیش‌نمایش بسته شد؛ تأیید سرور ممکن است تا انقضا فعال بماند. هیچ اجرای وظیفه‌ای ارسال نشد.');}); }}/>}
    <div className="composer-area" onKeyDown={event=>{if(event.key==='Escape' && controlsOpen){event.stopPropagation();setControlsOpen(false);controlButton.current?.focus();}}}>
    {hasConversation && !writePlan && <button type="button" className="history-toggle" aria-label="تاریخچه گفتگو" aria-expanded={historyOpen} aria-controls="conversation-history" onClick={()=>{setControlsOpen(false);setHistoryOpen(value=>!value);}}><History size={15}/><span>{historyOpen ? 'جمع کردن گفتگو' : 'نمایش گفتگو'}</span></button>}
    <div role="group" aria-label="حالت ورودی" className="mode-switch flex flex-wrap gap-2 text-xs">
      <button type="button" aria-pressed={mode === 'commands'} disabled={loading || !!writePlan} onClick={() => { if (!pending.current && !writePlan) { setMode('commands'); setResult(''); setChatStatus(null); } }} className={cn("glass rounded-lg px-3 py-2 disabled:opacity-40", mode === 'commands' && "border-primary/60 bg-accent text-primary")}><ListChecks size={16}/>فرمان وظایف</button>
      <button type="button" aria-pressed={mode === 'chat'} disabled={loading || !!writePlan} onClick={() => { if (!pending.current && !writePlan) { setMode('chat'); setResult(''); setChatStatus(null); } }} className={cn("glass rounded-lg px-3 py-2 disabled:opacity-40", mode === 'chat' && "border-primary/60 bg-accent text-primary")}><MessageSquare size={16}/>گفتگوی فارسی</button>
      {mode === 'chat' && <button type="button" title="پاک‌سازی زمینه و شروع موضوع تازه" disabled={loading||!!writePlan} onClick={resetConversation} className="rounded-lg border border-primary/30 px-3 py-2 disabled:opacity-40">گفتگوی تازه</button>}
      {loading&&!writing&&<button type="button" className="rounded-lg border border-warn/40 px-3 py-2" onClick={()=>{pending.current?.abort();pending.current=null;setLoading(false);setChatStatus({status:'cancelled',text:'دریافت پاسخ متوقف شد؛ هیچ عملیات نوشتنی از گفتگو اجرا نشد.'});void disposeChatSession(chatSession.current,ownerFetch).catch(()=>{});chatSession.current=crypto.randomUUID();setContextNotice('پاسخ متوقف و زمینهٔ سرور تازه شد؛ برای ادامه، زمینهٔ لازم را دوباره بگویید.');}}>توقف پاسخ</button>}
    </div>
    <p id="task-command-help" className="text-xs text-muted-foreground">{mode === 'commands' ? <>وظایف باز · وظایف با اولویت بالا · جزئیات وظیفه &lt;شناسه کامل&gt;</> : 'طبیعی صحبت کنید و سؤال پیگیری بپرسید؛ گفتگو موقت است. ابزارها و تأیید عملیات مستقل‌اند.'}</p>
    {mode === 'commands' && <details ref={help} className="text-xs text-muted-foreground">
      <summary className="cursor-pointer">راهنمای ایجاد و تغییر وضعیت</summary>
      <div className="glass max-h-[25vh] overflow-y-auto rounded-lg p-2 leading-6">
        <p>ایجاد وظیفه: عنوان | توضیحات: متن | پروژه: nexus | موعد: 2026-11-02</p>
        <p>توضیحات، پروژه و موعد اختیاری‌اند. پروژهٔ پیش‌فرض personal و اهمیت و فوریت ۳ است.</p>
        <p>پروژه‌ها: personal، nexus، golddyousefi، bache-mahal</p>
        <p>موعد میلادی است؛ تاریخ بدون ساعت یعنی ۰۰:۰۰ UTC. برای ساعت، ISO با منطقهٔ زمانی بنویسید.</p>
        <p>تغییر وضعیت &lt;شناسه کامل&gt; به باز / در حال انجام / تکمیل شده / لغو شده</p>
        <p>نوشتن فقط پس از تأیید پیش‌نمایش انجام می‌شود.</p>
      </div>
    </details>}
    <form onSubmit={submit} className="command-composer"><button ref={controlButton} type="button" className="control-button" aria-label="کنترل‌های گفتگو" aria-expanded={controlsOpen} onClick={()=>{setControlsOpen(value=>!value);setHistoryOpen(false);if(help.current)help.current.open=false;}}><SlidersHorizontal size={20}/></button><button type="button" className="voice-button" disabled aria-label="ورودی صوتی؛ هنوز پیاده‌سازی نشده" title="ورودی صوتی هنوز پیاده‌سازی نشده"><Mic size={20}/></button><input ref={composerInput} onFocus={()=>setFocused(true)} onBlur={()=>setFocused(false)} value={text} onChange={e => setText(e.target.value)} maxLength={mode === 'chat' ? 2000 : undefined} disabled={loading || !!writePlan} placeholder={mode === 'chat' ? "سلام نکسوس، امروز چه کاری از دستت برمیاد؟" : "مثلاً: وظایف باز"} aria-label="فرمان یا پیام" aria-describedby="task-command-help" className="h-9 min-w-0 flex-1 bg-transparent text-sm placeholder:text-muted-foreground focus:outline-none" /><button type="submit" aria-label="ارسال" className="grid h-9 w-9 place-items-center rounded-xl bg-primary text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40" disabled={loading || !!writePlan || !text.trim()}><Send className="h-4 w-4 -scale-x-100" /></button></form>
    {controlsOpen && <div className="conversation-controls" role="region" aria-label="کنترل‌های گفتگو"><p>ورودی صوتی هنوز پیاده‌سازی نشده است.</p><p>پاسخ مدل فقط متن است و هیچ عملیاتی را تأیید نمی‌کند.</p><button type="button" onClick={()=>setControlsOpen(false)}>بستن کنترل‌ها</button></div>}
    <div className="suggested-commands" aria-label="پیشنهادهای ورودی">
      {(mode === 'commands' ? [{label:'وضعیت کارهام را نشان بده',text:'وظایف باز',icon:Plus},{label:'وظایف با اولویت بالا',text:'وظایف با اولویت بالا',icon:ListChecks},{label:'یک وظیفه جدید ثبت کن',text:'ایجاد وظیفه: ',icon:Plus}] : [{label:'برای اینستاگرام ایده بده',text:'برای یک پست اینستاگرام چند ایده پیشنهاد بده.',icon:Lightbulb},{label:'برای امروز برنامه بریزیم',text:'برنامه امروز',icon:ListChecks}]).map(item=><button key={item.label} type="button" disabled={loading || !!writePlan} onClick={()=>{setText(item.text);composerInput.current?.focus();}}><item.icon size={15}/>{item.label}</button>)}
    </div>
    <div className="composer-footnote"><ShieldCheck size={12}/> تصمیم و تأیید همیشه با شماست.</div>
    </div>
  </section>;
}
