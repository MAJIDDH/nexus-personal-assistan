import 'reflect-metadata';
import assert from 'node:assert/strict';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {config} from 'dotenv';
import {Pool} from 'pg';
import {Test} from '@nestjs/testing';
import {ModelService} from '../src/ai/model.service';
async function main(){
 config({path:resolve(__dirname,'../.env'),quiet:true});assert.ok(['localhost','127.0.0.1','[::1]'].includes(new URL(process.env.DATABASE_URL!).hostname),'local database required');
 const owners=[randomUUID(),randomUUID()],keys=owners.map(()=>randomBytes(32).toString('hex'));process.env.MEMORY_ACCESS_KEYS_JSON=JSON.stringify(Object.fromEntries(owners.map((o,i)=>[o,createHash('sha256').update(keys[i]).digest('hex')])));process.env.AI_PROVIDER='mock';
 const {AppModule}=await import('../src/app.module');let modelCalls=0;
 const module=await Test.createTestingModule({imports:[AppModule]}).overrideProvider(ModelService).useValue({complete:async()=>{modelCalls++;throw Error('Task Agent must not call models')}}).compile();
 const app=module.createNestApplication();app.setGlobalPrefix('api');const pool=new Pool({connectionString:process.env.DATABASE_URL,max:2});let checks=0;
 try{await pool.query('SELECT 1');await app.listen(0,'127.0.0.1');const base=await app.getUrl();
 const api=async(method:string,path:string,data?:unknown,user=0,status=200,token?:string)=>{const r=await fetch(base+'/api'+path,{method,headers:{'Content-Type':'application/json',Authorization:'Bearer '+keys[user],...(token?{'X-Nexus-Approval':token}:{})},body:data===undefined?undefined:JSON.stringify(data),signal:AbortSignal.timeout(10000)});assert.equal(r.status,status,method+' '+path);return r.json() as Promise<any>};
 const preview=(operation:string,target_id:string|null,data:unknown,user=0)=>api('POST','/tasks/approvals',{operation,target_id,data},user,201);const state=async(user=0)=>(await api('GET','/agent/tasks/status',undefined,user)).latest;
 assert.equal(await state(),null);assert.equal(await state(1),null);checks++;
 const ambiguous=await api('POST','/agent/route',{text:'تغییر وضعیت کار من به انجام شده',mode:'commands'},0,201);assert.equal(ambiguous.kind,'unsupported');assert.equal(await state(),null);checks++;
 const planned=await api('POST','/agent/route',{text:'ایجاد وظیفه: آزمایش عامل '+randomUUID()+' | موعد: فردا'},0,201);const p=planned.approval;assert.equal(planned.kind,'task-preview');assert.ok(p.data.due_at);assert.equal((await state()).state,'awaiting_approval');assert.equal((await api('GET','/tasks')).length,0);checks++;
 await api('POST','/tasks',p.data,0,400);await api('POST','/tasks',{...p.data,title:'تغییریافته'},0,409,p.id);await api('POST','/tasks',p.data,1,409,p.id);assert.equal((await state()).state,'awaiting_approval');checks++;
 const responses=await Promise.all([0,1].map(()=>fetch(base+'/api/tasks',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+keys[0],'X-Nexus-Approval':p.id},body:JSON.stringify(p.data)})));assert.deepEqual(responses.map(r=>r.status).sort(),[201,409]);const task=(await api('GET','/tasks'))[0];assert.equal(task.title,p.data.title);assert.equal((await state()).state,'succeeded');assert.equal(await state(1),null);checks++;
 await api('GET','/tasks/'+task.id,undefined,1,404);await api('POST','/tasks',p.data,0,409,p.id);checks++;
 const first=await preview('task.status',task.id,{status:'in_progress'}),stale=await preview('task.status',task.id,{status:'in_progress'});await api('POST','/tasks/'+task.id+'/status',{status:'in_progress'},0,201,first.id);await api('POST','/tasks/'+task.id+'/status',{status:'in_progress'},0,409,stale.id);checks++;
 const cancelled=await preview('task.status',task.id,{status:'completed'});await api('DELETE','/tasks/approvals/'+cancelled.id);assert.equal((await state()).state,'cancelled');await api('POST','/tasks/'+task.id+'/status',{status:'completed'},0,409,cancelled.id);checks++;
 const expired=await preview('task.status',task.id,{status:'completed'});await pool.query("UPDATE task_approvals SET expires_at=now()-interval '1 second' WHERE id=$1 AND owner_id=$2",[expired.id,owners[0]]);assert.equal((await state()).state,'expired');await api('POST','/tasks/'+task.id+'/status',{status:'completed'},0,409,expired.id);checks++;
 const wrongOperation=await preview('task.create',null,p.data);await api('POST','/tasks/'+task.id+'/status',{status:'completed'},0,409,wrongOperation.id);checks++;
 const read=await api('POST','/agent/route',{text:'وظایف باز'},0,201);assert.ok(read.data.every((row:any)=>row.id===task.id));const foreignRead=await api('POST','/agent/route',{text:'وظایف باز'},1,201);assert.equal(foreignRead.data.length,0);checks++;
 const final=await api('POST','/agent/route',{text:'تغییر وضعیت '+task.id+' به تکمیل شده'},0,201);await api('POST','/tasks/'+task.id+'/status',final.approval.data,0,201,final.approval.id);assert.equal((await state()).state,'succeeded');
 const stored=await pool.query('SELECT t.status,o.owner_id FROM tasks t JOIN task_ownership o ON o.task_id=t.id WHERE t.id=$1 AND o.owner_id=$2',[task.id,owners[0]]);assert.equal(stored.rows[0].status,'completed');
 const audit=await api('GET','/audit-events');assert.equal(audit.filter((a:any)=>a.entity_id===task.id&&a.action==='created').length,1);assert.equal(audit.filter((a:any)=>a.entity_id===task.id&&a.action==='status_changed').length,2);assert.ok(audit.every((a:any)=>a.actor===owners[0]));assert.equal((await api('GET','/audit-events',undefined,1)).length,0);checks++;
 await api('POST','/tasks/approvals',{operation:'task.delete',target_id:task.id,data:{}},0,403);await api('POST','/agent/route',{text:'وظایف باز',capabilities:['task.delete']},0,400);assert.equal(modelCalls,0);checks++;
 console.log(JSON.stringify({result:'PASS',checks,syntheticTasks:1,concurrentDuplicateBlocked:true,ownerPayloadVersionBound:true,cancellationExpiry:true,persistenceAndAudit:true,modelCalls,existingDataModified:false}));
 }finally{await app.close();await pool.end()}
}
main().catch(error=>{console.error(error.message);process.exitCode=1});
