import {BadRequestException,ForbiddenException,Injectable} from '@nestjs/common';
import * as Joi from 'joi';
import {TaskAgentExecutor} from './task-agent.executor';
import {MemoryAgentExecutor} from '../memory/memory-agent.executor';
import type {RunScope} from './autonomous-contract';
export type ToolContext=RunScope&{signal:AbortSignal;capabilities:readonly string[];memoryConsent:boolean};
export type ToolDefinition={id:string;version:1;permission:string;timeoutMs:number;costCeiling:0;effect:'read';enabled:boolean;input:Joi.Schema;output:Joi.Schema;execute:(input:any,context:ToolContext)=>Promise<unknown>};
/** Only trusted adapter code may assert that a failed attempt had no effect. Never deserialize this from model/tool text. */
export class ToolNoEffectError extends Error{}
const empty=Joi.object({}).unknown(false).required();
const receipt=Joi.object({source:Joi.string().valid('synthetic:fixture-v1').required(),checked:Joi.number().valid(3).required()}).unknown(false).required();
/** Versioned application-owned contracts. Model/UI fields cannot extend this allowlist. */
export class AutonomousToolRegistry{
 private readonly tools=new Map<string,ToolDefinition>();
 constructor(definitions:readonly ToolDefinition[]){for(const tool of definitions){const key=tool.id+'@'+tool.version;if(this.tools.has(key)||tool.costCeiling!==0||tool.effect!=='read'||tool.timeoutMs<1||tool.timeoutMs>5000)throw Error('Invalid tool definition');this.tools.set(key,Object.freeze({...tool}));}}
 catalog(){return [...this.tools.values()].map(({id,version,permission,timeoutMs,costCeiling,effect,enabled,input,output})=>({id,version,permission,timeoutMs,costCeiling,effect,enabled,input:input.describe(),output:output.describe()}));}
 validate(id:string,version:number,input:unknown,context:ToolContext){const tool=this.tools.get(id+'@'+version);if(!tool||!tool.enabled||!context.capabilities.includes(tool.permission)||tool.id==='memory.context'&&!context.memoryConsent)throw new ForbiddenException('این ابزار در اجرای مصنوعی مجاز نیست؛ تأیید مدل مجوز اجرا نیست.');if(context.signal.aborted)throw new ForbiddenException('اجرای متوقف‌شده مجاز نیست.');const value=tool.input.validate(input,{convert:false});if(value.error)throw new BadRequestException('ورودی ابزار با قرارداد سازگار نیست.');return tool;}
 async execute(id:string,version:number,input:unknown,context:ToolContext){const tool=this.validate(id,version,input,context);const output=await tool.execute(input,context);if(tool.output.validate(output,{convert:false}).error)throw new BadRequestException('نتیجهٔ ابزار تأیید نشد.');return output;}
}
@Injectable()
export class AgentToolRegistry extends AutonomousToolRegistry{
 constructor(tasks:TaskAgentExecutor,memory:MemoryAgentExecutor){super([
  {id:'synthetic.inspect',version:1,permission:'synthetic.read',timeoutMs:1000,costCeiling:0,effect:'read',enabled:true,input:empty,output:receipt,execute:async()=>({source:'synthetic:fixture-v1',checked:3})},
  // Integration seams reuse existing authorization and consent filters. Disabled in Phase 1.
  {id:'task.list',version:1,permission:'task.list',timeoutMs:3000,costCeiling:0,effect:'read',enabled:false,input:empty,output:Joi.array().max(200).required(),execute:(_,c)=>tasks.list(undefined,undefined,c.owner)},
  {id:'memory.context',version:1,permission:'memory.context',timeoutMs:3000,costCeiling:0,effect:'read',enabled:false,input:Joi.object({query:Joi.string().max(200).required()}).unknown(false).required(),output:Joi.object().required(),execute:(input,c)=>memory.context(c.owner,input.query)},
 ]);}
}
