import { normalizePersianCommand, parseTaskReadCommand } from './task-commands.ts';
import { prepareTaskWrite, type TaskWritePlan } from './task-write-commands.ts';

export type AgentRoute =
  | { agent: 'chat'; kind: 'chat'; text: string }
  | { agent: 'tasks'; kind: 'task-read'; text: string }
  | { agent: 'tasks'; kind: 'task-preview'; plan: TaskWritePlan }
  | { agent: 'memory'; kind: 'memory-panel'; message: string }
  | { agent: 'unsupported'; kind: 'unsupported'; message: string };
export type RoutingContext = { mode?: 'chat' | 'commands'; now?: Date; hasMemoryIdentity?: boolean };
export type AgentRouter = { readonly name: 'tasks' | 'memory'; route: (text: string, normalized: string, context: RoutingContext) => AgentRoute | null };
const unsupported = (message: string): AgentRoute => ({ agent: 'unsupported', kind: 'unsupported', message });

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
  for (const router of routers) { const route = router.route(text, command, context); if (route) return route; }
  if (context.mode === 'commands' || /^(?:تأیید|تایید|اجرا|انتشار|ارسال ایمیل|حذف|پاک کردن|deploy|delete|execute|approve)(?:$|[: ])/.test(command))
    return unsupported('این اقدام پشتیبانی نمی‌شود؛ تأیید متنی یا پاسخ مدل مجوز اجرا نیست. برای حافظه «مدیریت حافظه» و برای صحبت دربارهٔ یک فرمان «گفتگو: ...» را وارد کنید.');
  return { agent: 'chat', kind: 'chat', text };
}
