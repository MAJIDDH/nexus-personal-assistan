import { BadRequestException, Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import * as Joi from 'joi';
import { MemoryAccessGuard, MemoryRequest } from './memory-access';
import {MemoryAgentExecutor} from './memory-agent.executor';
import { MEMORY_OPERATIONS, MemoryOperation } from './memory-validation';
const previewSchema=Joi.object({operation:Joi.string().valid(...MEMORY_OPERATIONS).required(),target_id:Joi.string().uuid().allow(null),data:Joi.object().required()}).unknown(false).required();
const writeSchema=Joi.object({approval_id:Joi.string().uuid().required(),data:Joi.object().required()}).unknown(false).required();
function parse(schema:Joi.Schema,body:unknown){const result=schema.validate(body,{convert:false});if(result.error)throw new BadRequestException('درخواست یا تأیید حافظه نامعتبر است.');return result.value;}
function limit(value?:string){if(value!==undefined&&!/^\d+$/.test(value))throw new BadRequestException('سقف نتیجه نامعتبر است.');const n=value===undefined?20:Number(value);if(n<1||n>50)throw new BadRequestException('سقف نتیجه باید بین ۱ تا ۵۰ باشد.');return n;}
@Controller('memory')
@UseGuards(MemoryAccessGuard)
export class MemoryController {
 constructor(private readonly memory:MemoryAgentExecutor){}
 @Post('approvals')prepare(@Req()r:MemoryRequest,@Body()body:unknown){const value=parse(previewSchema,body);return this.memory.prepare(r.memoryOwner,value.operation,value.target_id??null,value.data);}
 @Delete('approvals/:id')cancel(@Req()r:MemoryRequest,@Param('id',new ParseUUIDPipe())id:string){return this.memory.cancel(r.memoryOwner,id);}
 @Get('context')context(@Req()r:MemoryRequest,@Query('q')q?:string){if(typeof q!=='string'||!q.trim()||q.length>120)throw new BadRequestException('متن بازیابی باید بین ۱ تا ۱۲۰ نویسه باشد.');return this.memory.context(r.memoryOwner,q);}
 @Get('records')list(@Req()r:MemoryRequest,@Query('limit')n?:string,@Query('q')q?:string,@Query('category')category?:string){if(q!==undefined&&(typeof q!=='string'||q.length>120))throw new BadRequestException('جستجو بیش از حد طولانی است.');return this.memory.list(r.memoryOwner,'memory',limit(n),q,category);}
 @Get('records/:id')get(@Req()r:MemoryRequest,@Param('id',new ParseUUIDPipe())id:string){return this.memory.get(r.memoryOwner,'memory',id);}
 @Post('records')create(@Req()r:MemoryRequest,@Body()body:unknown){return this.write(r,'memory.create',null,body);}
 @Patch('records/:id')update(@Req()r:MemoryRequest,@Param('id',new ParseUUIDPipe())id:string,@Body()body:unknown){return this.write(r,'memory.update',id,body);}
 @Delete('records/:id')remove(@Req()r:MemoryRequest,@Param('id',new ParseUUIDPipe())id:string,@Body()body:unknown){return this.write(r,'memory.delete',id,body);}
 @Get('conversations')conversations(@Req()r:MemoryRequest,@Query('limit')n?:string){return this.memory.list(r.memoryOwner,'conversation',limit(n));}
 @Get('conversations/:id')conversation(@Req()r:MemoryRequest,@Param('id',new ParseUUIDPipe())id:string){return this.memory.get(r.memoryOwner,'conversation',id);}
 @Post('conversations')createConversation(@Req()r:MemoryRequest,@Body()body:unknown){return this.write(r,'conversation.create',null,body);}
 @Patch('conversations/:id')updateConversation(@Req()r:MemoryRequest,@Param('id',new ParseUUIDPipe())id:string,@Body()body:unknown){return this.write(r,'conversation.update',id,body);}
 @Post('conversations/:id/messages')append(@Req()r:MemoryRequest,@Param('id',new ParseUUIDPipe())id:string,@Body()body:unknown){return this.write(r,'conversation.append',id,body);}
 @Delete('conversations/:id')deleteConversation(@Req()r:MemoryRequest,@Param('id',new ParseUUIDPipe())id:string,@Body()body:unknown){return this.write(r,'conversation.delete',id,body);}
 @Get('audit-events')audit(@Req()r:MemoryRequest,@Query('limit')n?:string){return this.memory.audit(r.memoryOwner,limit(n));}
 private write(r:MemoryRequest,operation:MemoryOperation,id:string|null,body:unknown){const value=parse(writeSchema,body);return this.memory.mutate(r.memoryOwner,operation,id,value.approval_id,value.data);}
}
