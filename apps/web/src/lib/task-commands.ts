export type Task = {
  id: string; title: string; description: string; project_key: string;
  importance: number; urgency: number; priority_score: number;
  status: 'open' | 'in_progress' | 'completed' | 'cancelled'; due_at: string | null;
};

const statuses = { open: 'باز', in_progress: 'در حال انجام', completed: 'تکمیل شده', cancelled: 'لغو شده' };
const help = 'منظورتان کدام فرمان است؟ «وظایف باز»، «وظایف با اولویت بالا» یا «جزئیات وظیفه <شناسه کامل>» را مشخص کنید. شناسه را از فهرست وظایف کپی کنید؛ عنوان یا شناسهٔ ناقص کافی نیست.';
const scope = 'نتایج محدود هستند؛ هر درخواست API حداکثر ۲۰۰ وظیفه برمی‌گرداند.';

export function normalizePersianCommand(text: string): string {
  return text.replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/\u200c/g, ' ').trim().replace(/\s+/g, ' ').replace(/^لطفا /, '').replace(/[؟?!.]+$/, '').trim();
}

export function isTask(value: unknown): value is Task {
  if (typeof value !== 'object' || value === null) return false;
  const t = value as Record<string, unknown>;
  return ['id', 'title', 'description', 'project_key'].every(key => typeof t[key] === 'string')
    && ['importance', 'urgency', 'priority_score'].every(key => typeof t[key] === 'number' && Number.isFinite(t[key]))
    && typeof t.status === 'string' && Object.hasOwn(statuses, t.status)
    && (t.due_at === null || (typeof t.due_at === 'string' && Number.isFinite(Date.parse(t.due_at))));
}

export function formatTask(task: Task): string {
  return `${task.title}\nشناسه: ${task.id}\nتوضیحات: ${task.description || 'ثبت نشده'}\nپروژه: ${task.project_key}\nوضعیت: ${statuses[task.status]}\nاهمیت: ${task.importance} | فوریت: ${task.urgency}\nامتیاز اولویت: ${task.priority_score}\nموعد: ${task.due_at ? new Date(task.due_at).toLocaleString('fa-IR', { timeZone: 'Asia/Tehran', hour12: false }) : 'تعیین نشده'}`;
}

/** Shared recognition keeps routing and execution on the same deterministic grammar. */
export function parseTaskReadCommand(text: string) {
  const command = normalizePersianCommand(text).toLowerCase();
  const list = command.replace(/^(?:نمایش|لیست|فهرست) /, '').replace(/ (?:را|رو) (?:نشان بده|نشون بده|نمایش بده)$/, '');
  const nouns = '(?:وظایف|وظیفه ها(?:ی)?|کارها(?:ی)?|کار های|تسک ها(?:ی)?)';
  const open = new RegExp(`^${nouns} باز$`).test(list) || command === 'show open tasks';
  const high = new RegExp(`^${nouns} (?:با اولویت بالا|مهم)$`).test(list) || /^show high[ -]priority tasks$/.test(command);
  const details = command.match(/^(?:(?:جزئیات|مشخصات) (?:وظیفه|کار|تسک)|show task(?: details)?|task details) ([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/);
  return open || high || details ? { open, high, details } : null;

}

/** Deterministic, read-only commands over the existing bounded tasks endpoint. */
export async function runTaskCommand(text: string, request: typeof fetch = fetch, signal?: AbortSignal): Promise<string> {
  const parsed = parseTaskReadCommand(text);
  if (!parsed) return help;
  const { open, high, details } = parsed;

  try {
    const timeout = AbortSignal.timeout(10_000);
    const options: RequestInit = {
      method: 'GET', signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    };
    const response = await request(open ? '/api/tasks?status=open' : '/api/tasks', options);
    if (!response.ok) throw new Error('API unavailable');
    const payload: unknown = await response.json();
    if (!Array.isArray(payload) || !payload.every(isTask)) return 'پاسخ API نامعتبر است؛ دوباره تلاش کنید.';
    let tasks: Task[] = payload;
    if (details) {
      // An open task can appear in the filtered list but not the unfiltered top 200.
      if (!tasks.some(t => t.id.toLowerCase() === details[1])) {
        const fallback = await request('/api/tasks?status=open', options);
        if (!fallback.ok) throw new Error('API unavailable');
        const openTasks: unknown = await fallback.json();
        if (!Array.isArray(openTasks) || !openTasks.every(isTask)) return 'پاسخ API نامعتبر است؛ دوباره تلاش کنید.';
        tasks = openTasks;
      }
      const task = tasks.find(t => t.id.toLowerCase() === details[1]);
      if (!task) return `وظیفه‌ای با این شناسه یافت نشد. ${scope}`;
      return formatTask(task);
    }
    const results = high
      ? tasks.filter(t => (t.status === 'open' || t.status === 'in_progress') && t.priority_score >= 16)
        .sort((a, b) => b.priority_score - a.priority_score)
      : tasks.filter(t => t.status === 'open');
    const heading = high ? 'وظایف با اولویت بالا (امتیاز حداقل ۱۶؛ باز یا در حال انجام)' : 'وظایف باز';
    if (!results.length) return `${heading}: موردی یافت نشد.\n${scope}`;
    return `${heading}:\n${results.map(t => `${t.title} — امتیاز: ${t.priority_score}\nشناسه: ${t.id}`).join('\n\n')}\n\n${scope}\nبرای جزئیات: جزئیات وظیفه <شناسه کامل>`;
  } catch {
    return 'اتصال به API برقرار نشد یا زمان درخواست پایان یافت؛ اجرای API و پایگاه داده را بررسی کنید و دوباره تلاش کنید.';
  }
}
