import {TaskAgentExecutor} from './task-agent.executor';
import {TasksService} from '../tasks/tasks.service';
import {DatabaseService} from '../database/database.service';
const owner='11111111-1111-4111-8111-111111111111';
const id='22222222-2222-4222-8222-222222222222';
describe('Task Agent capability boundary',()=>{
 const tasks={list:jest.fn(),get:jest.fn(),prepare:jest.fn(),cancel:jest.fn(),create:jest.fn(),update:jest.fn(),transition:jest.fn()};const query=jest.fn();
 let agent:TaskAgentExecutor;
 beforeEach(()=>{jest.clearAllMocks();agent=new TaskAgentExecutor(tasks as unknown as TasksService,{query} as unknown as DatabaseService)});
 it('separates deterministic planning from validation and never invokes persistence while planning',()=>{expect(agent.plan('ایجاد وظیفه: آزمایش فارسی','commands').kind).toBe('task-preview');expect(agent.plan('تغییر وضعیت کار من به انجام شده','commands').kind).toBe('unsupported');expect(agent.plan('تأیید','commands').kind).toBe('unsupported');for(const fn of Object.values(tasks))expect(fn).not.toHaveBeenCalled();expect(query).not.toHaveBeenCalled()});
 it('denies unknown and inherited capability names, and missing identity before service access',async()=>{for(const cap of ['task.delete','constructor','toString','publishing.schedule'])expect(()=>agent.authorize(owner,cap)).toThrow();expect(()=>agent.authorize('', 'task.list')).toThrow();expect(()=>agent.authorize(owner,'task.list')).not.toThrow();expect(query).not.toHaveBeenCalled()});
 it('delegates previews and execution with exact owner, payload and token without parallel approval logic',async()=>{const data={title:'آزمایشی'};await agent.prepare(owner,'task.create',null,data);expect(tasks.prepare).toHaveBeenCalledWith(owner,'task.create',null,data);await agent.create(data as any,owner,id);expect(tasks.create).toHaveBeenCalledWith(data,owner,id);await agent.transition(id,'completed',owner,id);expect(tasks.transition).toHaveBeenCalledWith(id,'completed',owner,id);await agent.cancel(owner,id);expect(tasks.cancel).toHaveBeenCalledWith(owner,id)});
 it('rejects unlisted preview operations without issuing approval',async()=>{await expect(agent.prepare(owner,'task.delete' as any,id,{})).rejects.toThrow();expect(tasks.prepare).not.toHaveBeenCalled()});
 it('reports only committed owner-scoped approval state without exposing tokens/payloads or fabricating running state',async()=>{query.mockResolvedValue({rows:[{operation:'task.create',state:'succeeded',at:'2026-10-30T00:00:00Z'}]});const result=await agent.status(owner);expect(query.mock.calls[0][1]).toEqual([owner]);expect(query.mock.calls[0][0]).toContain('owner_id=$1');expect(query.mock.calls[0][0]).toContain('used_at IS NOT NULL');expect(result.latest.state).toBe('succeeded');expect(JSON.stringify(result)).not.toContain(id);expect(result.capabilities).toContain('task.status')});
 it('does not turn database failure into idle/success and does not fabricate executions when empty',async()=>{query.mockResolvedValueOnce({rows:[]});expect((await agent.status(owner)).latest).toBeNull();query.mockRejectedValueOnce(Error('offline'));await expect(agent.status(owner)).rejects.toThrow('offline')});
});
