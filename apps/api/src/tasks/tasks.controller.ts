import {TaskAgentExecutor} from '../agent/task-agent.executor';
import {Body,Controller,Delete,Get,Headers,Param,ParseUUIDPipe,Patch,Post,Query,Req,UseGuards,BadRequestException} from '@nestjs/common';
import {MemoryAccessGuard,MemoryRequest} from '../memory/memory-access';
import {TasksService,TaskOperation,CreateTaskInput,UpdateTaskInput} from './tasks.service';
import {parseInput,parseStatus,record} from './task-validation';
@Controller('tasks')
@UseGuards(MemoryAccessGuard)
export class TasksController{
 constructor(private readonly tasks:TaskAgentExecutor){}
 @Get()list(@Req()r:MemoryRequest,@Query('project')project?:string,@Query('status')status?:string){return this.tasks.list(project,status,r.memoryOwner);}
 @Post('approvals')prepare(@Req()r:MemoryRequest,@Body()body:unknown){const v=record(body);if(Object.keys(v).some(k=>!['operation','target_id','data'].includes(k))||typeof v.operation!=='string'||(v.target_id!==undefined&&v.target_id!==null&&typeof v.target_id!=='string'))throw new BadRequestException('پیش‌نمایش نامعتبر است.');return this.tasks.prepare(r.memoryOwner,v.operation as TaskOperation,(v.target_id as string)??null,v.data);}
 @Delete('approvals/:id')cancel(@Req()r:MemoryRequest,@Param('id',new ParseUUIDPipe())id:string){return this.tasks.cancel(r.memoryOwner,id);}
 @Get(':id')get(@Req()r:MemoryRequest,@Param('id',new ParseUUIDPipe())id:string){return this.tasks.get(id,r.memoryOwner);}
 @Post()create(@Req()r:MemoryRequest,@Body()body:unknown,@Headers('x-nexus-approval')approval?:string){return this.tasks.create(parseInput(body,false) as CreateTaskInput,r.memoryOwner,approval);}
 @Patch(':id')update(@Req()r:MemoryRequest,@Param('id',new ParseUUIDPipe())id:string,@Body()body:unknown,@Headers('x-nexus-approval')approval?:string){return this.tasks.update(id,parseInput(body,true) as UpdateTaskInput,r.memoryOwner,approval);}
 @Post(':id/status')transition(@Req()r:MemoryRequest,@Param('id',new ParseUUIDPipe())id:string,@Body()body:unknown,@Headers('x-nexus-approval')approval?:string){return this.tasks.transition(id,parseStatus(body).status,r.memoryOwner,approval);}
}
