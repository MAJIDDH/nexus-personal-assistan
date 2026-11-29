import {ConfigService} from '@nestjs/config';
import {EventEmitter} from 'node:events';
import {ModelService} from './model.service';
import {MockModelProvider} from './mock-model.provider';
import {ChatController} from './chat.controller';

describe('Intelligent Gateway admission',()=>{
 const model:any={id:'groq/synthetic',providerId:'groq',adapterId:'groq',kind:'remote',model:'synthetic',enabled:true,contractVersion:1,maxTimeoutMs:1000,maxOutputCharacters:1000,remoteMemoryAllowed:false};
 it('selects the exact provider adapter among multiple remote adapters',async()=>{
  const chosen=jest.fn(async()=>({provider:'remote',task:'chat',output:'پاسخ نکسوس'}));
  const other=jest.fn();
  const guard:any={reserve:async()=>({id:'test',created:true}),dispatch:async()=>({}),invokeAuthorized:async(_o:any,_i:any,_p:any,_e:any,invoke:any)=>({value:invoke()}),finish:async()=>{}};
  const service=new ModelService(new ConfigService({AI_PROVIDER:'remote',AI_MODEL:model.id}),new MockModelProvider(),[{kind:'remote',adapterId:'groq',complete:chosen},{kind:'remote',adapterId:'openrouter',complete:other}] as any,guard,[model]);
  expect((await service.complete({task:'chat',input:'{}'},undefined,{} as any)).output).toBe('پاسخ نکسوس');
  expect(chosen).toHaveBeenCalledTimes(1);expect(other).not.toHaveBeenCalled();
 });
 it('binds remote chat authorization to the authenticated owner, not the body',async()=>{
  const complete=jest.fn(async(..._args:any[])=>({provider:'remote',output:'پاسخ',task:'chat'}));
  const controller=new ChatController({complete} as any);
  await controller.chat({message:'سلام',model_id:'groq/synthetic',remote:{request_id:'11111111-1111-4111-8111-111111111111',consent_id:'22222222-2222-4222-8222-222222222222',policy_version:'remote-v1',scopes:['message']}},new EventEmitter() as any,{memoryOwner:'owner-from-auth',headers:{}} as any);
  expect(complete.mock.calls[0][2]).toMatchObject({owner:'owner-from-auth',scopes:['message']});
  expect(complete.mock.calls[0][3]).toMatchObject({modelId:'groq/synthetic',mode:'fast'});
 });
 it('rechecks the server model policy immediately before transport',async()=>{
  const registration={...model,remote:{priceVersion:'v1'}};const complete=jest.fn();
  const guard:any={reserve:async()=>({id:'test',created:true}),dispatch:async()=>{registration.enabled=false;return {}},invokeAuthorized:async(_o:any,_i:any,_p:any,_e:any,invoke:any)=>({value:invoke()}),releaseBeforeInvocation:async()=>{},finish:async()=>{}};
  const service=new ModelService(new ConfigService({AI_PROVIDER:'remote',AI_MODEL:model.id}),new MockModelProvider(),[{kind:'remote',adapterId:'groq',complete}] as any,guard,[registration] as any);
  expect((await service.complete({task:'chat',input:'{}'},undefined,{} as any)).fallback).toBe('policy_denied');expect(complete).not.toHaveBeenCalled();
 });
 it('exposes opt-in benchmark metrics without raw context or secrets',async()=>{
  const service=new ModelService(new ConfigService({AI_PROVIDER:'local'}),new MockModelProvider(),[{kind:'local',complete:async()=>({provider:'local',task:'chat',output:'پاسخ',usage:{inputTokens:10,outputTokens:2}})}]);
  const result=await (service.complete as any)({task:'chat',input:'SYNTHETIC_CONTEXT'},undefined,undefined,{includeMetrics:true});
  expect(result.metrics).toMatchObject({modelId:'ollama/qwen3:1.7b',usage:{inputTokens:10,outputTokens:2}});expect(JSON.stringify(result.metrics)).not.toContain('SYNTHETIC_CONTEXT');
 });
 it('releases a definite no-send preflight failure instead of holding unknown',async()=>{
  const complete=jest.fn();const release=jest.fn(async()=>{}),dispatch=jest.fn(async()=>({}));
  const guard:any={reserve:async()=>({id:'test',created:true}),dispatch,release,finish:async()=>{},invokeAuthorized:async(_o:any,_i:any,_p:any,_e:any,invoke:any)=>({value:invoke()})};
  const provider:any={kind:'remote',adapterId:'groq',complete,prepare:()=>{throw new (require('./model-provider').ModelProviderError)('authentication')}};
  const service=new ModelService(new ConfigService({AI_PROVIDER:'remote',AI_MODEL:model.id}),new MockModelProvider(),[provider],guard,[model]);
  expect((await service.complete({task:'chat',input:'{}'},undefined,{} as any)).fallback).toBe('authentication');expect(release).toHaveBeenCalledTimes(1);expect(dispatch).not.toHaveBeenCalled();expect(complete).not.toHaveBeenCalled();
 });
});
