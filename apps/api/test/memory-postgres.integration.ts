/** Run explicitly against local PostgreSQL; creates synthetic owners and records only. */
import 'reflect-metadata';
import assert from 'node:assert/strict';
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {resolve} from 'node:path';
import {config} from 'dotenv';
import {Pool} from 'pg';
import {Test} from '@nestjs/testing';
import {ModelService} from '../src/ai/model.service';
async function main(){
 config({path:resolve(__dirname,'../.env'),quiet:true});
 const url=process.env.DATABASE_URL??'postgresql://nexus:nexus_local_only@127.0.0.1:5432/nexus_dev';
 assert.ok(['localhost','127.0.0.1','[::1]'].includes(new URL(url).hostname),'Refusing non-local database');process.env.DATABASE_URL=url;process.env.AI_PROVIDER='mock';
 const owners=[randomUUID(),randomUUID()],keys=[randomBytes(32).toString('hex'),randomBytes(32).toString('hex')];
 process.env.MEMORY_ACCESS_KEYS_JSON=JSON.stringify(Object.fromEntries(owners.map((o,i)=>[o,createHash('sha256').update(keys[i]).digest('hex')])));
 const {AppModule}=await import('../src/app.module');let context:any;let calls=0;
 const module=await Test.createTestingModule({imports:[AppModule]}).overrideProvider(ModelService).useValue({complete:async(input:any)=>{calls++;context=JSON.parse(input.input);return{provider:'local',task:'chat',output:'پاسخ مصنوعی'}}}).compile();
 const app=module.createNestApplication();app.setGlobalPrefix('api');await app.listen(0,'127.0.0.1');const base=await app.getUrl(),pool=new Pool({connectionString:url,max:1});
 const api=async(method:string,path:string,data?:unknown,user=0,status?:number,headers:Record<string,string>={})=>{
  const response=await fetch(base+'/api'+path,{method,headers:{'Content-Type':'application/json',...(user>=0?{Authorization:`Bearer ${keys[user]}`}:{ }),...headers},body:data===undefined?undefined:JSON.stringify(data),signal:AbortSignal.timeout(10000)});
  if(status!==undefined)assert.equal(response.status,status,`${method} ${path}: ${await response.clone().text()}`);else assert.ok(response.ok,`${method} ${path}: ${response.status} ${await response.clone().text()}`);return response.json() as Promise<any>;
 };
 const preview=(operation:string,target:string|null,data:unknown,user=0)=>api('POST','/memory/approvals',{operation,target_id:target,data},user);
 const write=async(method:string,path:string,operation:string,target:string|null,data:unknown,user=0)=>{const p=await preview(operation,target,data,user);return api(method,path,{approval_id:p.id,data},user)};
 const data={category:'preference',content:`آزمایش حافظه فارسی ${randomUUID()}`,sensitivity:'standard',status:'confirmed',source_type:'manual',source_reference:'synthetic fixture',retention_days:1};
 const sensitive={...data,content:`حساس مصنوعی ${randomUUID()}`,sensitivity:'sensitive',sensitive_consent:true};let checks=0;
 try{
  await api('GET','/memory/records',undefined,-1,401);await api('POST','/memory/records',{data},0,400);await api('POST','/memory/approvals',{operation:'memory.create',data:{...data,owner_id:owners[1]}},0,400);checks++;
  const p=await preview('memory.create',null,sensitive);assert.equal((await pool.query('SELECT count(*)::int AS n FROM structured_memories WHERE owner_id=$1',[owners[0]])).rows[0].n,0);
  await api('POST','/memory/records',{approval_id:p.id,data:{...sensitive,content:'changed'}},0,409);await api('POST','/memory/records',{approval_id:p.id,data:sensitive},1,409);
  const secret=await api('POST','/memory/records',{approval_id:p.id,data:sensitive});await api('POST','/memory/records',{approval_id:p.id,data:sensitive},0,409);checks++;
  const memory=await write('POST','/memory/records','memory.create',null,data);await api('GET',`/memory/records/${memory.id}`,undefined,1,404);
  await api('POST','/memory/approvals',{operation:'memory.update',target_id:memory.id,data:{...data,version:1}},1,404);checks++;
  const duplicate={...data,content:`  ${data.content}  `},dp=await preview('memory.create',null,duplicate);await api('POST','/memory/records',{approval_id:dp.id,data:duplicate},0,409);checks++;
  const stale=await preview('memory.update',memory.id,{...data,version:1});const updated=await write('PATCH',`/memory/records/${memory.id}`,'memory.update',memory.id,{...data,content:data.content+' اصلاح',version:1});assert.equal(updated.version,2);
  await api('PATCH',`/memory/records/${memory.id}`,{approval_id:stale.id,data:{...data,version:1}},0,409);checks++;
  const history={title:'گفتگوی مصنوعی',sensitivity:'sensitive',sensitive_consent:true,retention_days:1,messages:[{role:'user',content:'متن حساس مصنوعی'},{role:'assistant',content:'پاسخ مصنوعی'}]};const cp=await preview('conversation.create',null,history);
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM memory_messages WHERE owner_id=$1',[owners[0]])).rows[0].n,0);
  const conversation=await api('POST','/memory/conversations',{approval_id:cp.id,data:history});const restored=await api('GET',`/memory/conversations/${conversation.id}`);assert.deepEqual(restored.messages.map((m:any)=>({role:m.role,content:m.content})),history.messages);
  await api('GET',`/memory/conversations/${conversation.id}`,undefined,1,404);checks++;
  const append={version:1,sensitive_consent:true,messages:[{role:'user',content:'ادامهٔ مصنوعی'}]},ap=await preview('conversation.append',conversation.id,append);
  assert.equal((await api('POST',`/memory/conversations/${conversation.id}/messages`,{approval_id:ap.id,data:append})).version,2);await api('POST',`/memory/conversations/${conversation.id}/messages`,{approval_id:ap.id,data:append},0,409);
  const renamed=await write('PATCH',`/memory/conversations/${conversation.id}`,'conversation.update',conversation.id,{title:'اصلاح مصنوعی',sensitivity:'sensitive',sensitive_consent:true,retention_days:1,version:2});assert.equal(renamed.version,3);checks++;
  const sourced={...data,category:'project',sensitivity:'sensitive',sensitive_consent:true,content:'آزمایش حافظه منبع مصنوعی',source_type:'conversation',source_reference:'synthetic conversation',source_conversation_id:conversation.id};
  await api('POST','/memory/approvals',{operation:'memory.create',data:sourced},1,404);const sourcedRecord=await write('POST','/memory/records','memory.create',null,sourced);checks++;
  const other=await write('POST','/memory/records','memory.create',null,{...data,content:'آزمایش حافظه مالک دوم'},1);assert.ok(!(await api('GET','/memory/records')).some((r:any)=>r.id===other.id));checks++;
  await api('POST','/chat',{message:'آزمایش حافظه فارسی'},0,200,{'X-Nexus-Memory':'true'});assert.ok(context.memories.length<=4&&JSON.stringify(context.memories).length<=3200);assert.ok(context.memories.some((r:any)=>r.id===memory.id));assert.ok(!context.memories.some((r:any)=>r.id===secret.id||r.id===other.id));
  await api('POST','/chat',{message:'آزمایش حافظه'},1,200,{'X-Nexus-Memory':'true'});assert.ok(context.memories.every((r:any)=>r.id===other.id));const count=calls;await api('POST','/chat',{message:'آزمایش'},-1,401,{'X-Nexus-Memory':'true'});assert.equal(calls,count);
  await api('POST','/chat',{message:'سلام'},0,200);assert.equal(context.memories,undefined);checks++;
  await pool.query("UPDATE structured_memories SET expires_at=now()-interval '1 second' WHERE owner_id=$1 AND id=$2",[owners[0],memory.id]);assert.ok((await api('GET','/memory/records')).some((r:any)=>r.id===memory.id&&r.expired));await api('POST','/chat',{message:'آزمایش حافظه فارسی'},0,200,{'X-Nexus-Memory':'true'});assert.ok(!context.memories.some((r:any)=>r.id===memory.id));await write('DELETE',`/memory/records/${memory.id}`,'memory.delete',memory.id,{version:2});await write('POST','/memory/records','memory.create',null,{...data,content:data.content+' اصلاح'});checks++;
  await write('DELETE',`/memory/records/${secret.id}`,'memory.delete',secret.id,{version:1});assert.equal((await pool.query('SELECT count(*)::int AS n FROM structured_memories WHERE owner_id=$1 AND id=$2',[owners[0],secret.id])).rows[0].n,0);checks++;
  const blocked=await preview('conversation.delete',conversation.id,{version:3});await api('DELETE',`/memory/conversations/${conversation.id}`,{approval_id:blocked.id,data:{version:3}},0,409);assert.equal((await api('GET',`/memory/records/${sourcedRecord.id}`)).version,1);await write('DELETE',`/memory/records/${sourcedRecord.id}`,'memory.delete',sourcedRecord.id,{version:1});
  await write('DELETE',`/memory/conversations/${conversation.id}`,'conversation.delete',conversation.id,{version:3});assert.equal((await pool.query('SELECT count(*)::int AS n FROM memory_messages WHERE owner_id=$1 AND conversation_id=$2',[owners[0],conversation.id])).rows[0].n,0);await api('GET',`/memory/records/${sourcedRecord.id}`,undefined,0,404);checks++;
  const audit=await api('GET','/memory/audit-events');assert.ok(audit.some((e:any)=>e.action==='created')&&audit.some((e:any)=>e.action==='deleted'));assert.ok(!JSON.stringify(audit).includes(sensitive.content)&&!JSON.stringify(audit).includes(data.content));assert.equal((await api('GET','/memory/audit-events',undefined,1)).length,1);checks++;
  console.log(JSON.stringify({result:'PASS',checks,syntheticOwners:owners,realModelCalls:0,existingUserDataChanged:false,syntheticRecordsRetained:true}));
 }finally{await pool.end();await app.close();}
}
main().catch(error=>{console.error(error.message);process.exitCode=1});
