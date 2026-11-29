import {ConfigService} from '@nestjs/config';
import {MockModelProvider} from './mock-model.provider';
import {ModelService} from './model.service';
import {ModelProvider} from './model-provider';

describe('AI Gateway server policy',()=>{
 const run=(config:Record<string,unknown>,provider:ModelProvider)=>new ModelService(new ConfigService(config),new MockModelProvider(),[provider]);
 it.each(['openai','anthropic','gemini'])('never calls disabled %s even with an injected remote adapter',async id=>{
  const complete=jest.fn(); const result=await run({AI_PROVIDER:'remote',AI_MODEL:id+'/default'},{kind:'remote',complete}).complete({task:'chat',input:'{}'});
  expect(complete).not.toHaveBeenCalled();expect(result.fallback).toBe('unavailable');
 });
 it('rejects an unknown local model before transport',async()=>{
  const complete=jest.fn();expect((await run({AI_PROVIDER:'local',AI_MODEL:'ollama/unknown'},{kind:'local',complete}).complete({task:'explain',input:'text'})).fallback).toBe('unavailable');expect(complete).not.toHaveBeenCalled();
 });
 it('passes a versioned model selection from the server to the adapter',async()=>{
  const complete=jest.fn(async(r:any,o:any)=>{expect(o.contractVersion).toBe(1);expect(o.model).toBe('qwen3:1.7b');expect(o.maxOutputCharacters).toBe(32000);return {provider:'local' as const,task:r.task,output:'پاسخ'};});
  await run({AI_PROVIDER:'local'},{kind:'local',complete}).complete({task:'explain',input:'text'});expect(complete).toHaveBeenCalledTimes(1);
 });
 it('does not let request metadata select a provider or grant approval',async()=>{
  const complete=jest.fn(async(r:any)=>{expect(r).toEqual({task:'explain',input:'text'});return {provider:'local' as const,task:r.task,output:'text'};});
  await run({AI_PROVIDER:'local'},{kind:'local',complete}).complete({task:'explain',input:'text',model:'openai/default',approval:true} as any);
 });
});

import {ModelProviderError} from './model-provider';
import {MODEL_REGISTRY} from './model-registry';
import {OllamaModelProvider} from './ollama-model.provider';
describe('Gateway contract and safe errors',()=>{
 afterEach(()=>jest.restoreAllMocks());
 it('keeps registry and entries immutable',()=>{expect(Object.isFrozen(MODEL_REGISTRY)).toBe(true);for(const model of MODEL_REGISTRY)expect(Object.isFrozen(model)).toBe(true);expect(MODEL_REGISTRY.filter(m=>m.kind==='remote').every(m=>!m.enabled&&!m.remoteMemoryAllowed)).toBe(true)});
 it.each(['authentication','rate_limited','budget_exceeded','policy_denied'] as const)('returns sanitized %s errors',async code=>{
  const service=new ModelService(new ConfigService({AI_PROVIDER:'local'}),new MockModelProvider(),[{kind:'local',async complete(){throw new ModelProviderError(code)}}]);
  expect((await service.complete({task:'explain',input:'text'})).fallback).toBe(code);
 });
 it.each([{contractVersion:2},{model:'unlisted'}])('rejects incompatible Ollama options before network: %j',async options=>{
  const transport=jest.spyOn(globalThis,'fetch').mockRejectedValue(new Error('unexpected'));
  await expect(new OllamaModelProvider().complete({task:'explain',input:'text'},{signal:new AbortController().signal,...options} as any)).rejects.toMatchObject({code:'policy_denied'});expect(transport).not.toHaveBeenCalled();
 });
 it('normalizes malformed Ollama output into invalid_response',async()=>{
  jest.spyOn(globalThis,'fetch').mockResolvedValue(Response.json({wrong:true}));
  const service=new ModelService(new ConfigService({AI_PROVIDER:'local'}),new MockModelProvider(),[new OllamaModelProvider()]);
  expect((await service.complete({task:'explain',input:'text'})).fallback).toBe('invalid_response');
 });
});

import {ChatController} from './chat.controller';
import {EventEmitter} from 'node:events';
describe('Gateway chat memory boundary',()=>{
 it.each([false,true])('uses only server-retrieved memory when opted in: %s',async optedIn=>{
  const complete=jest.fn(async(_request:any)=>({provider:'local',output:'متن',task:'chat'}));
  const context=jest.fn(async(owner:string)=>{expect(owner).toBe('synthetic-owner');return [{id:'synthetic-memory'}]});
  const resolve=jest.fn(()=> 'synthetic-owner');
  const controller=new ChatController({complete} as any,{context} as any,{resolve} as any);
  await controller.chat({message:'سلام'},new EventEmitter() as any,{headers:{authorization:'Bearer synthetic','x-nexus-memory':optedIn?'true':'false'}} as any);
  const input=JSON.parse(complete.mock.calls[0][0].input);expect(input.memories).toEqual(optedIn?[{id:'synthetic-memory'}]:undefined);expect(context).toHaveBeenCalledTimes(optedIn?1:0);expect(resolve).toHaveBeenCalledTimes(optedIn?1:0);
 });
 it('rejects client memory, consent and model overrides before any model call',async()=>{
  const complete=jest.fn();const controller=new ChatController({complete} as any);
  for(const extra of [{memories:[]},{remoteMemoryConsent:true},{model:'openai/default'},{approval:true}])await expect(controller.chat({message:'سلام',...extra},new EventEmitter() as any)).rejects.toMatchObject({status:400});
  expect(complete).not.toHaveBeenCalled();
 });
});
