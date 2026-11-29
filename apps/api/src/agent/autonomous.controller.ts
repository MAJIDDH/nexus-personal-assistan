import {BadRequestException,Body,Controller,Get,Param,Post,Query,Req,UseGuards} from '@nestjs/common';
import * as Joi from 'joi';
import {MemoryAccessGuard,MemoryRequest} from '../memory/memory-access';
import {AutonomousRunService} from './autonomous-run';
import {AgentToolRegistry} from './autonomous-tools';
import {runView} from './autonomous-contract';
const session=Joi.string().uuid().required();
const createSchema=Joi.object({session_id:session,request_id:Joi.string().uuid().required(),goal:Joi.string().trim().min(1).max(1000).required(),mode:Joi.string().valid('synthetic').required()}).unknown(false).required();
const controlSchema=Joi.object({session_id:session,action:Joi.string().valid('pause','resume','cancel').required()}).unknown(false).required();
const stepSchema=Joi.object({session_id:session}).unknown(false).required();
function parse(schema:Joi.Schema,value:unknown){const result=schema.validate(value,{convert:false});if(result.error)throw new BadRequestException('درخواست اجرای مصنوعی نامعتبر است.');return result.value;}
function validId(id:string){if(Joi.string().uuid().required().validate(id).error)throw new BadRequestException('شناسهٔ اجرا نامعتبر است.');return id;}
@Controller('agent/runs')
@UseGuards(MemoryAccessGuard)
export class AutonomousRunController{
 constructor(private readonly runs:AutonomousRunService,private readonly tools:AgentToolRegistry){}
 @Get('tools')catalog(){return {version:1,mode:'synthetic',tools:this.tools.catalog()};}
 @Post()async create(@Req()req:MemoryRequest,@Body()body:unknown){const b=parse(createSchema,body);return runView(await this.runs.create({owner:req.memoryOwner,session:b.session_id},b.request_id,b.goal));}
 @Get(':id')async read(@Req()req:MemoryRequest,@Param('id')id:string,@Query()query:unknown){const b=parse(stepSchema,query);return runView(await this.runs.read({owner:req.memoryOwner,session:b.session_id},validId(id)));}
 @Post(':id/advance')async advance(@Req()req:MemoryRequest,@Param('id')id:string,@Body()body:unknown){const b=parse(stepSchema,body);return runView(await this.runs.advance({owner:req.memoryOwner,session:b.session_id},validId(id)));}
 @Post(':id/control')async control(@Req()req:MemoryRequest,@Param('id')id:string,@Body()body:unknown){const b=parse(controlSchema,body);return runView(await this.runs.control({owner:req.memoryOwner,session:b.session_id},validId(id),b.action));}
}
