import { formatTask, isTask, normalizePersianCommand as normalize, type Task } from './task-commands.ts';

export type TaskWritePlan = Readonly<{
  url: string;
  body: Readonly<Record<string, string | number | null>>;
  summary: string;
  approvalId?: string;
}>;
type PreparedTaskWrite = { plan: TaskWritePlan; error?: never } | { error: string; plan?: never };
type PreparedWrite = PreparedTaskWrite | null;
const projects = ['personal', 'nexus', 'golddyousefi', 'bache-mahal'];
const labels = { open: 'باز', in_progress: 'در حال انجام', completed: 'تکمیل شده', cancelled: 'لغو شده' };
const consumed = new WeakSet<TaskWritePlan>();
const syntax = 'قالب: ایجاد وظیفه: عنوان | توضیحات: متن | پروژه: personal | موعد: YYYY-MM-DD. بخش‌های پس از عنوان اختیاری‌اند؛ جداکننده | است.';
const uncertain = 'نتیجهٔ درخواست نامشخص است؛ ممکن است ثبت شده باشد. ابتدا فهرست وظایف و تاریخچه را بررسی کنید. درخواست خودکار تکرار نمی‌شود.';

function relativeDue(word: string, now: Date): string | null {
  if (!Number.isFinite(now.getTime())) return null;
  const zone = 'Asia/Tehran';
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: zone, calendar: 'gregory', numberingSystem: 'latn', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now).map(part => [part.type, part.value]));
  const wall = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day) + (word === 'فردا' ? 1 : 0), 23, 59, 59, 999);
  const offsetFormat = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'longOffset' });
  let instant = wall;
  // Resolve the offset from the runtime timezone database, including historical rules.
  for (let attempt = 0; attempt < 2; attempt++) {
    const offset = offsetFormat.formatToParts(new Date(instant)).find(part => part.type === 'timeZoneName')?.value;
    const match = offset?.match(/^GMT([+-])(\d{2}):(\d{2})$/);
    if (!match) return null;
    const minutes = (Number(match[2]) * 60 + Number(match[3])) * (match[1] === '+' ? 1 : -1);
    instant = wall - minutes * 60_000;
  }
  return new Date(instant).toISOString();
}

function parseDue(text: string, now: Date): string | null {
  const relative = normalize(text);
  if (relative === 'امروز' || relative === 'فردا') return relativeDue(relative, now);
  const value = text.replace(/[۰-۹]/g, digit => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
    .replace(/[٠-٩]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));
  const parts = value.match(/^(\d{4}-\d{2}-\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?(Z|[+-]\d{2}:\d{2}))?$/);
  if (!parts) return null;
  const day = new Date(`${parts[1]}T00:00:00.000Z`);
  if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== parts[1]) return null;
  if (parts[2] && (Number(parts[2]) > 23 || Number(parts[3]) > 59 || Number(parts[4] ?? 0) > 59)) return null;
  if (parts[5] && parts[5] !== 'Z') {
    const [hours, minutes] = parts[5].slice(1).split(':').map(Number);
    if (hours > 14 || minutes > 59 || (hours === 14 && minutes !== 0)) return null;
  }
  const date = new Date(parts[2] ? value : `${parts[1]}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

function plan(url: string, body: Record<string, string | number | null>, summary: string): PreparedTaskWrite {
  return { plan: Object.freeze({ url, body: Object.freeze(body), summary }) };
}

export type TaskCreationInput = Pick<Task, 'title' | 'description' | 'project_key' | 'importance' | 'urgency'> & { due_at?: string | null };

/** Structured form values are never reinterpreted as command syntax. */
export function prepareTaskCreation(input: TaskCreationInput, relativeNote = ''): PreparedTaskWrite {
  const title = input.title.trim();
  const description = input.description.trim();
  if (!title || title.length > 200) return { error: 'عنوان باید بین ۱ تا ۲۰۰ نویسه باشد.' };
  if (description.length > 5000) return { error: 'توضیحات نباید بیش از ۵۰۰۰ نویسه باشد.' };
  if (!projects.includes(input.project_key)) return { error: `پروژه نامعتبر است. مقادیر مجاز: ${projects.join('، ')}` };
  if (![input.importance, input.urgency].every(value => Number.isInteger(value) && value >= 1 && value <= 5)) {
    return { error: 'اهمیت و فوریت باید عدد صحیح بین ۱ تا ۵ باشند.' };
  }
  const due = input.due_at;
  if (due !== undefined && due !== null && !Number.isFinite(Date.parse(due))) return { error: 'موعد نامعتبر است.' };
  const scores = input.importance === 3 && input.urgency === 3 ? 'اهمیت و فوریت: ۳'
    : `اهمیت: ${input.importance.toLocaleString('fa-IR')} | فوریت: ${input.urgency.toLocaleString('fa-IR')}`;
  return plan('/api/tasks', { title, description, project_key: input.project_key, importance: input.importance,
    urgency: input.urgency, ...(due === undefined ? {} : { due_at: due }) },
    `ایجاد وظیفه\nعنوان: ${title}\nتوضیحات: ${description || 'ثبت نشده'}\nپروژه: ${input.project_key}\n${scores}\nوضعیت اولیه: باز\nموعد میلادی: ${due ? `${due} (UTC)` : 'تعیین نشده'}${relativeNote}`);
}

export function prepareTaskStatusChange(id: string, status: string, current?: Pick<Task, 'title' | 'status'>): PreparedTaskWrite {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) || !Object.hasOwn(labels, status)) {
    return { error: 'شناسهٔ کامل وظیفه و وضعیت معتبر لازم است؛ شناسه حدس زده نمی‌شود.' };
  }
  const target = labels[status as keyof typeof labels];
  const context = current ? `\nعنوان: ${current.title}\nوضعیت فعلی: ${labels[current.status]}` : '';
  return plan(`/api/tasks/${id.toLowerCase()}/status`, { status },
    `تغییر وضعیت وظیفه\nشناسه: ${id}${context}\nوضعیت مقصد: ${target}\nوظایف تکمیل شده و لغو شده قابل بازگشایی نیستند. سرور مجاز بودن تغییر را بررسی می‌کند.`);
}

/** Preparing a command never makes a network request. Only the UI confirmation consumes it. */
export function prepareTaskWrite(text: string, now: Date = new Date()): PreparedWrite {
  const command = normalize(text);
  const creation = /^(?:(?:ایجاد|ساخت|ثبت|افزودن) (?:وظیفه|کار|تسک)|(?:وظیفه|کار|تسک) جدید|(?:یک|یه) (?:وظیفه|کار|تسک) (?:بساز|ایجاد کن|اضافه کن))(?=\s|:|$)/;
  if (creation.test(command)) {
    const segments = text.trim().split('|');
    const header = normalize(segments[0]).match(creation)?.[0];
    if (!header || normalize(segments[0]).slice(header.length).trim()[0] !== ':') return { error: `عنوان دقیق وظیفه چیست؟ ${syntax}` };
    const title = segments[0].slice(segments[0].indexOf(':') + 1).trim();
    if (!title || title.length > 200) return { error: 'عنوان باید بین ۱ تا ۲۰۰ نویسه باشد.' };
    const fields = new Map<string, string>();
    for (const segment of segments.slice(1)) {
      const colon = segment.indexOf(':');
      const rawKey = normalize(segment.slice(0, colon));
      const key = ({ شرح: 'توضیحات', سررسید: 'موعد', مهلت: 'موعد', تاریخ: 'موعد' } as Record<string, string>)[rawKey] ?? rawKey;
      if (colon < 0 || !['توضیحات', 'پروژه', 'موعد'].includes(key) || fields.has(key)) {
        return { error: `کدام مقدار را در نظر دارید؟ بخش ناشناخته یا تکراری در فرمان است. ${syntax}` };
      }
      fields.set(key, segment.slice(colon + 1).trim());
    }
    const description = fields.get('توضیحات') ?? '';
    if (description.length > 5000) return { error: 'توضیحات نباید بیش از ۵۰۰۰ نویسه باشد.' };
    const project = fields.get('پروژه') ?? 'personal';
    if (!projects.includes(project)) return { error: `پروژه نامعتبر است. مقادیر مجاز: ${projects.join('، ')}` };
    const dueText = fields.get('موعد');
    const due = dueText !== undefined ? parseDue(dueText, now) : null;
    if (fields.has('موعد') && !due) return { error: 'موعد نامعتبر است؛ کدام تاریخ دقیق را می‌خواهید؟ «امروز»، «فردا»، تاریخ میلادی YYYY-MM-DD یا ISO با منطقهٔ زمانی وارد کنید. تاریخ بدون ساعت یعنی ساعت ۰۰:۰۰ UTC.' };
    const relativeNote = dueText && ['امروز', 'فردا'].includes(normalize(dueText))
      ? `\n${normalize(dueText)}: پایان روز، ساعت ۲۳:۵۹:۵۹٫۹۹۹ به وقت Asia/Tehran؛ تاریخ قطعی بالا در تأیید ثابت می‌ماند.` : '';
    return prepareTaskCreation({ title, description, project_key: project, importance: 3, urgency: 3, due_at: due }, relativeNote);
  }
  if (/^(?:تغییر وضعیت|وضعیت |(?:تکمیل|لغو|شروع) (?:وظیفه|کار|تسک) )/.test(command)
    || /^(?:وظیفه|کار|تسک) .+ (?:را|رو) .+ کن$/.test(command)) {
    const uuid = '([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})';
    const noun = '(?:وظیفه|کار|تسک)';
    let match = command.match(new RegExp(`^(?:تغییر وضعیت|وضعیت) (?:${noun} )?${uuid} به (.+)$`, 'i'))
      ?? command.match(new RegExp(`^${noun} ${uuid} (?:را|رو) (.+) کن$`, 'i'));
    const action = command.match(new RegExp(`^(تکمیل|لغو|شروع) ${noun} ${uuid}$`, 'i'));
    if (action) match = [action[0], action[2], action[1]];
    const target = match?.[2];
    const aliases: Record<string, keyof typeof labels> = { 'انجام شده': 'completed', 'تمام شده': 'completed', تکمیل: 'completed', لغو: 'cancelled', شروع: 'in_progress' };
    const status = target ? (Object.hasOwn(aliases, target) ? aliases[target]
      : Object.entries(labels).find(([, label]) => label === target)?.[0] as keyof typeof labels | undefined) : undefined;
    if (!match || !status) return { error: 'کدام وظیفه و کدام وضعیت را می‌خواهید؟ شناسهٔ کامل لازم است؛ نام یا شناسهٔ ناقص را حدس نمی‌زنم. قالب: تغییر وضعیت <شناسه کامل> به باز / در حال انجام / تکمیل شده / لغو شده' };
    return prepareTaskStatusChange(match[1], status);
  }
  return null;
}

export type TaskWriteResult = { ok: true; task: Task; message: string } | { ok: false; message: string };

/** Shared single-use execution boundary. Call only after explicit UI confirmation. */
export async function executeTaskWrite(write: TaskWritePlan, request: typeof fetch = fetch, signal?: AbortSignal): Promise<TaskWriteResult> {
  if (consumed.has(write)) return { ok: false, message: 'این درخواست قبلاً ارسال شده است؛ ابتدا نتیجه را در فهرست وظایف بررسی کنید.' };
  consumed.add(write);
  try {
    const timeout = AbortSignal.timeout(10_000);
    const response = await request(write.url, {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...(write.approvalId ? { 'X-Nexus-Approval': write.approvalId } : {}) }, body: JSON.stringify(write.body),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    if (!response.ok) {
      if (response.status === 400) return { ok: false, message: 'اطلاعات نامعتبر است یا تغییر وضعیت مجاز نیست؛ عنوان، پروژه، موعد و وضعیت فعلی وظیفه را بررسی کنید.' };
      if (response.status === 404) return { ok: false, message: 'وظیفه یافت نشد؛ شناسه و وضعیت فعلی آن را بررسی کنید.' };
      if (response.status === 409) return { ok: false, message: 'وظیفه هم‌زمان تغییر کرده است؛ وضعیت فعلی را بررسی کنید و فرمان تازه‌ای وارد کنید.' };
      if (response.status >= 500) return { ok: false, message: `خطای سرور. ${uncertain}` };
      return { ok: false, message: 'درخواست توسط سرور پذیرفته نشد؛ دسترسی و اطلاعات فرمان را بررسی کنید.' };
    }
    let payload: unknown;
    try { payload = await response.json(); }
    catch { return { ok: false, message: `پاسخ API نامعتبر است. ${uncertain}` }; }
    if (!isTask(payload)) return { ok: false, message: `پاسخ API نامعتبر است. ${uncertain}` };
    return { ok: true, task: payload, message: `عملیات با موفقیت انجام شد؛ پاسخ API:\n${formatTask(payload)}` };
  } catch {
    return { ok: false, message: `خطای اتصال یا پایان زمان درخواست. ${uncertain}` };
  }
}

/** Keep the command bar's text contract while sharing the same consumed-plan guard. */
export async function confirmTaskWrite(write: TaskWritePlan, request: typeof fetch = fetch, signal?: AbortSignal): Promise<string> {
  return (await executeTaskWrite(write, request, signal)).message;
}
