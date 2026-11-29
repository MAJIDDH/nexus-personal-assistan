import {BadRequestException,Body,Controller,Delete,ForbiddenException,Get,Param,ParseUUIDPipe,Post,Query,Req,UseGuards} from '@nestjs/common';
import * as Joi from 'joi';
import {MemoryAccessGuard,MemoryRequest} from '../memory/memory-access';
import {ModelProviderError} from './model-provider';
import {REMOTE_POLICY_VERSION,REMOTE_SCOPES,RemoteAccessService} from './remote-access.service';
import {REMOTE_PROVIDERS} from './model-registry';
function parse(schema:Joi.ObjectSchema,body:unknown){const result=schema.unknown(false).required().validate(body,{convert:false});if(result.error)throw new BadRequestException('درخواست رضایت یا تسویه نامعتبر است.');return result.value;}
const confirmation=Joi.boolean().valid(true).required();
@Controller('ai/remote')
@UseGuards(MemoryAccessGuard)
export class RemoteAccessController {
 constructor(private readonly remote:RemoteAccessService){}
 private safe<T>(value:Promise<T>){return value.catch(error=>{if(error instanceof ModelProviderError)throw new ForbiddenException('مجوز ارسال خارجی معتبر نیست.');throw error;});}
 @Get('consents')consents(@Req()r:MemoryRequest){return this.remote.consents(r.memoryOwner);}
 @Post('consents')grant(@Req()r:MemoryRequest,@Body()body:unknown){const v=parse(Joi.object({provider:Joi.string().valid(...REMOTE_PROVIDERS).required(),scopes:Joi.array().min(1).max(3).unique().items(Joi.string().valid(...REMOTE_SCOPES)).required(),policy_version:Joi.string().valid(REMOTE_POLICY_VERSION).required(),confirmed:confirmation,recipients:Joi.array().min(1).max(5).unique().items(Joi.string().pattern(/^[-a-zA-Z0-9_ /:.]{1,100}$/))}),body);return this.safe(this.remote.grant(r.memoryOwner,v.provider,v.scopes,v.policy_version,v.confirmed,v.recipients));}
 @Delete('consents/:id')revoke(@Req()r:MemoryRequest,@Param('id',new ParseUUIDPipe())id:string){return this.remote.revoke(r.memoryOwner,id);}
 @Get('reservations')list(@Req()r:MemoryRequest,@Query('offset')offset?:string,@Query('state')state?:string){if(offset!==undefined&&!/^\d{1,10}$/.test(offset))throw new BadRequestException('صفحه رزرو نامعتبر است.');return this.remote.list(r.memoryOwner,offset===undefined?0:Number(offset),state);}
 @Get('audit-events')audit(@Req()r:MemoryRequest){return this.remote.events(r.memoryOwner);}
 @Post('reservations/:id/release')release(@Req()r:MemoryRequest,@Param('id',new ParseUUIDPipe())id:string,@Body()body:unknown){parse(Joi.object({confirmed:confirmation}),body);return this.remote.release(r.memoryOwner,id);}
 @Post('reservations/:id/settle')settle(@Req()r:MemoryRequest,@Param('id',new ParseUUIDPipe())id:string,@Body()body:unknown){const v=parse(Joi.object({confirmed:confirmation,evidence_sha256:Joi.string().pattern(/^[0-9a-f]{64}$/).required(),reason:Joi.string().valid('invoice_confirmed','provider_usage_confirmed','provider_no_charge').required(),billed_micro_usd:Joi.number().integer().min(0).max(Number.MAX_SAFE_INTEGER)}),body);return this.remote.settle(r.memoryOwner,id,v.evidence_sha256,v.reason,v.billed_micro_usd);}
}
