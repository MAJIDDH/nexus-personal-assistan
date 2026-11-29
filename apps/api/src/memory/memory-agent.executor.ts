import {ForbiddenException,Injectable,UnauthorizedException} from '@nestjs/common';
import {MemoryService} from './memory.service';
import {MEMORY_OPERATIONS,MemoryOperation} from './memory-validation';
const capabilities=Object.freeze([...MEMORY_OPERATIONS,'memory.list','memory.get','conversation.list','conversation.get','memory.context','memory.audit','memory.cancel-approval']);
@Injectable()
export class MemoryAgentExecutor{
 constructor(private readonly memory:MemoryService){}
 authorize(owner:string,capability:string){if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(owner??''))throw new UnauthorizedException('ورود محلی لازم است.');if(!capabilities.includes(capability))throw new ForbiddenException('قابلیت حافظه مجاز نیست.');}
 async prepare(owner:string,operation:MemoryOperation,target:string|null,data:unknown){this.authorize(owner,operation);return this.memory.prepare(owner,operation,target,data);}
 async mutate(owner:string,operation:MemoryOperation,target:string|null,approval:string,data:unknown){this.authorize(owner,operation);return this.memory.mutate(owner,operation,target,approval,data);}
 async cancel(owner:string,id:string){this.authorize(owner,'memory.cancel-approval');return this.memory.cancel(owner,id);}
 async list(owner:string,kind:'memory'|'conversation',limit:number,q='',category?:string){this.authorize(owner,kind+'.list');return this.memory.list(owner,kind,limit,q,category);}
 async get(owner:string,kind:'memory'|'conversation',id:string){this.authorize(owner,kind+'.get');return this.memory.get(owner,kind,id);}
 async audit(owner:string,limit:number){this.authorize(owner,'memory.audit');return this.memory.audit(owner,limit);}
 async context(owner:string,message:string){this.authorize(owner,'memory.context');return this.memory.context(owner,message);}
}
