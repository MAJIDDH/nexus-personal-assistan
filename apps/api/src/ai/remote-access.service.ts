import {BadRequestException,ConflictException,Injectable,NotFoundException} from '@nestjs/common';
import {DatabaseService} from '../database/database.service';
import {memoryDigest} from '../memory/memory-validation';
import {ModelProviderError,ModelRequest,ModelUsage,ProviderErrorCode} from './model-provider';
import type {ModelRegistration} from './model-registry';
import {modelChatContextSchema} from './model-chat-context';
import {REMOTE_PROVIDERS} from './model-registry';

export const REMOTE_POLICY_VERSION='remote-v1';
export const REMOTE_SCOPES=['message','history','memory'] as const;
export type RemoteContext=Readonly<{owner:string;requestId:string;consentId:string;policyVersion:string;scopes:readonly string[]}>;
export type RemoteExecution=Readonly<{signal:AbortSignal;deadlineAt:number}>;
export type RemoteDispatchPermit=Readonly<object>;
export function checkRemoteExecution(execution?:RemoteExecution){
 if(execution?.signal.aborted)throw execution.signal.reason instanceof ModelProviderError?execution.signal.reason:new ModelProviderError('cancelled');
 if(execution&&performance.now()>=execution.deadlineAt)throw new ModelProviderError('timeout');
}
type Db=Parameters<Parameters<DatabaseService['transaction']>[0]>[0];
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const providers:readonly string[]=REMOTE_PROVIDERS;
const integer=(n:unknown,max=Number.MAX_SAFE_INTEGER):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0&&n<=max;
const cost=(i:number,o:number,ir:string|number,or:string|number)=>(BigInt(i)*BigInt(ir)+BigInt(o)*BigInt(or)+999999n)/1000000n;
function identity(owner:string,provider?:string){if(!uuid.test(owner)||provider!==undefined&&!providers.includes(provider))throw new ModelProviderError('policy_denied');}
function scopes(value:readonly string[]){if(!Array.isArray(value)||!value.length||value.length>3||new Set(value).size!==value.length||value.some(s=>!REMOTE_SCOPES.includes(s as any)))throw new ModelProviderError('policy_denied');return [...value].sort();}

/** PostgreSQL policy/accounting boundary only. No network transport, model or Executor access. */
@Injectable()
export class RemoteAccessService {
 private readonly permits=new WeakMap<RemoteDispatchPermit,{owner:string;id:string;validUntil:number}>();
 constructor(private readonly db:DatabaseService){}
 private async operation<T>(execution:RemoteExecution|undefined,work:(db:Db)=>Promise<T>):Promise<T>{
  checkRemoteExecution(execution);
  return this.db.transaction(async client=>{
   const db=execution?new Proxy(client,{get:(target,key)=>key==='query'?async(...args:any[])=>{
    checkRemoteExecution(execution);
    const remaining=Math.max(1,Math.ceil(execution.deadlineAt-performance.now()));
    await client.query("SELECT set_config('statement_timeout',$1,true)",[String(remaining)]);
    checkRemoteExecution(execution);
    let result;try{result=await (client.query as any)(...args);}catch(error){checkRemoteExecution(execution);if((error as any).code==='57014')throw new ModelProviderError('timeout');throw error;}
    checkRemoteExecution(execution);return result;
   }:Reflect.get(target,key)}):client;
   const result=await work(db);checkRemoteExecution(execution);return result;
  });
 }
 private async audit(db:Db,owner:string,provider:string,action:string,metadata:Record<string,unknown>={},reservation?:string,consent?:string){
  await db.query('INSERT INTO remote_audit_events(owner_id,provider,action,metadata,reservation_id,consent_id) VALUES($1,$2,$3,$4::jsonb,$5,$6)',[owner,provider,action,JSON.stringify(metadata),reservation??null,consent??null]);
 }
 private async lock(db:Db,owner:string,provider:string){
  // One lock order across owners/processes, including dispatch and settlement.
  await db.query("SELECT pg_advisory_xact_lock(hashtextextended('nexus-remote:'||$1,0))",[provider]);
  await db.query('INSERT INTO remote_limits(owner_id,provider) VALUES($1,$2) ON CONFLICT DO NOTHING',[owner,provider]);
  return (await db.query('SELECT * FROM remote_limits WHERE owner_id=$1 AND provider=$2 FOR UPDATE',[owner,provider])).rows[0];
 }
 private async consent(db:Db,owner:string,id:string,provider:string,policy:string,wanted:readonly string[],recipients?:readonly string[]){
  const row=(await db.query('SELECT * FROM remote_consents WHERE owner_id=$1 AND id=$2 FOR UPDATE',[owner,id])).rows[0];
  if(!row||row.provider!==provider||row.policy_version!==policy||row.revoked_at||wanted.some(s=>!row.scopes.includes(s)))throw new ModelProviderError('policy_denied');
  if(recipients&&(!Array.isArray(row.recipients)||row.recipients.length!==recipients.length||recipients.some(r=>!row.recipients.includes(r))))throw new ModelProviderError('policy_denied');
  // A separate statement AFTER the lock: SELECT projections can be evaluated before LockRows waits.
  const checkedAt=performance.now();
  const remaining=(await db.query('SELECT extract(epoch FROM (expires_at-clock_timestamp()))*1000 AS remaining_ms FROM remote_consents WHERE owner_id=$1 AND id=$2',[owner,id])).rows[0];
  if(!remaining||Number(remaining.remaining_ms)<=0)throw new ModelProviderError('policy_denied');
  return {validUntil:checkedAt+Number(remaining.remaining_ms)};
 }
 async grant(owner:string,provider:string,wanted:readonly string[],policy:string,confirmed:boolean,recipients?:readonly string[]){
  identity(owner,provider);const allowed=scopes(wanted);if(policy!==REMOTE_POLICY_VERSION||confirmed!==true)throw new ModelProviderError('policy_denied');
  const targets=recipients??(['groq','bigmodel'].includes(provider)?[provider]:undefined);
  if(provider==='openrouter'&&(!targets||targets.length<2)||targets&&(!targets.includes(provider)||targets.length>5||new Set(targets).size!==targets.length||targets.some(r=>!/^[-a-zA-Z0-9_ /:.]{1,100}$/.test(r))))throw new ModelProviderError('policy_denied');
  return this.db.transaction(async db=>{const args:any[]=[owner,provider,allowed,policy];if(targets)args.push(targets);const row=(await db.query(`INSERT INTO remote_consents(owner_id,provider,scopes,policy_version,expires_at${targets?',recipients':''}) VALUES($1,$2,$3,$4,now()+interval '30 days'${targets?',$5':''}) RETURNING id,provider,scopes,policy_version,expires_at`,args)).rows[0];await this.audit(db,owner,provider,'consent_granted',{scopes:allowed,policyVersion:policy},undefined,row.id);return row;});
 }
 async revoke(owner:string,id:string){
  identity(owner);if(!uuid.test(id))throw new BadRequestException('شناسه رضایت نامعتبر است.');
  return this.db.transaction(async db=>{const row=(await db.query('UPDATE remote_consents SET revoked_at=coalesce(revoked_at,now()) WHERE owner_id=$1 AND id=$2 RETURNING provider',[owner,id])).rows[0];if(!row)throw new NotFoundException('رضایت یافت نشد.');await this.audit(db,owner,row.provider,'consent_revoked',{},undefined,id);return {id,revoked:true};});
 }
 async reserve(model:ModelRegistration,ctx:RemoteContext,request:ModelRequest,execution?:RemoteExecution){
  checkRemoteExecution(execution);
  identity(ctx.owner,model.providerId);const wanted=scopes(ctx.scopes),p=model.remote;
  if(!model.enabled||model.kind!=='remote'||ctx.policyVersion!==REMOTE_POLICY_VERSION||!uuid.test(ctx.requestId)||!uuid.test(ctx.consentId)||!wanted.includes('message')||wanted.includes('memory')&&!model.remoteMemoryAllowed)throw new ModelProviderError('policy_denied');
  // Registry-owned maximum, never a client/model quote. Unknown bounds/prices fail closed.
  if(!p||!/^[-a-zA-Z0-9_.]{1,80}$/.test(p.priceVersion)||![p.inputRate,p.outputRate,p.maxInputTokens,p.maxOutputTokens,p.promptTokenAllowance].every(n=>integer(n,1000000000))||p.maxInputTokens<1||p.maxOutputTokens<1||Buffer.byteLength(request.input,'utf8')+Buffer.byteLength(request.task,'utf8')+p.promptTokenAllowance>p.maxInputTokens)throw new ModelProviderError('budget_exceeded');
  if(request.task==='chat'){
   let c:any;try{c=JSON.parse(request.input)}catch{throw new ModelProviderError('policy_denied');}
   if(modelChatContextSchema.validate(c,{convert:false}).error)throw new ModelProviderError('policy_denied');
   if(c.history?.length&&!wanted.includes('history')||c.memories?.length&&!wanted.includes('memory'))throw new ModelProviderError('policy_denied');
  }
  const free=p.costMode==='zero_price';
  if(['groq','openrouter','bigmodel'].includes(model.providerId)&&!free)throw new ModelProviderError('policy_denied');
  if(p.costMode!==undefined&&!['metered','zero_price'].includes(p.costMode))throw new ModelProviderError('policy_denied');
  const priceUntil=p.priceValidUntil?Date.parse(p.priceValidUntil):NaN;
  if(free&&(!p.zeroPriceVerified||p.inputRate!==0||p.outputRate!==0||!Number.isFinite(priceUntil)||priceUntil<=Date.now()))throw new ModelProviderError('budget_exceeded');
  const maximum=cost(p.maxInputTokens,p.maxOutputTokens,p.inputRate,p.outputRate);if(maximum<=0n&&!free)throw new ModelProviderError('budget_exceeded');
  const digest=memoryDigest(ctx.owner,model.providerId,null,{request,model:model.id,consent:ctx.consentId,policy:ctx.policyVersion,scopes:wanted,pricing:p});
  return this.operation(execution,async db=>{
   const limits=await this.lock(db,ctx.owner,model.providerId);
   const existing=(await db.query('SELECT id,payload_digest FROM remote_reservations WHERE owner_id=$1 AND provider=$2 AND request_id=$3',[ctx.owner,model.providerId,ctx.requestId])).rows[0];
   if(existing){if(existing.payload_digest!==digest)throw new ConflictException('شناسه درخواست قبلاً با محتوای متفاوت استفاده شده است.');return {id:existing.id,created:false};}
   const recipients=free?(p.recipients??[model.providerId]):undefined;
   if(model.providerId==='openrouter'&&(!recipients||recipients.length<2))throw new ModelProviderError('policy_denied');
   await this.consent(db,ctx.owner,ctx.consentId,model.providerId,ctx.policyVersion,wanted,recipients);
   if(free){if(priceUntil<=Date.now())throw new ModelProviderError('budget_exceeded');await this.freeQuota(db,ctx.owner,model.providerId,limits,1);}
   await this.budget(db,ctx.owner,model.providerId,limits,maximum,1);
   const columns=free?',cost_mode,price_valid_until':'',values=free?",'zero_price',$15":'';
   const args:any[]=[ctx.owner,model.providerId,ctx.requestId,ctx.consentId,ctx.policyVersion,model.id,wanted,digest,p.priceVersion,p.inputRate,p.outputRate,p.maxInputTokens,p.maxOutputTokens,maximum.toString()];if(free)args.push(p.priceValidUntil);
   const row=(await db.query(`INSERT INTO remote_reservations(owner_id,provider,request_id,consent_id,policy_version,model,scopes,payload_digest,price_version,input_rate,output_rate,max_input_tokens,max_output_tokens,reserved_micro_usd${columns})
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14${values}) RETURNING id`,args)).rows[0];
   await this.audit(db,ctx.owner,model.providerId,'reserved',{reservedMicroUsd:maximum.toString(),priceVersion:p.priceVersion,policyVersion:ctx.policyVersion},row.id,ctx.consentId);return {id:row.id,created:true};
  });
 }
 private async freeQuota(db:Db,owner:string,provider:string,limits:any,count:number,exclude?:string){
  const shared=(await db.query('SELECT * FROM remote_provider_limits WHERE provider=$1 FOR UPDATE',[provider])).rows[0];
  if(!shared||!integer(limits.minute_requests)||!integer(limits.concurrent_requests))throw new ModelProviderError('budget_exceeded');
  for(const [who,cap] of [[owner,limits],[null,shared]] as const){
   const totals=(await db.query(`SELECT
    count(*) FILTER(WHERE state IN ('reserved','unknown') OR coalesce(dispatched_at,created_at)>clock_timestamp()-interval '1 minute') minute_count,
    count(*) FILTER(WHERE state IN ('reserved','unknown')) concurrent_count,
    count(*) FILTER(WHERE state IN ('reserved','unknown') OR (coalesce(dispatched_at,created_at) AT TIME ZONE 'Asia/Tehran')::date=(clock_timestamp() AT TIME ZONE 'Asia/Tehran')::date) daily_count,
    count(*) FILTER(WHERE state IN ('reserved','unknown') OR date_trunc('month',coalesce(dispatched_at,created_at) AT TIME ZONE 'Asia/Tehran')=date_trunc('month',clock_timestamp() AT TIME ZONE 'Asia/Tehran')) monthly_count
    FROM remote_reservations WHERE provider=$1 AND ($2::uuid IS NULL OR owner_id=$2) AND ($3::uuid IS NULL OR id<>$3) AND state<>'released'`,[provider,who,exclude??null])).rows[0];
   for(const [field,total] of [['minute_requests','minute_count'],['concurrent_requests','concurrent_count'],['daily_requests','daily_count'],['monthly_requests','monthly_count']])if(!integer(cap[field])||cap[field]<=0||BigInt(totals[total])+BigInt(count)>BigInt(cap[field]))throw new ModelProviderError('budget_exceeded');
  }
 }
 private async recheckFree(db:Db,row:any){
  if(row.cost_mode!=='zero_price')return;
  if(!row.price_valid_until||new Date(row.price_valid_until).getTime()<=Date.now())throw new ModelProviderError('budget_exceeded');
  await this.freeQuota(db,row.owner_id,row.provider,await this.lock(db,row.owner_id,row.provider),1,row.id);
 }
 private async budget(db:Db,owner:string,provider:string,limits:any,maximum=0n,count=0){
   const totals=(await db.query(`SELECT
    count(*) FILTER(WHERE state IN ('reserved','unknown') OR (settled_at AT TIME ZONE 'Asia/Tehran')::date=(now() AT TIME ZONE 'Asia/Tehran')::date) AS daily_count,
    count(*) FILTER(WHERE state IN ('reserved','unknown') OR date_trunc('month',settled_at AT TIME ZONE 'Asia/Tehran')=date_trunc('month',now() AT TIME ZONE 'Asia/Tehran')) AS monthly_count,
    coalesce(sum(CASE WHEN state IN ('reserved','unknown') THEN reserved_micro_usd ELSE coalesce(billed_micro_usd,calculated_micro_usd,reserved_micro_usd) END) FILTER(WHERE state IN ('reserved','unknown') OR (settled_at AT TIME ZONE 'Asia/Tehran')::date=(now() AT TIME ZONE 'Asia/Tehran')::date),0) AS daily_cost,
    coalesce(sum(CASE WHEN state IN ('reserved','unknown') THEN reserved_micro_usd ELSE coalesce(billed_micro_usd,calculated_micro_usd,reserved_micro_usd) END) FILTER(WHERE state IN ('reserved','unknown') OR date_trunc('month',settled_at AT TIME ZONE 'Asia/Tehran')=date_trunc('month',now() AT TIME ZONE 'Asia/Tehran')),0) AS monthly_cost
    FROM remote_reservations WHERE owner_id=$1 AND provider=$2 AND state<>'released'`,[owner,provider])).rows[0];
   if(BigInt(totals.daily_count)+BigInt(count)>BigInt(limits.daily_requests)||BigInt(totals.monthly_count)+BigInt(count)>BigInt(limits.monthly_requests)||BigInt(totals.daily_cost)+maximum>BigInt(limits.daily_micro_usd)||BigInt(totals.monthly_cost)+maximum>BigInt(limits.monthly_micro_usd))throw new ModelProviderError('budget_exceeded');
 }
 private async reservation(db:Db,owner:string,id:string){
  const found=(await db.query('SELECT provider FROM remote_reservations WHERE owner_id=$1 AND id=$2',[owner,id])).rows[0];if(!found)throw new NotFoundException('رزرو یافت نشد.');
  await this.lock(db,owner,found.provider);return (await db.query('SELECT * FROM remote_reservations WHERE owner_id=$1 AND id=$2 FOR UPDATE',[owner,id])).rows[0];
 }
 async dispatch(owner:string,id:string,execution?:RemoteExecution):Promise<RemoteDispatchPermit>{
  identity(owner);const validity=await this.operation(execution,async db=>{const row=await this.reservation(db,owner,id);if(row.state!=='reserved')throw new ModelProviderError('policy_denied');await this.recheckFree(db,row);await this.budget(db,owner,row.provider,await this.lock(db,owner,row.provider));await this.consent(db,owner,row.consent_id,row.provider,row.policy_version,row.scopes);
   // Durable uncertainty BEFORE network: a crash cannot make a sent request look unsent.
   await db.query("UPDATE remote_reservations SET state='unknown',dispatched_at=clock_timestamp() WHERE id=$1",[id]);await this.audit(db,owner,row.provider,'dispatch_started',{},id,row.consent_id);
   const consent=await this.consent(db,owner,row.consent_id,row.provider,row.policy_version,row.scopes);
   return {validUntil:Math.min(consent.validUntil,row.cost_mode==='zero_price'?performance.now()+new Date(row.price_valid_until).getTime()-Date.now():Infinity)};
  });
  const permit=Object.freeze({});this.permits.set(permit,{owner,id,validUntil:validity.validUntil});return permit;
 }
 /** Synchronous final gate; no await between consuming this one-use permit and invoking transport. */
 beginInvocation(owner:string,id:string,permit:RemoteDispatchPermit,execution:RemoteExecution){
  const record=this.permits.get(permit);if(!record||record.owner!==owner||record.id!==id)throw new ModelProviderError('policy_denied');
  checkRemoteExecution(execution);if(performance.now()>=record.validUntil)throw new ModelProviderError('policy_denied');this.permits.delete(permit);
 }
 /** Re-lock consent until the synchronous transport start; never hold locks for model generation. */
 async invokeAuthorized<T>(owner:string,id:string,permit:RemoteDispatchPermit,execution:RemoteExecution,invoke:()=>T):Promise<{value:T}>{
  return this.operation(execution,async db=>{
   const row=await this.reservation(db,owner,id);if(row.state!=='unknown'||row.outcome_at)throw new ModelProviderError('policy_denied');
   await this.recheckFree(db,row);
   await this.budget(db,owner,row.provider,await this.lock(db,owner,row.provider));
   await this.consent(db,owner,row.consent_id,row.provider,row.policy_version,row.scopes);
   if(row.cost_mode==='zero_price')await db.query('UPDATE remote_reservations SET dispatched_at=clock_timestamp() WHERE id=$1',[id]);
   this.beginInvocation(owner,id,permit,execution);
   const value=invoke();
   // Attach a rejection handler before commit acknowledgement; the caller still awaits the original promise.
   if(value instanceof Promise)void value.catch(()=>{});
   return {value};
  });
 }
 /** Only the winning, still-unconsumed in-process permit proves transport was never invoked. */
 async releaseBeforeInvocation(owner:string,id:string,permit:RemoteDispatchPermit){
  const record=this.permits.get(permit);if(!record||record.owner!==owner||record.id!==id)throw new ModelProviderError('policy_denied');this.permits.delete(permit);
  return this.db.transaction(async db=>{const row=await this.reservation(db,owner,id);if(row.state!=='unknown'||row.outcome_at)throw new ConflictException('رزرو قابل آزادسازی نیست.');
   await db.query("UPDATE remote_reservations SET state='released',dispatched_at=NULL WHERE id=$1",[id]);await this.audit(db,owner,row.provider,'not_sent_released',{dispatchPrevented:true,previousMarker:row.dispatched_at},id);return {id,released:true};
  });
 }
 async release(owner:string,id:string){
  identity(owner);return this.db.transaction(async db=>{const row=await this.reservation(db,owner,id);if(row.state==='released')return {id,released:true};if(row.state!=='reserved'||row.dispatched_at)throw new ConflictException('نتیجه ارسال نامعلوم است؛ آزادسازی خودکار مجاز نیست.');await db.query("UPDATE remote_reservations SET state='released' WHERE id=$1",[id]);await this.audit(db,owner,row.provider,'not_sent_released',{},id);return {id,released:true};});
 }
 async finish(owner:string,id:string,usage?:ModelUsage,error?:ProviderErrorCode){
  identity(owner);return this.db.transaction(async db=>{const row=await this.reservation(db,owner,id);if(row.state!=='unknown'||row.outcome_at)return;
   const valid=usage&&integer(usage.inputTokens,row.max_input_tokens)&&integer(usage.outputTokens,row.max_output_tokens);
   const calculated=valid?cost(usage.inputTokens,usage.outputTokens,row.input_rate,row.output_rate).toString():null;
   await db.query('UPDATE remote_reservations SET input_tokens=$2,output_tokens=$3,calculated_micro_usd=$4,error_code=$5,outcome_at=now() WHERE id=$1',[id,valid?usage!.inputTokens:null,valid?usage!.outputTokens:null,calculated,error??null]);
   const freeSettled=row.cost_mode==='zero_price'&&valid&&!error;
   if(freeSettled)await db.query("UPDATE remote_reservations SET state='settled',settled_at=clock_timestamp(),settlement_reason='provider_usage_confirmed',evidence_sha256=$2 WHERE id=$1",[id,memoryDigest(owner,row.provider,null,{priceVersion:row.price_version,inputTokens:usage!.inputTokens,outputTokens:usage!.outputTokens})]);
   // Usage is not a paid invoice. Keep the reservation until evidenced local settlement.
   await this.audit(db,owner,row.provider,'outcome_recorded',{state:freeSettled?'settled':'unknown',usage:valid?{inputTokens:usage!.inputTokens,outputTokens:usage!.outputTokens}:null,calculatedMicroUsd:calculated,error:error??null,billedMicroUsd:null},id);
  });
 }
 async settle(owner:string,id:string,evidence:string,reason:string,billed?:number){
  identity(owner);if(!/^[0-9a-f]{64}$/.test(evidence)||!['invoice_confirmed','provider_usage_confirmed','provider_no_charge'].includes(reason)||(reason==='provider_usage_confirmed'?billed!==undefined:!integer(billed))||reason==='provider_no_charge'&&billed!==0)throw new BadRequestException('تسویه به اثرانگشت مدرک، دلیل معتبر و مبلغ صریح نیاز دارد.');
  return this.db.transaction(async db=>{const row=await this.reservation(db,owner,id);if(row.state!=='unknown')throw new ConflictException('رزرو نامعلوم قابل تسویه یافت نشد.');if(reason==='provider_usage_confirmed'&&row.calculated_micro_usd===null)throw new BadRequestException('بدون usage معتبر امکان تأیید هزینه محاسبه‌شده نیست.');await db.query("UPDATE remote_reservations SET state='settled',billed_micro_usd=$2,evidence_sha256=$3,settlement_reason=$4,settled_at=now() WHERE id=$1",[id,billed??null,evidence,reason]);await this.audit(db,owner,row.provider,'settled',{billedMicroUsd:billed===undefined?null:String(billed),calculatedMicroUsd:row.calculated_micro_usd,reservedMicroUsd:row.reserved_micro_usd,evidenceSha256:evidence,reason},id);return {id,state:'settled',billed_micro_usd:billed===undefined?null:String(billed)};});
 }
 async list(owner:string,offset=0,state?:string){identity(owner);if(!integer(offset,1000000000)||state!==undefined&&!['reserved','unknown','released','settled'].includes(state))throw new BadRequestException('فیلتر رزرو نامعتبر است.');return (await this.db.query('SELECT id,provider,request_id,consent_id,policy_version,model,state,reserved_micro_usd,calculated_micro_usd,billed_micro_usd,input_tokens,output_tokens,error_code,created_at,dispatched_at,outcome_at,settled_at,evidence_sha256,settlement_reason FROM remote_reservations WHERE owner_id=$1 AND ($3::text IS NULL OR state=$3) ORDER BY created_at DESC,id LIMIT 100 OFFSET $2',[owner,offset,state??null])).rows;}
 async consents(owner:string){identity(owner);return (await this.db.query('SELECT id,provider,policy_version,scopes,created_at,expires_at,revoked_at FROM remote_consents WHERE owner_id=$1 ORDER BY created_at DESC LIMIT 100',[owner])).rows;}
 async events(owner:string){identity(owner);return (await this.db.query('SELECT id,provider,reservation_id,consent_id,action,metadata,occurred_at FROM remote_audit_events WHERE owner_id=$1 ORDER BY id DESC LIMIT 100',[owner])).rows;}
}
