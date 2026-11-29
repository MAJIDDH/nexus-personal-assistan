export type MemoryOperation='memory.create'|'memory.update'|'memory.delete'|'conversation.create'|'conversation.update'|'conversation.append'|'conversation.delete';
export type MemoryPlan=Readonly<{id:string;operation:MemoryOperation;target_id:string|null;data:Readonly<Record<string,unknown>>;summary:string}>;
const consumed=new WeakSet<MemoryPlan>();
function freeze<T>(value:T):T {if(value&&typeof value==='object'){Object.values(value).forEach(freeze);Object.freeze(value)}return value;}
export async function memoryRequest(key:string,path:string,options:{method?:string;body?:unknown;signal?:AbortSignal}={},request:typeof fetch=fetch):Promise<unknown>{
 if(!/^[A-Za-z0-9_-]{32,128}$/.test(key))throw new Error('کلید دسترسی محلی حافظه نامعتبر است.');
 if(!path.startsWith('/')||path.startsWith('//')||path.includes('..'))throw new Error('مسیر حافظه نامعتبر است.');
 const timeout=AbortSignal.timeout(10000);
 let response:Response;
 try{response=await request('/api/memory'+path,{method:options.method??'GET',headers:{'Content-Type':'application/json',Authorization:`Bearer ${key}`},body:options.body===undefined?undefined:JSON.stringify(options.body),redirect:'error',signal:options.signal?AbortSignal.any([options.signal,timeout]):timeout});}
 catch{throw new Error('ارتباط با حافظه قطع شد؛ نتیجهٔ نوشتن ممکن است نامشخص باشد. قبل از تأیید تازه، فهرست را بررسی کنید. تکرار خودکار انجام نمی‌شود.');}
 if(!response.ok){let data:unknown;try{data=await response.json()}catch{/* no untrusted diagnostics */}
  const message=data&&typeof data==='object'?(data as {message?:unknown}).message:undefined;
  if(response.status<500&&typeof message==='string'&&message.length<1500)throw new Error(message);
  throw new Error(response.status===503?'حافظه فعال یا آماده نیست؛ پیکربندی دسترسی و API محلی را بررسی کنید.':response.status===401?'کلید دسترسی حافظه معتبر نیست.':'خطای سرویس حافظه؛ نتیجهٔ نوشتن نامشخص است. ابتدا فهرست را بررسی کنید.');
 }
 try{return await response.json()}catch{throw new Error('پاسخ حافظه نامعتبر است؛ نتیجهٔ نوشتن را از فهرست بررسی کنید.');}
}
export async function prepareMemoryWrite(key:string,operation:MemoryOperation,target:string|null,data:Record<string,unknown>,request:typeof fetch=fetch,signal?:AbortSignal):Promise<MemoryPlan>{
 const snapshot=JSON.parse(JSON.stringify(data)) as Record<string,unknown>;
 const value=await memoryRequest(key,'/approvals',{method:'POST',body:{operation,target_id:target,data:snapshot},signal},request);
 if(!value||typeof value!=='object')throw new Error('پیش‌نمایش حافظه نامعتبر است.');
 const reply=value as MemoryPlan;
 if(!/^[0-9a-f-]{36}$/i.test(reply.id)||reply.operation!==operation||reply.target_id!==target||JSON.stringify(reply.data)!==JSON.stringify(snapshot))throw new Error('محتوای پیش‌نمایش با درخواست یکسان نیست؛ تأیید انجام نشد.');
 return freeze({id:reply.id,operation,target_id:target,data:snapshot,summary:typeof reply.summary==='string'?reply.summary:'محتوا را پیش از ذخیره بررسی کنید.'});
}
export async function confirmMemoryWrite(key:string,plan:MemoryPlan,request:typeof fetch=fetch,signal?:AbortSignal):Promise<unknown>{
 if(consumed.has(plan))throw new Error('این تأیید قبلاً مصرف شده است؛ درخواست خودکار تکرار نمی‌شود.');consumed.add(plan);
 const [entity,action]=plan.operation.split('.');const base=entity==='memory'?'/records':'/conversations';
 const path=base+(plan.target_id?'/'+encodeURIComponent(plan.target_id):'')+(action==='append'?'/messages':'');
 const method=action==='delete'?'DELETE':action==='update'?'PATCH':'POST';
 return memoryRequest(key,path,{method,body:{approval_id:plan.id,data:plan.data},signal},request);
}
export async function cancelMemoryWrite(key:string,plan:MemoryPlan,request:typeof fetch=fetch,signal?:AbortSignal):Promise<void>{
 if(consumed.has(plan))throw new Error('این تصمیم قبلاً ارسال یا لغو شده است.');consumed.add(plan);
 const result=await memoryRequest(key,'/approvals/'+encodeURIComponent(plan.id),{method:'DELETE',signal},request);
 if(!result||typeof result!=='object'||((result as {cancelled?:unknown}).cancelled!==true||(result as {id?:unknown}).id!==plan.id))throw new Error('لغو تأیید در سرور تأیید نشد؛ نتیجه را بررسی کنید.');
}
