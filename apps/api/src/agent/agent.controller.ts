import {Body,Controller,Get,Post,Req,UseGuards,BadRequestException,Optional,HttpException} from '@nestjs/common';
import {dailyPlanPart} from './daily-planning';
import {readDayRange} from './read-date';
import * as Joi from 'joi';
import {MemoryAccessGuard,MemoryRequest} from '../memory/memory-access';
import {TaskAgentExecutor} from './task-agent.executor';
import {parseTaskReadCommand,tehranTodayRange} from './task-command.parser';
import {MemoryAgentExecutor} from '../memory/memory-agent.executor';
import {assistantReadResult,taskReadPart,memoryReadPart,unavailableRead,HIGH_TASK_PRIORITY,type ReadPart} from './assistant-read';
const schema=Joi.object({text:Joi.string().max(12000).required(),mode:Joi.string().valid('chat','commands').default('chat'),cursor:Joi.string().max(2048)}).unknown(false).required();
@Controller('agent')
@UseGuards(MemoryAccessGuard)
export class AgentController{
 constructor(private readonly tasks:TaskAgentExecutor,@Optional() private readonly memory?:MemoryAgentExecutor){}
 @Get('tasks/status')status(@Req()r:MemoryRequest){return this.tasks.status(r.memoryOwner);}
 @Post('route')async route(@Req()r:MemoryRequest,@Body()body:unknown){
  const parsed=schema.validate(body,{convert:false});if(parsed.error)throw new BadRequestException('فرمان یا زمینه نامعتبر است.');
  const route=this.tasks.plan(parsed.value.text,parsed.value.mode);
  if(parsed.value.cursor&&!(route.kind==='assistant-read'&&route.intent.tasks||route.kind==='task-read'&&!parseTaskReadCommand(route.text)?.details))throw new BadRequestException('صفحه فقط برای خواندن فهرست وظایف مجاز است.');
  if(route.kind==='daily-plan'){
   const now=new Date(),range=route.intent.day?readDayRange(route.intent.day,now):tehranTodayRange(now),parts:ReadPart[]=[];
   try{const data=route.intent.day?await this.tasks.dailyCandidates(r.memoryOwner,now,range,'today'):await this.tasks.dailyCandidates(r.memoryOwner,now,range);parts.push(dailyPlanPart(data,now,range,route.intent));}
   catch(error){if(error instanceof HttpException&&[400,401,403].includes(error.getStatus()))throw error;parts.push(unavailableRead('tasks'));}
   if(route.intent.memoryQuery){
    if(r.headers['x-nexus-memory']!=='true')parts.push(unavailableRead('memory','consent_required'));
    else try{parts.push(this.memory?memoryReadPart(await this.memory.context(r.memoryOwner,route.intent.memoryQuery)):unavailableRead('memory'));}catch(error){if(error instanceof HttpException&&[400,401,403].includes(error.getStatus()))throw error;parts.push(unavailableRead('memory'));}
   }
   return assistantReadResult(parts,now);
  }
  if(route.kind==='assistant-read'){
   const now=new Date(),parts:Array<Promise<ReadPart>>=[];
   const safe=async(kind:'tasks'|'memory',read:()=>Promise<ReadPart>)=>{try{return await read();}catch(error){if(error instanceof HttpException&&[400,401,403,409,410].includes(error.getStatus()))throw error;return unavailableRead(kind);}};
   if(route.intent.tasks)parts.push(safe('tasks',async()=>{
    const range=route.intent.day?readDayRange(route.intent.day,now):tehranTodayRange(now);
    const page=route.intent.day?await this.tasks.read(r.memoryOwner,route.intent.tasks!,parsed.value.cursor,now,range,true):await this.tasks.read(r.memoryOwner,route.intent.tasks!,parsed.value.cursor,now,range);
    return taskReadPart(page,route.intent.tasks!,route.intent.day);
   }));
   if(route.intent.memoryQuery)parts.push(r.headers['x-nexus-memory']!=='true'?Promise.resolve(unavailableRead('memory','consent_required')):safe('memory',async()=>this.memory?memoryReadPart(await this.memory.context(r.memoryOwner,route.intent.memoryQuery!)):unavailableRead('memory')));
   return assistantReadResult(await Promise.all(parts),now);
  }
  if(route.kind==='task-preview'){
   const status=route.plan.url.match(/^\/api\/tasks\/([0-9a-f-]{36})\/status$/i);
   const approval=await this.tasks.prepare(r.memoryOwner,status?'task.status':'task.create',status?.[1]??null,route.plan.body);
   return {kind:'task-preview',agent:'tasks',approval};
  }
  if(route.kind==='task-read'){
   const intent=parseTaskReadCommand(route.text)!;
   if(intent.details)return {kind:'task-result',agent:'tasks',data:[await this.tasks.get(intent.details[1],r.memoryOwner)],details:true,high:false};
   const now=new Date(),filter=intent.high?'high':'open',page=await this.tasks.read(r.memoryOwner,filter,parsed.value.cursor,now,tehranTodayRange(now));
   return {kind:'task-result',agent:'tasks',data:page.items,details:false,high:intent.high,report:assistantReadResult([taskReadPart(page,filter)],now)};
  }
  return route;
 }
}
