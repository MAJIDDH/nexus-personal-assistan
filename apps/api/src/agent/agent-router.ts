import {normalizePersianCommand,parseTaskReadCommand,prepareTaskWrite,TaskWritePlan} from './task-command.parser';
import {parseDailyPlan,type DailyIntent} from './daily-planning';
import {parseAssistantRead,type AssistantReadIntent} from './assistant-read';

export type AgentRoute =
  | {agent:'assistant';kind:'daily-plan';intent:DailyIntent}
  | { agent: 'chat'; kind: 'chat'; text: string }
  | { agent: 'tasks'; kind: 'task-read'; text: string }
  | { agent: 'tasks'; kind: 'task-preview'; plan: TaskWritePlan }
  | { agent:'assistant';kind:'assistant-read';intent:AssistantReadIntent }
  | { agent: 'memory'; kind: 'memory-panel'; message: string }
  | { agent: 'unsupported'; kind: 'unsupported'; message: string };
export type RoutingContext = { mode?: 'chat' | 'commands'; now?: Date; hasMemoryIdentity?: boolean };
export type AgentRouter = { readonly name: 'tasks' | 'memory'; route: (text: string, normalized: string, context: RoutingContext) => AgentRoute | null };
const unsupported = (message: string): AgentRoute => ({ agent: 'unsupported', kind: 'unsupported', message });
// Only fresh user requests reach this fallback. Classification grants no capability.
const requestCommand=(command:string)=>command.replace(/^(?:(?:لطفا|خواهشا|میشه|می شود|می تونی|میتونی|لطف کنید|لطف می کنی) )+/,'');
function actionRequest(command:string){
 return /(?:^| )(?:اجرا|منتشر|ارسال|حذف|پاک|تکمیل|تغییر|ذخیره|ثبت|انجام)(?:ش|شون)? (?:کن|کنید|بده|بدید)(?: |$)/.test(command)
  ||/(?:^| )(?:بساز|بسازش|بفرست|بفرستش)(?: |$)/.test(command);
}
function discussion(command:string){
 command=requestCommand(command);
 if(actionRequest(command)||/(?:وظایفم|کارهام|کارام|همونا|قبلی ها|(?:وظایف|وظیفه|حافظه|برنامه|کارها|کارهای) (?:من|امروز|فردا|هفته))/.test(command))return false;
 const explanatory=/^(?:درباره|تفاوت|فرق|چطور|چگونه|چرا|یک داستان|یه داستان|داستانی|مفهوم|تعریف)(?: |$)/.test(command);
 const concept=/^(?:حافظه|وظایف|نقش|اولویت|برنامه ریزی|یادگیری)(?: |$)/.test(command)&&/(?: چیست| یعنی چه)$/.test(command)
  &&!/(?:امروز|فردا|دیروز|قبلی| من|وظایفم|کارهام|کارام|\d|[۰-۹])/.test(command);
 return explanatory||concept;
}
function unresolvedOperation(command:string):AgentRoute|null{
 const c=requestCommand(command);
 const task=/(?:^| )(?:وظایف|وظایفم|وظایفمو|وظیفه|تسک|تسک ها|کارها|کارهای|کار های|کارهام|کارام|کارامو|کارهامو|کار)(?: |$)/.test(c);
 const memoryCue=/^(?:یادت بمونه|یادت باشه|به یاد داشته باش|به خاطر داشته باش)(?: |$)/.test(c);
 const memory=memoryCue||/(?:^| )حافظه(?: |$)/.test(c);
 const planning=/(?:^| )(?:برنامه|برنامه ریزی)(?: |$)/.test(c);
 const reference=/(?:^| )(?:همونا|همان ها|قبلی ها|قبلیا|اونا|آنها|اینها)(?: |$)/.test(c);
 const action=actionRequest(c);
 const request=memoryCue||/(?:بچین|بچینی|بریز|مرتب|نشون|نشان|بیار|بگو|مونده|مانده|کدوم|کدام|کدوما|چی یادت|چی داری|بخوان|بگرد|جستجو|تنظیم کنی|تنظیم کن|می خوام|میخوام)/.test(c)
  ||/^(?:درباره|چرا|چطور|چگونه) /.test(c)&&/(?:وظایفم|کارهام|کارام|(?:وظایف|وظیفه|حافظه|برنامه|کارها|کارهای) (?:من|امروز|فردا|هفته))/.test(c);
 // A conceptual question mentioning tasks is still conversation. Require a personal
 // set or a time scope before treating an otherwise bare question as operational.
 const setQuestion=/(?:^| )(?:چیه|چی هست|چی هستند|کدامند)(?: |$)/.test(c)
  &&/(?:وظایفم|وظایفمو|کارهام|کارام|(?:^| )(?:من|امروز|فردا|دیروز|هفته|ماه)(?:م)?(?: |$))/.test(c);
 const taskRequest=(task||planning)&&(request||setQuestion||/^(?:وظایف|وظیفه|کارهام|کارام|برنامه)(?: |$)/.test(c)&&!/(?: بود| است| هست| شد| شدم| بودم| دارم)$/.test(c));
 if(reference&&request)return unsupported('کدام مجموعه یا وظیفه را می‌گویید؟ ارجاع عملیاتی به پیام قبلی پشتیبانی نمی‌شود؛ «وظایف امروز» یا شناسهٔ کامل را مشخص کنید. هیچ عملیاتی انجام نشد.');
 if(taskRequest&&/(?:[۰-۹٠-٩]{4}[\/.-][۰-۹٠-٩]|\b1[34]\d{2}[\/.-]\d)/.test(c))return unsupported('درخواست تاریخ مبهم است؛ تاریخ کامل شمسی را مانند «وظایف ۱۴۰۵/۰۹/۰۱» یا «برنامه ۱۴۰۵/۰۹/۰۱» مشخص کنید. هیچ عملیاتی انجام نشد.');
 if(taskRequest&&/(?:فردا|پس فردا|هفته|ماه|ساعت بندی)/.test(c))return unsupported('فعلاً «وظایف امروز»، «وظایف فردا»، «وظایف عقب‌افتاده» و برنامه خواندنی امروز، فردا یا تاریخ کامل شمسی پشتیبانی می‌شوند؛ چند روز هم‌زمان یا برنامه ساعتی اجرا نمی‌شود. هیچ عملیاتی انجام نشد.');
 if(action)return unsupported('کدام عملیات و کدام مورد را می‌خواهید؟ اجرای نوشتنی فقط از پیش‌نمایش و تأیید صریح UI مجاز است؛ تأیید متنی کافی نیست. هیچ عملیاتی انجام نشد.');
 if(memory&&request)return unsupported('چه موضوعی را در حافظه می‌خواهید؟ «جستجوی حافظه: موضوع» یا «مدیریت حافظه» را بنویسید؛ بازیابی در گفتگو رضایت مستقل می‌خواهد. هیچ عملیاتی انجام نشد.');
 if(taskRequest)return unsupported('کدام مجموعه را می‌خواهید؟ «وظایف امروز»، «وظایف عقب‌افتاده»، «اولویت‌های من» یا «برنامه امروز» را مشخص کنید. هیچ عملیاتی انجام نشد.');
 return null;
}
const sharedTasks = 'وظایف فعلی فضای محلی مشترک دارند و مالک کاربر ندارند؛ مسیریابی وظایف با هویت حافظه مجاز نیست. برای کار در فضای مشترک ابتدا حافظه را قفل کنید. هیچ درخواستی ارسال نشد.';

// Routers only return text, read intents or existing frozen previews. They cannot execute tools.
const routers: readonly AgentRouter[] = [
  {
    name: 'memory',
    route: (_text, command) => /^(?:(?:نمایش|مدیریت|ذخیره|ثبت|ویرایش|حذف|جستجو|جستجوی|جستجو در) )?حافظه(?: ها)?(?:$|[: ])|^(?:یادت باشد|به خاطر بسپار|به یاد بسپار)(?:$|[: ])/.test(command)
      ? { agent: 'memory', kind: 'memory-panel', message: 'مدیریت حافظه باز شد؛ با کلید خود وارد شوید. ایجاد، ویرایش یا حذف فقط از فرم موجود، پس از بررسی دسته، منبع، حساسیت و تأیید صریح انجام می‌شود. متن فرمان ذخیره یا به مدل ارسال نشد.' }
      : null,
  },
  {
    name: 'tasks',
    route: (text, command, context) => {
      const write = prepareTaskWrite(text, context.now);
      const read = parseTaskReadCommand(text);
      const taskLike = /^(?:(?:نمایش|لیست|فهرست|جزئیات|مشخصات|حذف|پاک کردن|تغییر وضعیت|تکمیل|شروع|لغو|ایجاد|ثبت|ساخت|افزودن) )?(?:وظایف|وظیفه|کارها|کار های|تسک|کار)(?:$|[: ])|^(?:show .*tasks?|task details|تغییر وضعیت|وضعیت )/.test(command);
      if (!write && !read && !taskLike) return null;

      if (write?.error) return unsupported(write.error);
      if (write?.plan) return { agent: 'tasks', kind: 'task-preview', plan: write.plan };
      if (read) return { agent: 'tasks', kind: 'task-read', text };
      return unsupported('این فرمان وظایف پشتیبانی نمی‌شود یا مبهم است. «وظایف باز»، «ایجاد وظیفه: عنوان» یا «تغییر وضعیت <شناسه کامل> به تکمیل شده» را مشخص کنید؛ شناسه حدس زده نمی‌شود و حذف وظیفه پشتیبانی نمی‌شود.');
    },
  },
];

/** Called only for a fresh user submission; model replies and restored history never enter here. */
export function routeAssistantRequest(input: unknown, context: RoutingContext = {}): AgentRoute {
  if (typeof input !== 'string' || !input.trim() || input.length > 12000) return unsupported('یک پیام روشن و کوتاه وارد کنید؛ هیچ عملیاتی انجام نشد.');
  const text = input.trim(), command = normalizePersianCommand(text.normalize('NFKC')).toLowerCase();
  const conversation = text.match(/^(?:گفتگو|گفت‌وگو|chat)\s*:\s*([\s\S]+)$/i);
  if (conversation) return { agent: 'chat', kind: 'chat', text: conversation[1].trim() };
  // Explicit conceptual discussion is not a request to open a tool or execute it.
  if(context.mode!=='commands'&&discussion(command))return {agent:'chat',kind:'chat',text};
  const daily=parseDailyPlan(text);if(daily)return 'error' in daily?unsupported(daily.error):{agent:'assistant',kind:'daily-plan',intent:daily.intent};
  const read=parseAssistantRead(text);if(read)return 'error' in read?unsupported(read.error):{agent:'assistant',kind:'assistant-read',intent:read.intent};
  const fallback=unresolvedOperation(command);
  for (const router of routers) { const route = router.route(text, command, context); if (route) return route.kind==='unsupported'&&fallback?fallback:route; }
  if(fallback)return fallback;
  if (context.mode === 'commands' || /^(?:تأیید|تایید|اجرا|انتشار|ارسال ایمیل|حذف|پاک کردن|deploy|delete|execute|approve)(?:$|[: ])/.test(command))
    return unsupported('این اقدام پشتیبانی نمی‌شود؛ تأیید متنی یا پاسخ مدل مجوز اجرا نیست. برای حافظه «مدیریت حافظه» و برای صحبت دربارهٔ یک فرمان «گفتگو: ...» را وارد کنید.');
  return { agent: 'chat', kind: 'chat', text };
}
