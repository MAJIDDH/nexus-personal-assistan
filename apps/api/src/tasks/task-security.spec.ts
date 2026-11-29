import {TasksService} from './tasks.service';
import {DatabaseService} from '../database/database.service';
const owner='11111111-1111-4111-8111-111111111111';
const input={title:'مصنوعی',description:'',project_key:'personal' as const,importance:3,urgency:3,due_at:null};
describe('server task authorization',()=>{
 it('fails closed without identity and without a server approval',async()=>{
  const query=jest.fn().mockResolvedValue({rows:[],rowCount:0});const service=new TasksService({query} as unknown as DatabaseService);
  await expect(service.list()).rejects.toThrow();
  await expect((service as any).create(input,owner,undefined)).rejects.toThrow();expect(query).not.toHaveBeenCalled();
 });
 it('scopes lists to the trusted owner',async()=>{
  const query=jest.fn().mockResolvedValue({rows:[],rowCount:0});const service=new TasksService({query} as unknown as DatabaseService);
  await (service as any).list(undefined,'open',owner);expect(query.mock.calls[0][0]).toContain('owner_id');expect(query.mock.calls[0][1]).toContain(owner);
 });
});
