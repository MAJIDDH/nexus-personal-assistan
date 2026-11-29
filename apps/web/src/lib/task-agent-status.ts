const capabilities=['task.list','task.get','task.create','task.update','task.status','task.cancel-approval','task.execution.read'];
const states=['awaiting_approval','succeeded','cancelled','expired'] as const;
export type ExecutionRecord={operation:'task.create'|'task.update'|'task.status';state:typeof states[number];at:string};
export type TaskAgentStatus={agent:'tasks';capabilities:string[];latest:ExecutionRecord|null};
export async function readTaskAgentStatus(request:typeof fetch,signal?:AbortSignal):Promise<TaskAgentStatus>{
 const response=await request('/api/agent/tasks/status',{method:'GET',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(10000)]):AbortSignal.timeout(10000)});
 if(!response.ok)throw Error('دریافت وضعیت عامل ممکن نشد؛ ورود محلی و اتصال API را بررسی کنید.');
 const value=await response.json();const row=value?.latest;
 if(value?.agent!=='tasks'||!Array.isArray(value.capabilities)||!value.capabilities.length||!value.capabilities.every((c:unknown)=>typeof c==='string'&&capabilities.includes(c))||!(row===null||(row&&['task.create','task.update','task.status'].includes(row.operation)&&states.includes(row.state)&&typeof row.at==='string'&&Number.isFinite(Date.parse(row.at)))))throw Error('وضعیت دریافتی معتبر نیست؛ نتیجهٔ اجرا مشخص نیست.');
 return value;
}
export function executionMessage(record:ExecutionRecord|null):string{
 if(!record)return 'هنوز درخواستی برای این کاربر ثبت نشده است.';
 const messages={awaiting_approval:'پیش‌نمایش در انتظار تأیید است؛ وظیفه اجرا نشده است.',succeeded:'عملیات وظیفه و audit در تراکنش سرور ثبت شده‌اند.',cancelled:'تأیید لغو شده است؛ از این تأیید اجرایی انجام نشده است.',expired:'مهلت تأیید گذشته است؛ از این تأیید اجرایی انجام نشده است.'};
 return messages[record.state];
}
