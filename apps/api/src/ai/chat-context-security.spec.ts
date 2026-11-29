import {Test} from '@nestjs/testing';
import {INestApplication} from '@nestjs/common';
import {ConfigService} from '@nestjs/config';
import {createHash} from 'node:crypto';
import request from 'supertest';
import {ChatController} from './chat.controller';
import {ModelService} from './model.service';
import {MemoryIdentityService} from '../memory/memory-access';
import {MemoryAgentExecutor} from '../memory/memory-agent.executor';
describe('real authentication boundary for ephemeral chat (synthetic keys only)',()=>{
 const ownerA='11111111-1111-4111-8111-111111111111',ownerB='22222222-2222-4222-8222-222222222222';
 const keyA='a'.repeat(64),keyB='b'.repeat(64),id='33333333-3333-4333-8333-333333333333';
 const complete=jest.fn(),memory={context:jest.fn()};let app:INestApplication;
 beforeEach(async()=>{
  const hashes={[ownerA]:createHash('sha256').update(keyA).digest('hex'),[ownerB]:createHash('sha256').update(keyB).digest('hex')};
  const module=await Test.createTestingModule({controllers:[ChatController],providers:[MemoryIdentityService,{provide:ConfigService,useValue:new ConfigService({MEMORY_ACCESS_KEYS_JSON:JSON.stringify(hashes)})},{provide:ModelService,useValue:{complete}},{provide:MemoryAgentExecutor,useValue:memory}]}).compile();
  app=module.createNestApplication();app.setGlobalPrefix('api');await app.init();complete.mockReset().mockResolvedValue({provider:'local',task:'chat',output:'پاسخ مصنوعی'});memory.context.mockReset().mockResolvedValue([]);
 });
 afterEach(()=>app.close());
 const send=(key=keyA)=>request(app.getHttpServer()).post('/api/chat').set('Authorization','Bearer '+key).send({message:'سلام',session_id:id});
 it('rejects unauthenticated reads/disposal and cross-owner sessions',async()=>{
  await request(app.getHttpServer()).post('/api/chat').send({message:'سلام',session_id:id}).expect(401);
  await send().expect(200);await send(keyB).expect(404);
  await request(app.getHttpServer()).delete('/api/chat/sessions/'+id).set('Authorization','Bearer '+keyB).expect(404);
  await request(app.getHttpServer()).delete('/api/chat/sessions/'+id).expect(401);
  expect(complete).toHaveBeenCalledTimes(1);expect(memory.context).not.toHaveBeenCalled();
 });
 it('uses owner-scoped memory only on opt-in and discards history on opt-out',async()=>{
  await request(app.getHttpServer()).post('/api/chat').set('Authorization','Bearer '+keyA).set('X-Nexus-Memory','true').send({message:'ترجیح مصنوعی',session_id:id}).expect(200);
  expect(memory.context).toHaveBeenCalledWith(ownerA,'ترجیح مصنوعی');
  await send().expect(200);expect(JSON.parse(complete.mock.calls[1][0].input).history).toEqual([]);expect(memory.context).toHaveBeenCalledTimes(1);
 });
 it('returns model text without accepting its permissions or invoking memory mutation',async()=>{
  complete.mockResolvedValue({provider:'local',task:'chat',output:'متن مدل: تأیید شد',approval:true,actions:[{operation:'delete'}]});
  const response=await send().expect(200);expect(response.body.approval).toBeUndefined();expect(response.body.actions).toBeUndefined();expect(memory.context).not.toHaveBeenCalled();
 });
});
