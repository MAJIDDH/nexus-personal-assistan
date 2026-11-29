import {ForbiddenException,Injectable} from '@nestjs/common';
import {DatabaseService} from '../database/database.service';
import {TasksService,taskOwner,TaskOperation,CreateTaskInput,UpdateTaskInput,TaskStatus,TaskReadFilter} from '../tasks/tasks.service';
import {routeAssistantRequest} from './agent-router';
// Application-owned policy. Neither model output nor the UI registry can extend these scopes.
const capabilities=Object.freeze(['task.list','task.get','task.create','task.update','task.status','task.cancel-approval','task.execution.read'] as const);
export type TaskCapability=typeof capabilities[number];
export type TaskExecutionState='awaiting_approval'|'succeeded'|'cancelled'|'expired';
type ExecutionRecord={operation:TaskOperation;state:TaskExecutionState;at:string|Date};
@Injectable()
export class TaskAgentExecutor{
 constructor(private readonly tasks:TasksService,private readonly database:DatabaseService){}
 authorize(owner:string|undefined,capability:string){taskOwner(owner);if(!(capabilities as readonly string[]).includes(capability))throw new ForbiddenException('این قابلیت برای عامل وظایف مجاز نیست.');}
 /** Planning has no persistence/model access and never interprets an approval claim. */
 plan(text:unknown,mode:'chat'|'commands'='chat'){return routeAssistantRequest(text,{mode});}
 async list(project?:string,status?:string,owner?:string){this.authorize(owner,'task.list');return this.tasks.list(project,status,owner);}
 async read(owner:string,filter:TaskReadFilter,cursor:string|undefined,now:Date,range:{start:number;end:number},strictRange=false){this.authorize(owner,'task.list');return strictRange?this.tasks.read(owner,filter,cursor,now,range,undefined,true):this.tasks.read(owner,filter,cursor,now,range);}
 async dailyCandidates(owner:string,now:Date,range:{start:number;end:number},filter?:'today'){this.authorize(owner,'task.list');return filter?this.tasks.dailyCandidates(owner,now,range,filter):this.tasks.dailyCandidates(owner,now,range);}
 async get(id:string,owner:string){this.authorize(owner,'task.get');return this.tasks.get(id,owner);}
 async prepare(owner:string,operation:TaskOperation,target:string|null,data:unknown){this.authorize(owner,operation);return this.tasks.prepare(owner,operation,target,data);}
 async cancel(owner:string,id:string){this.authorize(owner,'task.cancel-approval');return this.tasks.cancel(owner,id);}
 async create(input:CreateTaskInput,owner?:string,approval?:string){this.authorize(owner,'task.create');return this.tasks.create(input,owner,approval);}
 async update(id:string,input:UpdateTaskInput,owner?:string,approval?:string){this.authorize(owner,'task.update');return this.tasks.update(id,input,owner,approval);}
 async transition(id:string,status:TaskStatus,owner?:string,approval?:string){this.authorize(owner,'task.status');return this.tasks.transition(id,status,owner,approval);}
 /** used_at is committed atomically with the task and audit. No claim about in-flight execution. */
 async status(owner:string){this.authorize(owner,'task.execution.read');
  const {rows}=await this.database.query<ExecutionRecord>(`SELECT operation,
   CASE WHEN used_at IS NOT NULL THEN 'succeeded' WHEN cancelled_at IS NOT NULL THEN 'cancelled'
    WHEN expires_at<=now() THEN 'expired' ELSE 'awaiting_approval' END AS state,
   coalesce(used_at,cancelled_at,created_at) AS at
   FROM task_approvals WHERE owner_id=$1 ORDER BY created_at DESC,id DESC LIMIT 1`,[owner]);
  return {agent:'tasks' as const,capabilities:[...capabilities],latest:rows[0]??null};
 }
}
