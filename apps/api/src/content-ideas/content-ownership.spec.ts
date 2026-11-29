import {Test} from '@nestjs/testing';
import request from 'supertest';
import {createHash} from 'node:crypto';
import {ConfigService} from '@nestjs/config';
import {AppModule} from '../app.module';
import {DatabaseService} from '../database/database.service';
import {MemoryIdentityService} from '../memory/memory-access';
import {ContentIdeasService} from './content-ideas.service';

const owner='11111111-1111-4111-8111-111111111111';
const other='22222222-2222-4222-8222-222222222222';
const id='33333333-3333-4333-8333-333333333333';
const key='synthetic-content-key-'.repeat(3);
describe('content ownership P0 (synthetic)',()=>{
 const query=jest.fn(); let app:any;
 beforeAll(async()=>{
  const identity=new MemoryIdentityService({get:()=>JSON.stringify({[owner]:createHash('sha256').update(key).digest('hex')})} as unknown as ConfigService);
  const module=await Test.createTestingModule({imports:[AppModule]}).overrideProvider(DatabaseService).useValue({query,ping:async()=>true}).overrideProvider(MemoryIdentityService).useValue(identity).compile();
  app=module.createNestApplication(); app.setGlobalPrefix('api'); await app.init();
 });
 beforeEach(()=>query.mockReset().mockResolvedValue({rows:[],rowCount:0}));
 afterAll(async()=>app.close());
 it.each([['get',''],['post',''],['patch','/'+id],['post','/'+id+'/submit-for-review']])('denies unauthenticated %s %s before SQL',async(method,path)=>{
  await (request(app.getHttpServer()) as any)[method]('/api/content-ideas'+path).send({}).expect(401);expect(query).not.toHaveBeenCalled();
 });
 it('binds list owner to the credential, ignoring forged owner headers/query',async()=>{
  await request(app.getHttpServer()).get('/api/content-ideas?owner_id='+other).set('Authorization','Bearer '+key).set('X-Owner-Id',other).expect(200);
  expect(query.mock.calls[0][0]).toContain('owner_id');expect(query.mock.calls[0][1]).toContain(owner);expect(query.mock.calls[0][1]).not.toContain(other);
 });
 it.each(['patch','post'])('scopes %s mutation and returns no foreign record',async method=>{
  const path='/api/content-ideas/'+id+(method==='post'?'/submit-for-review':'');
  await (request(app.getHttpServer()) as any)[method](path).set('Authorization','Bearer '+key).send(method==='patch'?{title:'مصنوعی'}:{}).expect(404);
  expect(query.mock.calls[0][0]).toContain('owner_id');expect(query.mock.calls[0][1]).toContain(owner);
 });
 it('rejects owner assignment in payload',async()=>{
  await request(app.getHttpServer()).post('/api/content-ideas').set('Authorization','Bearer '+key).send({title:'مصنوعی',concept:'مصنوعی',owner_id:other}).expect(400);expect(query).not.toHaveBeenCalled();
 });
 it('service refuses missing identity before SQL',async()=>{
  const service=new ContentIdeasService({query} as unknown as DatabaseService);
  await expect(service.list()).rejects.toThrow();expect(query).not.toHaveBeenCalled();
 });
});
