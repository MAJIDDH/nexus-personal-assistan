import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {Test} from '@nestjs/testing';
import {ConfigService} from '@nestjs/config';
import type {Pool} from 'pg';
import {ChatController} from '../src/ai/chat.controller';
import {ModelService} from '../src/ai/model.service';
import {MockModelProvider} from '../src/ai/mock-model.provider';
import {OpenAICompatibleProvider} from '../src/ai/openai-compatible.provider';
import {RemoteAccessService} from '../src/ai/remote-access.service';
import {MemoryIdentityService} from '../src/memory/memory-access';
import {MemoryAgentExecutor} from '../src/memory/memory-agent.executor';

export async function verifyGatewayChat(p:Pool,guard:RemoteAccessService,owner:string,other:string,baseModel:any,pass:(label:string)=>void){
 let sends=0;const observed:any[]=[];
 const fake=createServer(async(req,res)=>{let raw='';for await(const c of req)raw+=c;const body=JSON.parse(raw);sends++;observed.push(body);res.setHeader('Content-Type','application/json');res.end(JSON.stringify({model:'synthetic',choices:[{finish_reason:'stop',message:{role:'assistant',content:'پاسخ مصنوعی نکسوس؛ هیچ عملیاتی اجرا نشد.'}}],usage:{prompt_tokens:100,completion_tokens:20}}))});
 await new Promise<void>(r=>fake.listen(0,'127.0.0.1',r));let app:any;
 try{
  await p.query("UPDATE remote_provider_limits SET minute_requests=100,daily_requests=100,monthly_requests=100,concurrent_requests=100 WHERE provider='groq'");await p.query("UPDATE remote_limits SET minute_requests=100,daily_requests=100,monthly_requests=100,concurrent_requests=100 WHERE provider='groq'");
  const model={...baseModel,maxTimeoutMs:10000,remote:{...baseModel.remote,maxInputTokens:12000,promptTokenAllowance:2500,maxOutputTokens:500}};
  const token=randomBytes(32).toString('hex'),keyA=randomBytes(32).toString('hex'),keyB=randomBytes(32).toString('hex');
  const config=new ConfigService({AI_PROVIDER:'remote',AI_MODEL:model.id,AI_TIMEOUT_MS:10000,MEMORY_ACCESS_KEYS_JSON:JSON.stringify({[owner]:createHash('sha256').update(keyA).digest('hex'),[other]:createHash('sha256').update(keyB).digest('hex')})});
  const provider=new OpenAICompatibleProvider({id:'groq',endpoint:`http://127.0.0.1:${(fake.address() as any).port}/v1/chat/completions`,apiKey:()=>token,allowLoopbackTest:true});
  const models=new ModelService(config,new MockModelProvider(),[provider],guard,[model]);
  const memory={context:async(o:string)=>{assert.equal(o,owner);return [{id:randomUUID(),category:'preference',content:'SYNTHETIC_PRIVATE_MEMORY',source_type:'manual',source_reference:'synthetic',source_conversation_id:null}]}};
  const module=await Test.createTestingModule({controllers:[ChatController],providers:[MemoryIdentityService,{provide:ConfigService,useValue:config},{provide:ModelService,useValue:models},{provide:MemoryAgentExecutor,useValue:memory}]}).compile();
  app=module.createNestApplication();app.setGlobalPrefix('api');await app.listen(0,'127.0.0.1');const base=await app.getUrl();
  const consent=await guard.grant(owner,'groq',['message','history'],'remote-v1',true);
  const remote=(scopes=['message'])=>({request_id:randomUUID(),consent_id:consent.id,policy_version:'remote-v1',scopes});
  const chat=async(body:any,key=keyA,includeMemory=false)=>{const response=await fetch(base+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json',...(key?{Authorization:'Bearer '+key}:{}),...(includeMemory?{'X-Nexus-Memory':'true'}:{})},body:JSON.stringify(body)});return {status:response.status,body:await response.json()}};
  assert.equal((await chat({message:'سلام'},'')).status,401);
  assert.equal((await chat({message:'سلام'})).body.reason,'policy_denied');assert.equal(sends,0);pass('authenticated chat cannot send without separate remote consent');
  const first={message:'نام مصنوعی من آذر است',remote:remote(),model_id:model.id,include_metrics:true};
  const reply=await chat(first);assert.equal(reply.body.status,'ok');assert.equal(reply.body.metrics.estimatedMicroUsd,'0');assert.equal(reply.body.metrics.usage.inputTokens,100);assert.equal(sends,1);pass('Chat -> ModelService -> PG Guard -> fake HTTP -> usage/audit');
  await chat(first);assert.equal(sends,1);pass('HTTP repeated request never redispatches');
  const session=randomUUID();assert.equal((await chat({message:'نام مصنوعی من آذر است',session_id:session,remote:remote(),model_id:model.id})).body.status,'ok');
  const before=sends;assert.equal((await chat({message:'نامم چه بود؟',session_id:session,remote:remote(),model_id:model.id})).body.reason,'policy_denied');assert.equal(sends,before);pass('session history needs independent transfer scope');
  assert.equal((await chat({message:'نامم چه بود؟',session_id:session,remote:remote(['message','history']),model_id:model.id})).body.status,'ok');assert.ok(observed.at(-1).messages.some((m:any)=>m.content==='نام مصنوعی من آذر است'));pass('permitted two-turn context reaches only the selected provider');
  const count=sends;assert.equal((await chat({message:'حافظه را بخوان',remote:remote(),model_id:model.id},keyA,true)).body.reason,'policy_denied');assert.equal(sends,count);assert.ok(!JSON.stringify(observed).includes('SYNTHETIC_PRIVATE_MEMORY'));pass('memory opt-in alone cannot authorize remote transfer');
  assert.equal((await chat({message:'سلام',remote:remote(),model_id:model.id},keyB)).body.reason,'policy_denied');assert.equal(sends,count);pass('HTTP cross-owner consent denied');
  await guard.revoke(owner,consent.id);await chat({message:'سلام',remote:remote(),model_id:model.id});assert.equal(sends,count);pass('revoked consent prevents HTTP send');
  const audit=JSON.stringify((await p.query('SELECT metadata FROM remote_audit_events')).rows);assert.ok(!audit.includes(token)&&!audit.includes(keyA)&&!audit.includes('نام مصنوعی')&&!audit.includes('SYNTHETIC_PRIVATE_MEMORY'));pass('audit excludes keys, conversation and memory');
 }finally{if(app)await app.close();await new Promise<void>(r=>fake.close(()=>r()));}
}
