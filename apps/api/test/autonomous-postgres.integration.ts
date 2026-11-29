/** Only self-created, labelled disposable PostgreSQL. Never loads dotenv or primary DATABASE_URL. */
import 'reflect-metadata';
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync,readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {Pool} from 'pg';
import * as Joi from 'joi';
import {DatabaseService} from '../src/database/database.service';
import {PostgresRunStore} from '../src/agent/autonomous-store';
import {AutonomousRunService,SyntheticRunPlanner} from '../src/agent/autonomous-run';
import {AgentToolRegistry,AutonomousToolRegistry,ToolNoEffectError} from '../src/agent/autonomous-tools';
async function main(){
 const token=randomUUID().replace(/-/g,''),name='nexus-autonomy-'+token,network=name+'-net',volume=name+'-data',label='nexus.autonomy-test';
 const docker=(args:string[])=>execFileSync('docker',args,{encoding:'utf8',stdio:'pipe'}).trim();
 let container='',madeNetwork=false,madeVolume=false,pool:Pool|undefined,checks=0;
 const pass=(name:string)=>{checks++;console.log('PASS '+name)};
 try{
  docker(['network','create','--label',label+'='+token,network]);madeNetwork=true;docker(['volume','create','--label',label+'='+token,volume]);madeVolume=true;
  const password=randomBytes(28).toString('hex');
  container=docker(['run','-d','--pull=never','--name',name,'--label',label+'='+token,'--network',network,'--mount','type=volume,source='+volume+',target=/var/lib/postgresql/data','-p','127.0.0.1::5432','-e','POSTGRES_USER=agent_test','-e','POSTGRES_PASSWORD='+password,'-e','POSTGRES_DB=agent_test','postgres:16-alpine']);
  const info=JSON.parse(docker(['inspect',name]))[0];assert.deepEqual(info.Mounts.map((m:any)=>m.Name),[volume]);assert.deepEqual(Object.keys(info.NetworkSettings.Networks),[network]);
  if(!info.NetworkSettings.Ports['5432/tcp']?.[0]?.HostPort)throw Error('Test port not published: '+JSON.stringify({ports:info.NetworkSettings.Ports,bindings:info.HostConfig.PortBindings}));
  pool=new Pool({host:'127.0.0.1',port:Number(info.NetworkSettings.Ports['5432/tcp'][0].HostPort),user:'agent_test',password,database:'agent_test',max:12,connectionTimeoutMillis:3000});const p=pool;
  for(let i=0;;i++){try{await p.query('SELECT 1');break}catch(e){if(i>=120)throw e;await new Promise(r=>setTimeout(r,250))}}
  const db={query:(sql:string,args:unknown[]=[])=>p.query(sql,args),transaction:async(work:any)=>{const client=await p.connect();try{await client.query('BEGIN');const value=await work(client);await client.query('COMMIT');return value}catch(e){await client.query('ROLLBACK');throw e}finally{client.release()}}} as unknown as DatabaseService;
  const store=new PostgresRunStore(db),registry=new AgentToolRegistry({list:()=>{throw Error('real task read forbidden')}} as any,{context:()=>{throw Error('real memory read forbidden')}} as any),service=new AutonomousRunService(store,registry,new SyntheticRunPlanner());
  const scope={owner:randomUUID(),session:randomUUID()},newRun=(owner=randomUUID())=>service.create({...scope,owner},randomUUID(),'هدف مصنوعی بدون اطلاعات شخصی');
  await assert.rejects(()=>service.create(scope,randomUUID(),'مصنوعی'),/migration/);pass('absent schema fails closed without RAM fallback');
  const migrations=resolve(__dirname,'../src/database/migrations');for(const file of readdirSync(migrations).filter(f=>/^0(?:0[1-9]|1[01])_.*\.sql$/.test(f)).sort())await p.query(readFileSync(resolve(migrations,file),'utf8'));
  await p.query(`INSERT INTO tasks(title) VALUES('synthetic legacy preservation')`);const legacy=(await p.query(`SELECT row_to_json(t) AS row FROM tasks t`)).rows;
  const draft=readFileSync(resolve(__dirname,'../../../docs/proposals/012_autonomous_runs.sql'),'utf8');
  await p.query('BEGIN');await p.query(draft);await p.query('ROLLBACK');assert.equal((await p.query(`SELECT to_regclass('agent_runs') AS table`)).rows[0].table,null);pass('proposed additive DDL rolls back cleanly');
  await p.query('BEGIN');await p.query(draft);await p.query('COMMIT');assert.deepEqual((await p.query(`SELECT row_to_json(t) AS row FROM tasks t`)).rows,legacy);pass('001–011 structure plus proposed schema preserves legacy task');
  const request=randomUUID();const duplicates=await Promise.all(Array.from({length:16},()=>service.create(scope,request,'مصنوعی')));assert.equal(new Set(duplicates.map(r=>r.id)).size,1);const run=duplicates[0];assert.equal((await p.query(`SELECT count(*)::int n FROM audit_events WHERE entity_type='agent_run' AND entity_id=$1 AND action='created'`,[run.id])).rows[0].n,1);pass('concurrent create idempotency and one audit');
  await assert.rejects(()=>service.create(scope,request,'تغییر'));await assert.rejects(()=>service.read({...scope,owner:randomUUID()},run.id));await assert.rejects(()=>service.advance({...scope,session:randomUUID()},run.id));pass('payload mismatch, owner and session isolation');
  const base=registry.catalog().find(t=>t.id==='synthetic.inspect')!;let calls=0;
  const testTool={id:base.id,version:1 as const,permission:'synthetic.read',timeoutMs:1000,costCeiling:0 as const,effect:'read' as const,enabled:true,input:Joi.object({}).unknown(false).required(),output:Joi.object({source:Joi.string().valid('synthetic:fixture-v1').required(),checked:Joi.number().valid(3).required()}).unknown(false).required(),execute:async()=>{calls++;return {source:'synthetic:fixture-v1',checked:3}}};
  const counted=new AutonomousToolRegistry([testTool]);
  const worker=()=>new AutonomousRunService(new PostgresRunStore(db),counted,new SyntheticRunPlanner());
  await Promise.all(Array.from({length:12},()=>worker().advance(scope,run.id)));assert.equal(calls,1);let latest=await service.read(scope,run.id);assert.equal(latest.steps,1);pass('multi-worker row locks and lease prevent duplicate dispatch');
  const restarted=worker();await restarted.control(scope,run.id,'resume').catch(()=>{});latest=await restarted.advance(scope,run.id);if(latest.state==='running')latest=await restarted.advance(scope,run.id);assert.equal(latest.state,'succeeded');assert.equal(calls,1);pass('new executor recovers persisted checkpoint without replay');
  const paused=await newRun(),ps={owner:paused.owner,session:paused.session};await service.control(ps,paused.id,'pause');assert.equal((await worker().advance(ps,paused.id)).steps,0);await worker().control(ps,paused.id,'resume');await worker().advance(ps,paused.id);assert.equal((await worker().advance(ps,paused.id)).state,'succeeded');pass('pause, restart, explicit resume and verification');
  const cancelled=await newRun(),cs={owner:cancelled.owner,session:cancelled.session};await service.control(cs,cancelled.id,'cancel');assert.equal((await worker().advance(cs,cancelled.id)).state,'cancelled');await assert.rejects(()=>service.control(cs,cancelled.id,'resume'));pass('cancel terminal state cannot execute/restart');
  const crashed=await newRun(),xs={owner:crashed.owner,session:crashed.session};await store.change(xs,crashed.id,(r,now)=>{r.phase='execute';r.steps=1;r.lease=randomUUID();r.leaseUntil=now-1});assert.equal((await worker().advance(xs,crashed.id)).state,'unknown');await assert.rejects(()=>worker().control(xs,crashed.id,'resume'));pass('crashed dispatch becomes durable unknown; no replay');
  const planning=await newRun(),ls={owner:planning.owner,session:planning.session};await store.change(ls,planning.id,(r,now)=>{r.phase='plan';r.lease=randomUUID();r.leaseUntil=now-1});assert.equal((await worker().advance(ls,planning.id)).observations[0].status,'verified');pass('crashed pre-dispatch planner safely reacquires lease');
  let release!:()=>void,entered!:()=>void;const gate=new Promise<void>(r=>release=r),started=new Promise<void>(r=>entered=r);let lateCalls=0;
  const slowRegistry=new AutonomousToolRegistry([{...testTool,timeoutMs:5000,execute:async()=>{lateCalls++;entered();await gate;return {source:'synthetic:fixture-v1',checked:3}}}]);
  const slow=new AutonomousRunService(store,slowRegistry,new SyntheticRunPlanner()),pending=await newRun(),ss={owner:pending.owner,session:pending.session};const advancing=slow.advance(ss,pending.id);await started;assert.equal((await worker().control(ss,pending.id,'pause')).state,'unknown');release();await advancing;const fenced=await worker().read(ss,pending.id);assert.equal(fenced.state,'unknown');assert.equal(fenced.observations.length,0);assert.equal(lateCalls,1);pass('cross-worker stop fences late tool result');
  const expired=await newRun(),es={owner:expired.owner,session:expired.session};await store.change(es,expired.id,(r,now)=>r.deadline=now-1);assert.equal((await worker().advance(es,expired.id)).state,'failed');pass('global deadline prevents dispatch');
  const timeoutRegistry=new AutonomousToolRegistry([{...testTool,timeoutMs:20,execute:async()=>new Promise(()=>{})}]);const timeoutRun=await newRun(),ts={owner:timeoutRun.owner,session:timeoutRun.session};await new AutonomousRunService(store,timeoutRegistry,new SyntheticRunPlanner()).advance(ts,timeoutRun.id);assert.equal((await worker().read(ts,timeoutRun.id)).state,'unknown');await assert.rejects(()=>worker().control(ts,timeoutRun.id,'resume'));pass('timeout remains unknown across fresh executor; no retry');
  const recovery=await newRun(),vs={owner:recovery.owner,session:recovery.session};await store.change(vs,recovery.id,(r,now)=>{r.phase='execute';r.lease=randomUUID();r.leaseUntil=now-1});assert.equal((await worker().read(vs,recovery.id)).state,'unknown');assert.equal((await store.read(vs,recovery.id)).state,'unknown');pass('UI-style read reconciliation persists crashed unknown');
  const durable=await newRun(),ds={owner:durable.owner,session:durable.session};await service.advance(ds,durable.id);await service.control(ds,durable.id,'pause');const child=JSON.parse(execFileSync(process.execPath,[resolve(__dirname,'helpers/autonomous-restart-child.cjs')],{input:JSON.stringify({connection:{host:'127.0.0.1',port:Number(info.NetworkSettings.Ports['5432/tcp'][0].HostPort),user:'agent_test',password,database:'agent_test',max:1},scope:ds,id:durable.id}),encoding:'utf8',stdio:['pipe','pipe','pipe']}));assert.deepEqual(child,{id:durable.id,state:'succeeded',steps:1,evidenceCount:1});assert.equal((await service.read(ds,durable.id)).state,'succeeded');pass('separate Node process resumes durable checkpoint without duplicate tool');
  const emptyOwner=randomUUID();await Promise.all(Array.from({length:5},()=>newRun(emptyOwner)));await assert.rejects(()=>newRun(emptyOwner));pass('atomic owner unresolved-run quota');
  const rollback=await newRun(),rs={owner:rollback.owner,session:rollback.session};await p.query(`CREATE FUNCTION reject_synthetic_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.entity_type='agent_run' THEN RAISE EXCEPTION 'synthetic audit unavailable'; END IF; RETURN NEW; END $$`);await p.query(`CREATE TRIGGER reject_synthetic_audit BEFORE INSERT ON audit_events FOR EACH ROW EXECUTE FUNCTION reject_synthetic_audit()`);await assert.rejects(()=>store.change(rs,rollback.id,r=>r.state='cancelled'));await p.query(`DROP TRIGGER reject_synthetic_audit ON audit_events`);assert.equal((await service.read(rs,rollback.id)).state,'running');pass('checkpoint rolls back atomically when audit fails');
  const audit=JSON.stringify((await p.query(`SELECT after_data FROM audit_events WHERE entity_type='agent_run'`)).rows);assert.ok(!audit.includes('هدف مصنوعی'));assert.ok(!audit.includes('lease'));assert.ok(!audit.includes('goal'));assert.ok(!audit.includes(password));assert.deepEqual((await p.query(`SELECT row_to_json(t) AS row FROM tasks t`)).rows,legacy);pass('metadata-only audit and untouched legacy records');
  console.log(JSON.stringify({result:'PASS',checks,primaryDatabaseTouched:false,externalCalls:0}));
 }finally{
  if(pool)await pool.end();
  if(container){const i=JSON.parse(docker(['inspect',container]))[0];assert.equal(i.Config.Labels[label],token);docker(['rm','-f',container]);}
  if(madeVolume){const i=JSON.parse(docker(['volume','inspect',volume]))[0];assert.equal(i.Labels[label],token);assert.equal(docker(['ps','-aq','--filter','volume='+volume]),'');docker(['volume','rm',volume]);}
  if(madeNetwork){const i=JSON.parse(docker(['network','inspect',network]))[0];assert.equal(i.Labels[label],token);assert.equal(Object.keys(i.Containers||{}).length,0);docker(['network','rm',network]);}
 }
}
main().catch(e=>{console.error('FAIL isolated autonomous PostgreSQL verification: '+String(e.message).split('\n')[0].replace(/POSTGRES_PASSWORD=\S+/g,'POSTGRES_PASSWORD=[synthetic-redacted]').slice(0,250));process.exitCode=1});
