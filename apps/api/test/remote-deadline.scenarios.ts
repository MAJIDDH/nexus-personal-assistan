import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import type {Pool,PoolClient} from 'pg';
import {ConfigService} from '@nestjs/config';
import {RemoteAccessService,RemoteContext} from '../src/ai/remote-access.service';
import {ModelService} from '../src/ai/model.service';
import {MockModelProvider} from '../src/ai/mock-model.provider';
import type {ModelRegistration} from '../src/ai/model-registry';

/** Controlled lock barriers; no timing-only assumptions or primary database connection. */
export async function verifyRemoteDeadlines(p:Pool,access:RemoteAccessService,model:ModelRegistration,owner:string,consentId:string,pass:(name:string)=>void){
 const context=():RemoteContext=>({owner,requestId:randomUUID(),consentId,policyVersion:'remote-v1',scopes:['message']});
 const input={task:'explain',input:'SYNTHETIC_DEADLINE_CANARY'};
 const deferred=()=>{let resolve!:()=>void;const promise=new Promise<void>(r=>resolve=r);return {promise,resolve};};
 const until=async(check:()=>Promise<boolean>,name:string)=>{const start=performance.now();while(!await check()){if(performance.now()-start>6000)throw Error('Barrier timed out: '+name);await new Promise(r=>setTimeout(r,10));}};
 const state=async(id:string)=>(await p.query('SELECT state FROM remote_reservations WHERE owner_id=$1 AND id=$2',[owner,id])).rows[0]?.state;
 const rowLock=async(table:'remote_consents'|'remote_limits',id?:string)=>{const c=await p.connect();await c.query('BEGIN');const pid=(await c.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;await c.query(table==='remote_consents'?'SELECT id FROM remote_consents WHERE id=$1 FOR UPDATE':"SELECT owner_id FROM remote_limits WHERE owner_id=$1 AND provider='openai' FOR UPDATE",[id??owner]);let closed=false;return {client:c,pid,close:async()=>{if(!closed){closed=true;try{await c.query('ROLLBACK')}finally{c.release()}}}};};
 const blocked=async(pid:number)=>until(async()=>Number((await p.query('SELECT count(*) n FROM pg_stat_activity WHERE $1=ANY(pg_blocking_pids(pid))',[pid])).rows[0].n)>0,'backend waiting for row lock');
 const denied=async(pending:Promise<any>)=>assert.rejects(()=>pending,e=>(e as any).code==='policy_denied');
 for(const phase of ['reserve','dispatch'] as const){
  const consent=await access.grant(owner,'openai',['message'],'remote-v1',true),ctx={...context(),consentId:consent.id};
  const reservation=phase==='dispatch'?await access.reserve(model,ctx,input):undefined;
  await p.query("UPDATE remote_consents SET expires_at=clock_timestamp()+interval '2 seconds' WHERE id=$1",[consent.id]);
  const lock=await rowLock('remote_consents',consent.id);const pending=(phase==='reserve'?access.reserve(model,ctx,input):access.dispatch(owner,reservation!.id));const observed=pending.then(()=>({ok:true}),e=>({ok:false,error:e}));
  try{await blocked(lock.pid);assert.equal((await p.query('SELECT expires_at>clock_timestamp() active FROM remote_consents WHERE id=$1',[consent.id])).rows[0].active,true);await until(async()=>(await p.query('SELECT expires_at<=clock_timestamp() expired FROM remote_consents WHERE id=$1',[consent.id])).rows[0].expired,'consent expiry after lock wait');}finally{await lock.close();}
  const result=await observed;assert.equal(result.ok,false,'expired '+phase+' accepted');if('error' in result)assert.equal(result.error.code,'policy_denied');if(reservation){assert.equal(await state(reservation.id),'reserved');await access.release(owner,reservation.id);}pass('post-lock expiry rejected at '+phase);
 }
 // Revocation committed while dispatch waits; the updated row must be revalidated.
 const revoked=await access.grant(owner,'openai',['message'],'remote-v1',true),rctx={...context(),consentId:revoked.id},rr=await access.reserve(model,rctx,input),rlock=await rowLock('remote_consents',revoked.id);
 const revocation=access.revoke(owner,revoked.id);const revocationOutcome=revocation.then(()=>true,e=>{throw e});
 await blocked(rlock.pid);
 const dispatch=access.dispatch(owner,rr.id);const dispatchOutcome=dispatch.then(()=>({ok:true}),e=>({ok:false,error:e}));
 await rlock.close();
 await revocationOutcome;const revokedOutcome=await dispatchOutcome;assert.equal(revokedOutcome.ok,false);await access.release(owner,rr.id);pass('queued revocation wins before dispatch validation');

 for(const stop of ['timeout','cancelled'] as const){
  let calls=0;const adapter:any={kind:'remote',complete:async()=>{calls++;return {provider:'remote',task:input.task,output:'synthetic'}}};
  const config=new ConfigService({AI_PROVIDER:'remote',AI_MODEL:model.id,AI_TIMEOUT_MS:stop==='timeout'?500:3000});
  const reserveDone=deferred();const guarded:any={reserve:async(...args:any[])=>{try{return await (access.reserve as any)(...args)}finally{reserveDone.resolve()}},dispatch:access.dispatch.bind(access),beginInvocation:access.beginInvocation.bind(access),invokeAuthorized:access.invokeAuthorized.bind(access),release:access.release.bind(access),releaseBeforeInvocation:access.releaseBeforeInvocation.bind(access),finish:access.finish.bind(access)};
  const gateway=new ModelService(config,new MockModelProvider(),[adapter],guarded,[model]);const ctx=context(),lock=await rowLock('remote_limits'),caller=new AbortController();let finished=false;
  const pending=gateway.complete(input,caller.signal,ctx).then(r=>{finished=true;return r});
  try{await blocked(lock.pid);if(stop==='cancelled')caller.abort();await until(async()=>finished,'global response before releasing reservation lock');assert.equal((await pending).fallback,stop);assert.equal(calls,0);}finally{await lock.close();}
  await reserveDone.promise;assert.equal((await p.query('SELECT count(*) n FROM remote_reservations WHERE owner_id=$1 AND request_id=$2',[owner,ctx.requestId])).rows[0].n,'0');pass(stop+' includes blocked reservation; zero late dispatch');
 }
 // Force a consent lock only AFTER reserve commits, before ModelService dispatch starts.
 for(const stop of ['timeout','cancelled'] as const){
  let blocker:Awaited<ReturnType<typeof rowLock>>|undefined,reservationId:string|undefined,calls=0;const held=deferred();
  const guarded:any={reserve:async(...args:any[])=>{const r=await (access.reserve as any)(...args);reservationId=r.id;blocker=await rowLock('remote_consents',consentId);held.resolve();return r;},dispatch:access.dispatch.bind(access),beginInvocation:access.beginInvocation.bind(access),invokeAuthorized:access.invokeAuthorized.bind(access),release:access.release.bind(access),releaseBeforeInvocation:access.releaseBeforeInvocation.bind(access),finish:access.finish.bind(access)};
  const gateway=new ModelService(new ConfigService({AI_PROVIDER:'remote',AI_MODEL:model.id,AI_TIMEOUT_MS:stop==='timeout'?500:3000}),new MockModelProvider(),[{kind:'remote',complete:async()=>{calls++;return {provider:'remote',task:input.task,output:'synthetic'}}}],guarded,[model]);
  const caller=new AbortController();let finished=false;const pending=gateway.complete(input,caller.signal,context()).then(r=>{finished=true;return r});await held.promise;
  try{await blocked(blocker!.pid);if(stop==='cancelled')caller.abort();await until(async()=>finished,'global response before dispatch lock release');assert.equal((await pending).fallback,stop);assert.equal(calls,0);}finally{await blocker!.close();}
  await until(async()=>await state(reservationId!)==='released','definite unsent reservation release');assert.equal(calls,0);pass(stop+' during dispatch lock releases unsent budget');
 }
 // Exercise the final pre-invocation gate separately from dispatch's own locks.
 for(const stop of ['timeout','cancelled'] as const){
  let blocker:Awaited<ReturnType<typeof rowLock>>|undefined,reservationId='',calls=0;const held=deferred();
  const guarded:any={reserve:access.reserve.bind(access),dispatch:async(...args:any[])=>{reservationId=args[1];const permit=await (access.dispatch as any)(...args);blocker=await rowLock('remote_consents',consentId);held.resolve();return permit;},invokeAuthorized:access.invokeAuthorized.bind(access),release:access.release.bind(access),releaseBeforeInvocation:access.releaseBeforeInvocation.bind(access),finish:access.finish.bind(access)};
  const gateway=new ModelService(new ConfigService({AI_PROVIDER:'remote',AI_MODEL:model.id,AI_TIMEOUT_MS:stop==='timeout'?500:3000}),new MockModelProvider(),[{kind:'remote',complete:async()=>{calls++;return {provider:'remote',task:input.task,output:'synthetic'}}}],guarded,[model]);const caller=new AbortController();let finished=false;const pending=gateway.complete(input,caller.signal,context()).then(r=>{finished=true;return r});await held.promise;
  try{await blocked(blocker!.pid);if(stop==='cancelled')caller.abort();await until(async()=>finished,'response while final consent gate is blocked');assert.equal((await pending).fallback,stop);assert.equal(calls,0);}finally{await blocker!.close();}
  await until(async()=>await state(reservationId)==='released','final gate prevented invocation release');pass(stop+' during final invocation authorization forbids send');
 }
 // Delay the commit acknowledgement after durable dispatch. Only its unconsumed permit can prove no invocation.
 for(const stop of ['timeout','cancelled'] as const){
  const committed=deferred(),resume=deferred();let reservationId='',calls=0;
  const guarded:any={reserve:access.reserve.bind(access),dispatch:async(...args:any[])=>{reservationId=args[1];const permit=await (access.dispatch as any)(...args);committed.resolve();await resume.promise;return permit;},beginInvocation:access.beginInvocation.bind(access),invokeAuthorized:access.invokeAuthorized.bind(access),release:access.release.bind(access),releaseBeforeInvocation:access.releaseBeforeInvocation.bind(access),finish:access.finish.bind(access)};
  const gateway=new ModelService(new ConfigService({AI_PROVIDER:'remote',AI_MODEL:model.id,AI_TIMEOUT_MS:stop==='timeout'?500:3000}),new MockModelProvider(),[{kind:'remote',complete:async()=>{calls++;return {provider:'remote',task:input.task,output:'synthetic'}}}],guarded,[model]);const caller=new AbortController(),pending=gateway.complete(input,caller.signal,context());await committed.promise;if(stop==='cancelled')caller.abort();assert.equal((await pending).fallback,stop);assert.equal(await state(reservationId),'unknown');assert.equal(calls,0);resume.resolve();await until(async()=>await state(reservationId)==='released','late acknowledged but uninvoked dispatch release');assert.equal(calls,0);pass(stop+' after commit acknowledgement delay cannot invoke provider');
 }
 // Consent revoked after durable dispatch but before transport must still stop the callback.
 {
  const lateConsent=await access.grant(owner,'openai',['message'],'remote-v1',true),committed=deferred(),resume=deferred();let reservationId='',calls=0;
  const guarded:any={reserve:access.reserve.bind(access),dispatch:async(...args:any[])=>{reservationId=args[1];const permit=await (access.dispatch as any)(...args);committed.resolve();await resume.promise;return permit;},beginInvocation:access.beginInvocation.bind(access),invokeAuthorized:access.invokeAuthorized.bind(access),release:access.release.bind(access),releaseBeforeInvocation:access.releaseBeforeInvocation.bind(access),finish:access.finish.bind(access)};
  const gateway=new ModelService(new ConfigService({AI_PROVIDER:'remote',AI_MODEL:model.id,AI_TIMEOUT_MS:3000}),new MockModelProvider(),[{kind:'remote',complete:async()=>{calls++;return {provider:'remote',task:input.task,output:'synthetic'}}}],guarded,[model]);const pending=gateway.complete(input,undefined,{...context(),consentId:lateConsent.id});await committed.promise;await access.revoke(owner,lateConsent.id);resume.resolve();assert.equal((await pending).fallback,'policy_denied');assert.equal(calls,0);await until(async()=>await state(reservationId)==='released','revoked permit released before invocation');pass('consent revoked after dispatch commit forbids provider invocation');
 }
 // A forged or consumed permit cannot release a potentially sent request.
 const reserved=await access.reserve(model,context(),input),permit=await access.dispatch(owner,reserved.id);await denied(access.releaseBeforeInvocation(owner,reserved.id,{}));access.beginInvocation(owner,reserved.id,permit,{signal:new AbortController().signal,deadlineAt:performance.now()+1000});await denied(access.releaseBeforeInvocation(owner,reserved.id,permit));assert.equal(await state(reserved.id),'unknown');pass('one-use dispatch permit preserves unknown after invocation/crash');
}
