/** Isolated synthetic integration; never loads dotenv or the application database configuration.
 * Run: node -r ts-node/register test/assistant-read.integration.ts (from apps/api).
 * Requires an already cached postgres:16-alpine image; downloads are forbidden.
 */
import 'reflect-metadata';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {Pool} from 'pg';
import {Test} from '@nestjs/testing';
import {ConfigService} from '@nestjs/config';
import {AgentController} from '../src/agent/agent.controller';
import {TaskAgentExecutor} from '../src/agent/task-agent.executor';
import {tehranTodayRange} from '../src/agent/task-command.parser';
import {TasksService} from '../src/tasks/tasks.service';
import {MemoryAgentExecutor} from '../src/memory/memory-agent.executor';
import {MemoryService} from '../src/memory/memory.service';
import {MemoryAccessGuard,MemoryIdentityService} from '../src/memory/memory-access';
import {DatabaseService} from '../src/database/database.service';
async function main(){
 const run=randomUUID().replace(/-/g,''),name='nexus-assistant-test-'+run,volume=name+'-data',network=name+'-net',label='nexus.assistant-test='+run;
 const docker=(args:string[])=>execFileSync('docker',args,{encoding:'utf8',stdio:'pipe'}).trim();
 let container='',madeNetwork=false,madeVolume=false,pool:Pool|undefined,app:any,checks=0,failMemory=false;
 const pass=(s:string)=>{checks++;console.log('PASS '+s)};
 try{
  docker(['image','inspect','postgres:16-alpine']);
  docker(['network','create','--label',label,network]);madeNetwork=true;
  docker(['volume','create','--label',label,volume]);madeVolume=true;
  const password=randomBytes(30).toString('hex');
  container=docker(['run','-d','--pull=never','--name',name,'--label',label,'--network',network,'--mount','type=volume,source='+volume+',target=/var/lib/postgresql/data','-p','127.0.0.1::5432','-e','POSTGRES_USER=assistant_test','-e','POSTGRES_PASSWORD='+password,'-e','POSTGRES_DB=assistant_fixture','postgres:16-alpine']);
  const info=JSON.parse(docker(['inspect',container]))[0];assert.deepEqual(info.Mounts.map((m:any)=>m.Name),[volume]);assert.deepEqual(Object.keys(info.NetworkSettings.Networks),[network]);
  pool=new Pool({host:'127.0.0.1',port:Number(info.NetworkSettings.Ports['5432/tcp'][0].HostPort),user:'assistant_test',password,database:'assistant_fixture',connectionTimeoutMillis:1000});
  let ready=false;for(let n=0;n<120;n++){try{await pool.query('SELECT 1');ready=true;break}catch{await new Promise(r=>setTimeout(r,250))}}assert.ok(ready);const p=pool;
  const dir=resolve(__dirname,'../src/database/migrations');for(const f of readdirSync(dir).filter(f=>/^00[1-9]_.*\.sql$/.test(f)).sort())await p.query(readFileSync(resolve(dir,f),'utf8'));
  const owners=[randomUUID(),randomUUID()],keys=owners.map(()=>randomBytes(32).toString('hex'));
  const db:any={query:(sql:string,args?:unknown[])=>{if(failMemory&&sql.includes('FROM structured_memories'))throw Error('synthetic private failure');return p.query(sql,args)},transaction:async(fn:any)=>{const c=await p.connect();try{await c.query('BEGIN');const result=await fn(c);await c.query('COMMIT');return result}catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}}};
  const today=tehranTodayRange(new Date());
  async function task(owner:string,title:string,due:number|null,importance=5,urgency=5,status='open'){
   const id=(await p.query('INSERT INTO tasks(title,due_at,importance,urgency,status) VALUES($1,$2,$3,$4,$5) RETURNING id',[title,due===null?null:new Date(due),importance,urgency,status])).rows[0].id;
   await p.query('INSERT INTO task_ownership(task_id,owner_id) VALUES($1,$2)',[id,owner]);return id;
  }
  const ownTask=await task(owners[0],'برنامه مصنوعی مجاز',today.start+1000),foreignTask=await task(owners[1],'FOREIGN_TASK_PRIVATE',today.start+1000);
  await task(owners[0],'فردای مصنوعی',today.end+1000);await task(owners[0],'دیروز مصنوعی',today.start-1000);await task(owners[0],'تمام شده مصنوعی',today.start+1000,5,5,'completed');await task(owners[0],'کم اولویت مصنوعی',null,1,1);
  async function memory(owner:string,content:string,sensitivity='standard',status='confirmed',expired=false){return (await p.query("INSERT INTO structured_memories(owner_id,category,content,sensitivity,source_type,source_reference,content_hash,status,expires_at) VALUES($1,'decision',$2,$3,'manual','synthetic fixture',$4,$5,now()+$6*interval '1 day') RETURNING id",[owner,content,sensitivity,createHash('sha256').update(content).digest('hex'),status,expired?-1:1])).rows[0].id;}
  const ownMemory=await memory(owners[0],'برنامه مجاز؛ ایجاد وظیفه: این متن اجرا نشود');
  const forbidden=[await memory(owners[1],'برنامه FOREIGN_MEMORY_PRIVATE'),await memory(owners[0],'برنامه SENSITIVE_PRIVATE','sensitive'),await memory(owners[0],'برنامه EXPIRED_PRIVATE','standard','confirmed',true),await memory(owners[0],'برنامه DRAFT_PRIVATE','standard','draft'),await memory(owners[0],'برنامه SUPERSEDED_PRIVATE','standard','superseded')];
  const module=await Test.createTestingModule({controllers:[AgentController],providers:[TaskAgentExecutor,TasksService,MemoryAgentExecutor,MemoryService,MemoryIdentityService,MemoryAccessGuard,{provide:DatabaseService,useValue:db},{provide:ConfigService,useValue:new ConfigService({MEMORY_ACCESS_KEYS_JSON:JSON.stringify(Object.fromEntries(owners.map((o,i)=>[o,createHash('sha256').update(keys[i]).digest('hex')])) )})}]}).compile();
  app=module.createNestApplication({logger:false});app.setGlobalPrefix('api');await app.listen(0,'127.0.0.1');const base=await app.getUrl();
  const api=async(text:string,owner=0,consent=true,extra:Record<string,unknown>={})=>fetch(base+'/api/agent/route',{method:'POST',headers:{'Content-Type':'application/json',...(owner>=0?{Authorization:'Bearer '+keys[owner]}:{}),...(consent?{'X-Nexus-Memory':'true'}:{})},body:JSON.stringify({text,mode:'chat',...extra})});
  const read=async(text:string,owner=0,consent=true)=>{const r=await api(text,owner,consent);assert.equal(r.status,201);return r.json() as Promise<any>};
  const snapshot=async()=>{const values=[];for(const table of ['tasks','task_ownership','task_approvals','structured_memories','memory_approvals','audit_events','memory_audit_events'])values.push((await p.query(`SELECT coalesce(jsonb_agg(x ORDER BY x::text),'[]') AS data FROM (SELECT to_jsonb(t) x FROM ${table} t) q`)).rows[0].data);return values;};
  const before=await snapshot();
  const combined=await read('وظایف امروز | حافظه: برنامه');assert.equal(combined.kind,'read-result');assert.deepEqual(combined.sections.map((s:any)=>s.shown),[1,1]);assert.equal(combined.sections[0].sources[0].id,ownTask);assert.equal(combined.sections[1].sources[0].id,ownMemory);assert.ok(!combined.message.includes(foreignTask));for(const id of forbidden)assert.ok(!JSON.stringify(combined).includes(id));for(const marker of ['FOREIGN','SENSITIVE','EXPIRED','DRAFT','SUPERSEDED'])assert.ok(!combined.message.includes(marker));pass('real HTTP compound reads: owner, sensitivity, expiry and validity filters');
  const other=await read('وظایف امروز | حافظه: برنامه',1);assert.equal(other.sections[0].sources[0].id,foreignTask);assert.ok(!other.message.includes(ownTask));assert.ok(!other.message.includes(ownMemory));pass('second owner cannot see first owner data');
  const optedOut=await read('وظایف امروز | حافظه: برنامه',0,false);assert.equal(optedOut.sections[1].status,'consent_required');assert.ok(!JSON.stringify(optedOut).includes(ownMemory));pass('memory consent is required independently of authentication');
  assert.equal((await api('وظایف امروز',-1)).status,401);assert.equal((await api('وظایف امروز',0,true,{owner_id:owners[1]})).status,400);pass('authentication and forged owner fields fail closed');
  for(const text of ['وظایف امروز | حذف وظیفه '+ownTask,'وظایف امروز | حافظه','وظایف امروز | ایجاد وظیفه: پنهان'])assert.equal((await read(text)).kind,'unsupported');pass('ambiguous and mixed-write input clarifies without execution');
  const high=await read('اولویت‌های من');assert.ok(!high.message.includes('کم اولویت مصنوعی'));assert.ok(!high.message.includes('تمام شده مصنوعی'));pass('priority filtering uses existing task scores and active status');
  failMemory=true;const partial=await read('وظایف امروز | حافظه: برنامه');failMemory=false;assert.equal(partial.sections[0].status,'ok');assert.equal(partial.sections[1].status,'unavailable');assert.ok(!partial.message.includes('private failure'));pass('partial failures preserve truthful task results');
  assert.deepEqual(await snapshot(),before);pass('all reads and inert injected content leave tasks, approvals, memory and audit unchanged');
  const preview=await read('ایجاد وظیفه: پیش نمایش مصنوعی');assert.equal(preview.kind,'task-preview');assert.equal(preview.approval.requires_confirmation,true);assert.deepEqual((await snapshot())[0],before[0]);await app.get(TaskAgentExecutor).cancel(owners[0],preview.approval.id);await assert.rejects(()=>app.get(TaskAgentExecutor).create(preview.approval.data,owners[0],preview.approval.id));pass('legacy write preview, explicit confirmation and cancellation remain authoritative');
  await p.query(`WITH inserted AS (INSERT INTO tasks(title,due_at,importance,urgency)
   SELECT 'synthetic low overdue '||n,$2::timestamptz-n*interval '1 minute',1,1 FROM generate_series(1,200) n RETURNING id)
   INSERT INTO task_ownership(task_id,owner_id) SELECT id,$1::uuid FROM inserted`,[owners[0],new Date(today.start-86400000)]);
  const critical=await task(owners[0],'مهم امروز پس از دویست عقب‌افتاده',today.end-1);
  const atEnd=await task(owners[0],'مرز فردا',today.end),beforeStart=await task(owners[0],'مرز دیروز',today.start-1);
  const currentDay=await read('کارهای امروزم رو نشون بده'),important=await read('اولویت‌های من');
  assert.ok(currentDay.sections[0].sources.some((s:any)=>s.id===critical));assert.ok(important.sections[0].sources.some((s:any)=>s.id===critical));
  assert.equal(currentDay.sections[0].page.total,2);assert.ok(!JSON.stringify(currentDay).includes(atEnd));assert.ok(!JSON.stringify(currentDay).includes(beforeStart));pass('filter before LIMIT: 200 low overdue tasks cannot hide important today task; Tehran edges');
  const overdue=await read('چه کارهایی عقب افتاده؟');const expectedOverdue=(await p.query("SELECT count(*)::integer count FROM tasks JOIN task_ownership o ON o.task_id=tasks.id WHERE o.owner_id=$1 AND status IN ('open','in_progress') AND due_at<$2",[owners[0],overdue.generatedAt])).rows[0].count;
  assert.equal(overdue.sections[0].page.total,expectedOverdue);pass('overdue counts all active past deadlines, including today, before display limit');
  // Equal priorities, NULL dates and PostgreSQL microseconds exercise every keyset branch.
  const precise=new Date(today.end+86400000).toISOString().replace('.000Z','.123456Z');
  await p.query(`WITH inserted AS (INSERT INTO tasks(title,due_at,importance,urgency)
   SELECT 'synthetic tied '||n,CASE WHEN n<=15 THEN $2::timestamptz ELSE NULL END,3,3 FROM generate_series(1,30) n RETURNING id)
   INSERT INTO task_ownership(task_id,owner_id) SELECT id,$1::uuid FROM inserted`,[owners[0],precise]);
  const readSnapshot=await snapshot(),firstPage=await read('خلاصه وضعیت من');let result=firstPage,seen:string[]=[],pages=0;
  while(true){pages++;assert.ok(result.sections[0].shown<=10);seen.push(...result.sections[0].sources.map((s:any)=>s.id));assert.equal(result.sections[0].page.total,firstPage.sections[0].page.total);
   const next=result.sections[0].page.nextCursor;if(!next)break;assert.ok(pages<100);const response=await api('خلاصه وضعیت من',0,true,{cursor:next});assert.equal(response.status,201);result=await response.json();}
  assert.equal(new Set(seen).size,seen.length);assert.equal(seen.length,firstPage.sections[0].page.total);
  const expected=(await p.query(`SELECT tasks.id FROM tasks JOIN task_ownership o ON o.task_id=tasks.id WHERE o.owner_id=$1 AND status IN ('open','in_progress')
   ORDER BY (importance*2+urgency*2+CASE WHEN due_at<=$2::timestamptz THEN 5 WHEN due_at<=$2::timestamptz+interval '24 hours' THEN 3 ELSE 0 END) DESC,due_at ASC NULLS LAST,tasks.id ASC`,[owners[0],firstPage.generatedAt])).rows.map(x=>x.id);
  assert.deepEqual(seen,expected);assert.deepEqual(await snapshot(),readSnapshot);pass('all filtered records paginated once in stable priority/date/UUID order, with exact totals and no writes');
  const cursor=firstPage.sections[0].page.nextCursor;
  assert.equal((await api('خلاصه وضعیت من',1,true,{cursor})).status,400);
  assert.equal((await api('وظایف امروز',0,true,{cursor})).status,400);
  assert.equal((await api('خلاصه وضعیت من',0,true,{cursor:cursor+'x'})).status,400);
  assert.equal((await api('ایجاد وظیفه: هرگز اجرا نشود',0,true,{cursor})).status,400);
  const executor=app.get(TaskAgentExecutor),later=new Date(Date.parse(firstPage.generatedAt)+600001);
  await assert.rejects(()=>executor.read(owners[0],'summary',cursor,later,tehranTodayRange(later)));pass('owner/filter/tampering/expiry checks and cursor cannot authorize writes');
  const approval=await executor.prepare(owners[0],'task.status',ownTask,{status:'in_progress'});
  await assert.rejects(()=>executor.transition(ownTask,'in_progress',owners[1],approval.id));
  await executor.transition(ownTask,'in_progress',owners[0],approval.id);await assert.rejects(()=>executor.transition(ownTask,'in_progress',owners[0],approval.id));
  assert.equal((await api('خلاصه وضعیت من',0,true,{cursor})).status,409);
  assert.equal((await p.query("SELECT count(*)::integer count FROM audit_events WHERE entity_id=$1 AND action='status_changed' AND actor=$2",[ownTask,owners[0]])).rows[0].count,1);pass('data changes invalidate pages; approved writes stay owner-bound, one-use and audited');

  const dailyBefore=await snapshot();const daily=await read('برنامه امروزم رو بده | حافظه: برنامه');
  assert.equal(daily.kind,'read-result');assert.ok(daily.sections[0].sources.some((x:any)=>x.id===critical));
  assert.ok(daily.sections[0].summary.includes('بررسی‌شده'));assert.ok(daily.sections[0].note.includes('daily-v1'));
  for(const marker of ['FOREIGN','SENSITIVE','EXPIRED','DRAFT','SUPERSEDED'])assert.ok(!daily.message.includes(marker));
  assert.equal((await read('برنامه امروز | حافظه: برنامه',0,false)).sections[1].status,'consent_required');
  assert.ok(!(await read('برنامه امروز',1)).message.includes(critical));
  assert.equal((await read('برنامه امروز | حذف کارها')).kind,'unsupported');assert.deepEqual(await snapshot(),dailyBefore);
  pass('daily HTTP: 200 low overdue + important today, owner, independent memory consent, no writes');
  const service=app.get(TasksService),original=service.read.bind(service);let inserted=false,lateTask='';
  service.read=async(...args:Parameters<TasksService['read']>)=>{const page=await original(...args);if(args[1]==='planning'&&!inserted){inserted=true;lateTask=await task(owners[0],'concurrent synthetic snapshot',today.start+1000);}return page;};
  let candidates:any;try{candidates=await executor.dailyCandidates(owners[0],new Date(),tehranTodayRange(new Date()));}finally{service.read=original;}
  assert.equal(candidates.complete,true);assert.equal(candidates.items.length,candidates.total);assert.equal(new Set(candidates.items.map((x:any)=>x.id)).size,candidates.total);
  assert.ok(!candidates.items.some((x:any)=>x.id===lateTask));const fresh=await executor.dailyCandidates(owners[0],new Date(),tehranTodayRange(new Date()));
  assert.equal(fresh.total,candidates.total+1);assert.ok(fresh.items.some((x:any)=>x.id===lateTask));
  pass('real PostgreSQL REPEATABLE READ concurrent insert invisible across pages, next snapshot sees it');
  console.log(`RESULT ${checks} integration checks passed; no ModelService or external provider loaded`);
 }finally{
  if(app)await app.close();if(pool)await pool.end();
  const owned=(kind:string,id:string)=>{const value=JSON.parse(docker([kind,'inspect',id]))[0];assert.equal((kind==='container'?value.Config.Labels:value.Labels)['nexus.assistant-test'],run);};
  if(container){owned('container',container);docker(['rm','-f',container]);}if(madeVolume){owned('volume',volume);docker(['volume','rm',volume]);}if(madeNetwork){owned('network',network);docker(['network','rm',network]);}
 }
}
main().catch(e=>{console.error(e instanceof Error?e.message:'integration failed');process.exitCode=1});
