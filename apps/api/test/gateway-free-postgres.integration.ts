/** Synthetic PostgreSQL only. No dotenv, primary configuration, or online inference. */
import 'reflect-metadata';
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync,readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {Pool} from 'pg';
import {RemoteAccessService} from '../src/ai/remote-access.service';
import {verifyGatewayChat} from './gateway-chat.scenarios';

async function main(){
 const run=randomUUID().replace(/-/g,''),name='nexus-gateway-'+run,volume=name+'-data',network=name+'-net';
 const docker=(a:string[])=>execFileSync('docker',a,{encoding:'utf8',stdio:'pipe'}).trim();
 let container='',pool:Pool|undefined,checks=0,madeVolume=false,madeNetwork=false;
 const pass=(label:string)=>{checks++;console.log('PASS '+label)};
 try{
  docker(['network','create','--label','nexus.gateway-test='+run,network]);madeNetwork=true;
  docker(['volume','create','--label','nexus.gateway-test='+run,volume]);madeVolume=true;
  const password=randomBytes(30).toString('hex');
  container=docker(['run','-d','--pull=never','--name',name,'--label','nexus.gateway-test='+run,'--network',network,'--mount','type=volume,source='+volume+',target=/var/lib/postgresql/data','-p','127.0.0.1::5432','-e','POSTGRES_USER=gateway_test','-e','POSTGRES_PASSWORD='+password,'-e','POSTGRES_DB=gateway_test','postgres:16-alpine']);
  const info=JSON.parse(docker(['inspect',name]))[0];assert.deepEqual(info.Mounts.map((m:any)=>m.Name),[volume]);assert.deepEqual(Object.keys(info.NetworkSettings.Networks),[network]);
  pool=new Pool({host:'127.0.0.1',port:Number(info.NetworkSettings.Ports['5432/tcp'][0].HostPort),user:'gateway_test',password,database:'gateway_test',max:16});const p=pool;
  for(let i=0;;i++){try{await p.query('SELECT 1');break}catch(e){if(i===120)throw e;await new Promise(r=>setTimeout(r,250))}}
  const dir=resolve(__dirname,'../src/database/migrations');
  for(const f of readdirSync(dir).filter(f=>/^(00[1-9]|010)_.*\.sql$/.test(f)).sort())await p.query(readFileSync(resolve(dir,f),'utf8'));
  const owner=randomUUID(),other=randomUUID();
  await p.query("INSERT INTO remote_limits(owner_id,provider,daily_requests,monthly_requests,daily_micro_usd,monthly_micro_usd) VALUES($1,'openai',9,99,100,1000)",[owner]);
  const oldConsent=(await p.query("INSERT INTO remote_consents(owner_id,provider,policy_version,scopes,expires_at) VALUES($1,'openai','remote-v1',ARRAY['message'],clock_timestamp()+interval '1 day') RETURNING id",[owner])).rows[0].id;
  await p.query("INSERT INTO remote_reservations(owner_id,provider,request_id,consent_id,policy_version,model,scopes,payload_digest,price_version,input_rate,output_rate,max_input_tokens,max_output_tokens,reserved_micro_usd,state,dispatched_at) VALUES($1,'openai',$2,$3,'remote-v1','synthetic-old',ARRAY['message'],repeat('a',64),'synthetic-old-v1',1,1,100,100,1,'unknown',clock_timestamp())",[owner,randomUUID(),oldConsent]);
  await p.query("INSERT INTO remote_audit_events(owner_id,provider,action,metadata) VALUES($1,'openai','synthetic_old','{}')",[owner]);
  const historic={consents:(await p.query('SELECT to_jsonb(t) value FROM remote_consents t')).rows,reservations:(await p.query('SELECT to_jsonb(t) value FROM remote_reservations t')).rows,audit:(await p.query('SELECT to_jsonb(t) value FROM remote_audit_events t')).rows};
  const old=(await p.query('SELECT to_jsonb(t) value FROM remote_limits t')).rows;
  const migration=readFileSync(resolve(dir,'011_gateway_free_quotas.sql'),'utf8');
  const client=await p.connect();try{await client.query('BEGIN');await client.query(migration);await assert.rejects(()=>client.query('SELECT 1/0'),(e:any)=>e.code==='22012');await client.query('ROLLBACK')}finally{client.release()}
  assert.equal((await p.query("SELECT to_regclass('remote_provider_limits') name")).rows[0].name,null);pass('migration transaction rollback');
  await p.query(migration);
  const migrated=(await p.query("SELECT to_jsonb(t)-'minute_requests'-'concurrent_requests' value FROM remote_limits t")).rows;assert.deepEqual(migrated,old);pass('migration preserves historical limits');
  assert.deepEqual((await p.query("SELECT to_jsonb(t)-'recipients' value FROM remote_consents t")).rows,historic.consents);assert.deepEqual((await p.query("SELECT to_jsonb(t)-'cost_mode'-'price_valid_until' value FROM remote_reservations t")).rows,historic.reservations);assert.deepEqual((await p.query('SELECT to_jsonb(t) value FROM remote_audit_events t')).rows,historic.audit);pass('historical consent, unknown financial obligation and audit unchanged');
  const db:any={query:(s:string,v?:any[])=>p.query(s,v),transaction:async(fn:any)=>{const c=await p.connect();try{await c.query('BEGIN');const r=await fn(c);await c.query('COMMIT');return r}catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}}};
  const guard=new RemoteAccessService(db);
  const model:any={id:'groq/synthetic',providerId:'groq',adapterId:'groq',kind:'remote',model:'synthetic',enabled:true,contractVersion:1,maxTimeoutMs:1000,maxOutputCharacters:1000,remoteMemoryAllowed:false,remote:{costMode:'zero_price',zeroPriceVerified:true,priceVersion:'synthetic-v1',priceValidUntil:'2099-01-01T00:00:00Z',inputRate:0,outputRate:0,maxInputTokens:1000,maxOutputTokens:100,promptTokenAllowance:100}};
  const consent=await guard.grant(owner,'groq',['message'],'remote-v1',true);
  const ctx=()=>({owner,requestId:randomUUID(),consentId:consent.id,policyVersion:'remote-v1',scopes:['message']});const input={task:'explain',input:'SYNTHETIC_PRIVATE_NEVER_LOG'};
  const denied=(fn:()=>Promise<any>)=>assert.rejects(fn,(e:any)=>['policy_denied','budget_exceeded'].includes(e.code));
  await denied(()=>guard.reserve(model,ctx(),input));pass('zero defaults deny free requests');
  await p.query("INSERT INTO remote_limits(owner_id,provider,daily_requests,monthly_requests,minute_requests,concurrent_requests) VALUES($1,'groq',20,50,10,2) ON CONFLICT(owner_id,provider) DO UPDATE SET daily_requests=20,monthly_requests=50,minute_requests=10,concurrent_requests=2",[owner]);
  await p.query("UPDATE remote_provider_limits SET daily_requests=20,monthly_requests=50,minute_requests=10,concurrent_requests=2 WHERE provider='groq'");
  const same=ctx(),race=await Promise.all(Array.from({length:8},()=>guard.reserve(model,same,input)));assert.equal(race.filter(r=>r.created).length,1);pass('concurrent free idempotency reserves once');
  await assert.rejects(()=>guard.reserve(model,same,{...input,input:'different'}));
  const results=await Promise.allSettled(Array.from({length:6},()=>guard.reserve(model,ctx(),input)));assert.equal(results.filter(r=>r.status==='fulfilled').length,1);pass('atomic concurrent cap');
  const restarted=new RemoteAccessService(db);assert.equal((await restarted.reserve(model,same,input)).created,false);await denied(()=>restarted.reserve(model,ctx(),input));pass('restart preserves idempotency and capacity');
  await denied(()=>guard.reserve(model,{...ctx(),owner:other},input));
  await p.query("UPDATE remote_reservations SET state='released' WHERE provider='groq'");
  for(const change of [{zeroPriceVerified:false},{inputRate:1},{priceValidUntil:'2000-01-01T00:00:00Z'},{priceVersion:''},{costMode:'unknown'}])await denied(()=>guard.reserve({...model,remote:{...model.remote,...change}},ctx(),input));pass('unverified, expired, changed and unknown pricing denied');
  const r=await guard.reserve(model,ctx(),input),permit=await guard.dispatch(owner,r.id);await guard.invokeAuthorized(owner,r.id,permit,{signal:new AbortController().signal,deadlineAt:performance.now()+1000},()=>Promise.resolve('synthetic'));
  await guard.finish(owner,r.id,{inputTokens:10,outputTokens:3});let row=(await guard.list(owner)).find(x=>x.id===r.id)!;assert.equal(row.state,'settled');assert.equal(row.reserved_micro_usd,'0');pass('zero cost valid usage settles without fictional charge');
  const unknown=await guard.reserve(model,ctx(),input);await guard.dispatch(owner,unknown.id);await guard.finish(owner,unknown.id,undefined,'timeout');assert.equal((await restarted.list(owner)).find(x=>x.id===unknown.id)!.state,'unknown');await denied(()=>restarted.dispatch(owner,unknown.id));pass('timeout and crash keep unknown non-replayable');
  await guard.settle(owner,unknown.id,'a'.repeat(64),'provider_no_charge',0);
  await p.query("UPDATE remote_reservations SET created_at=clock_timestamp()-interval '2 minutes',dispatched_at=CASE WHEN dispatched_at IS NOT NULL THEN clock_timestamp()-interval '2 minutes' END WHERE provider='groq'");
  await p.query("UPDATE remote_limits SET minute_requests=1,concurrent_requests=10 WHERE owner_id=$1 AND provider='groq'",[owner]);await p.query("UPDATE remote_provider_limits SET minute_requests=1,concurrent_requests=10 WHERE provider='groq'");
  const m=await guard.reserve(model,ctx(),input);await denied(()=>guard.reserve(model,ctx(),input));await guard.release(owner,m.id);pass('rolling minute cap and definite unsent release');
  await p.query("UPDATE remote_limits SET minute_requests=10 WHERE owner_id=$1 AND provider='groq'",[owner]);await p.query("UPDATE remote_provider_limits SET minute_requests=10 WHERE provider='groq'");
  const expModel={...model,remote:{...model.remote,priceValidUntil:new Date(Date.now()+1500).toISOString()}},expires=await guard.reserve(expModel,ctx(),input),expPermit=await guard.dispatch(owner,expires.id);
  const lock=await p.connect();await lock.query('BEGIN');await lock.query('SELECT id FROM remote_consents WHERE id=$1 FOR UPDATE',[consent.id]);let sent=0;
  const waiting=guard.invokeAuthorized(owner,expires.id,expPermit,{signal:new AbortController().signal,deadlineAt:performance.now()+5000},()=>{sent++;return Promise.resolve('never')});const observed=waiting.then(()=>false,()=>true);
  while(Date.now()<Date.parse(expModel.remote.priceValidUntil))await new Promise(r=>setTimeout(r,20));await lock.query('ROLLBACK');lock.release();assert.equal(await observed,true);assert.equal(sent,0);await guard.releaseBeforeInvocation(owner,expires.id,expPermit);pass('price expiry while waiting consent lock prevents transport');
  await p.query("UPDATE remote_provider_limits SET minute_requests=1 WHERE provider='groq'");await p.query("UPDATE remote_limits SET minute_requests=1 WHERE owner_id=$1 AND provider='groq'",[owner]);
  const delayed=await guard.reserve(model,ctx(),input);await p.query("UPDATE remote_reservations SET created_at=clock_timestamp()-interval '2 minutes' WHERE id=$1",[delayed.id]);const delayedPermit=await guard.dispatch(owner,delayed.id);await guard.invokeAuthorized(owner,delayed.id,delayedPermit,{signal:new AbortController().signal,deadlineAt:performance.now()+1000},()=>Promise.resolve('synthetic'));await guard.finish(owner,delayed.id,{inputTokens:1,outputTokens:1});await denied(()=>guard.reserve(model,ctx(),input));pass('minute quota follows dispatch rather than old reservation timestamp');
  const otherConsent=await guard.grant(other,'groq',['message'],'remote-v1',true),otherContext=()=>({...ctx(),owner:other,consentId:otherConsent.id});
  await p.query("INSERT INTO remote_limits(owner_id,provider,daily_requests,monthly_requests,minute_requests,concurrent_requests) VALUES($1,'groq',100,100,100,100)",[other]);
  await p.query("UPDATE remote_reservations SET created_at=clock_timestamp()-interval '70 days' WHERE provider='groq'");
  await p.query("UPDATE remote_provider_limits SET minute_requests=100,concurrent_requests=100,daily_requests=1 WHERE provider='groq'");await denied(()=>guard.reserve(model,otherContext(),input));pass('provider-wide daily cap counts old reservations dispatched today across owners');
  await p.query("UPDATE remote_provider_limits SET daily_requests=100,monthly_requests=1 WHERE provider='groq'");await denied(()=>guard.reserve(model,otherContext(),input));pass('provider-wide monthly cap uses dispatch period');
  await denied(()=>guard.grant(owner,'openrouter',['message'],'remote-v1',true));
  const routeConsent=await guard.grant(owner,'openrouter',['message'],'remote-v1',true,['openrouter','synthetic-upstream']);
  await p.query("INSERT INTO remote_limits(owner_id,provider,daily_requests,monthly_requests,minute_requests,concurrent_requests) VALUES($1,'openrouter',10,10,10,10)",[owner]);await p.query("UPDATE remote_provider_limits SET daily_requests=10,monthly_requests=10,minute_requests=10,concurrent_requests=10 WHERE provider='openrouter'");
  const routeModel={...model,id:'openrouter/synthetic',providerId:'openrouter',adapterId:'openrouter',remote:{...model.remote,recipients:['openrouter','other-upstream']}};
  await denied(()=>guard.reserve(routeModel,{...ctx(),consentId:routeConsent.id},input));const permitted=await guard.reserve({...routeModel,remote:{...routeModel.remote,recipients:['openrouter','synthetic-upstream']}},{...ctx(),consentId:routeConsent.id},input);await guard.release(owner,permitted.id);pass('aggregator consent binds the exact upstream recipients');
  const bigConsent=await guard.grant(owner,'bigmodel',['message'],'remote-v1',true);await denied(()=>guard.reserve({...model,id:'bigmodel/synthetic',providerId:'bigmodel',adapterId:'bigmodel'},{...ctx(),consentId:bigConsent.id},input));pass('BigModel supported but zero defaults remain closed');
  const metadata=JSON.stringify((await p.query('SELECT metadata FROM remote_audit_events')).rows);assert.ok(!metadata.includes(input.input));pass('audit contains no prompt');
  await verifyGatewayChat(p,guard,owner,other,model,pass);
  console.log(JSON.stringify({result:'PASS',checks,externalCalls:0,primaryDatabaseTouched:false}));
 }finally{
  if(pool)await pool.end();
  if(container){const i=JSON.parse(docker(['inspect',container]))[0];assert.equal(i.Config.Labels['nexus.gateway-test'],run);docker(['rm','-f',container]);}
  if(madeVolume){const i=JSON.parse(docker(['volume','inspect',volume]))[0];assert.equal(i.Labels['nexus.gateway-test'],run);assert.equal(docker(['ps','-aq','--filter','volume='+volume]),'');docker(['volume','rm',volume]);}
  if(madeNetwork){const i=JSON.parse(docker(['network','inspect',network]))[0];assert.equal(i.Labels['nexus.gateway-test'],run);assert.equal(Object.keys(i.Containers||{}).length,0);docker(['network','rm',network]);}
 }
}
main().catch(e=>{console.error(e.message);process.exitCode=1});
