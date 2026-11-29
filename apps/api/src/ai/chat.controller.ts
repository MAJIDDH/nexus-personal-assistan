import {MemoryAccessGuard} from '../memory/memory-access';
import { BadRequestException, Body, Controller, Delete, Param, ParseUUIDPipe, HttpCode, Optional, Post, Req, Res, ServiceUnavailableException, UseGuards } from '@nestjs/common';
import {ChatContextManager,ContextLease} from './chat-context';
import type { Request, Response } from 'express';
import * as Joi from 'joi';
import { ModelService } from './model.service';
import {MemoryAgentExecutor} from '../memory/memory-agent.executor';
import { MemoryIdentityService } from '../memory/memory-access';

const bodySchema = Joi.object({
  message: Joi.string().max(2000).required(),
  history: Joi.array().max(6).items(Joi.object({
    role: Joi.string().valid('user', 'assistant').required(), content: Joi.string().max(2000).required(),
  }).unknown(false)),
  session_id:Joi.string().uuid(),
  model_id:Joi.string().max(160),
  mode:Joi.string().valid('fast'),
  timeout_ms:Joi.number().integer().min(100).max(30000),
  include_metrics:Joi.boolean(),
  remote:Joi.object({request_id:Joi.string().uuid().required(),consent_id:Joi.string().uuid().required(),policy_version:Joi.string().valid('remote-v1').required(),scopes:Joi.array().min(1).max(3).unique().items(Joi.string().valid('message','history','memory')).required()}).unknown(false),
  new_topic:Joi.boolean().when('session_id',{is:Joi.exist(),otherwise:Joi.forbidden()}),
}).unknown(false).required();

@Controller('chat')
@UseGuards(MemoryAccessGuard)
export class ChatController {
  private readonly contexts=new ChatContextManager();
  onModuleDestroy(){this.contexts.destroy();}
  @Delete('sessions/:id')dispose(@Req() request:Request&{memoryOwner:string},@Param('id',new ParseUUIDPipe())id:string){return this.contexts.dispose(request.memoryOwner,id);}
  constructor(private readonly models: ModelService, @Optional() private readonly memory?: MemoryAgentExecutor, @Optional() private readonly identities?: MemoryIdentityService) {}

  /** Generates text only. Optional, authenticated memory retrieval is read-only. */
  @Post()
  @HttpCode(200)
  async chat(@Body() body: unknown, @Res({ passthrough: true }) response: Response, @Req() request?: Request) {
    const parsed = bodySchema.validate(body, { convert: false });
    if (parsed.error || !parsed.value.message.trim()) throw new BadRequestException('پیام یا تاریخچهٔ گفتگو نامعتبر است.');
    let lease:ContextLease|undefined;
    let context: { message: string; history: Array<{role:string;content:string}>; timeZone: string; memories?: unknown[] } = {
      message: parsed.value.message, history: parsed.value.history ?? [], timeZone: 'Asia/Tehran',
    };
    const controller = new AbortController();
    const cancel = () => {controller.abort();lease?.controller.abort();};
    response.once('close', cancel);
    try {
    if(parsed.value.session_id){
      lease=this.contexts.begin((request as Request&{memoryOwner:string})?.memoryOwner,parsed.value.session_id,request?.headers['x-nexus-memory']==='true',parsed.value.new_topic===true,parsed.value.history);
      lease.controller.signal.addEventListener('abort',()=>controller.abort(),{once:true});
    }
    if (request?.headers['x-nexus-memory'] === 'true') {
      if (!this.memory || !this.identities) throw new ServiceUnavailableException('حافظه فعال نیست.');
      const owner = this.identities.resolve(request.headers.authorization);
      context.memories = await this.memory.context(owner, context.message);
      while (context.history.length && JSON.stringify(context).length > 16000) context.history.shift();
    }
    if(lease)context=this.contexts.input(lease,parsed.value.message,context.memories,this.models.contextBudget?.(parsed.value.model_id));
    const input = JSON.stringify(context);
    if (input.length > 16000) throw new BadRequestException('تاریخچه طولانی است؛ گفتگوی تازه‌ای شروع کنید.');
      if(controller.signal.aborted)return {status:'cancelled',provider:'mock',message:'پاسخ متوقف شد؛ چیزی در حافظه ذخیره نشد.'};
      const remote=parsed.value.remote;
      const remoteContext=remote?{owner:(request as Request&{memoryOwner:string})?.memoryOwner,requestId:remote.request_id,consentId:remote.consent_id,policyVersion:remote.policy_version,scopes:remote.scopes}:undefined;
      const result = await this.models.complete({ task: 'chat', input }, controller.signal,remoteContext,{modelId:parsed.value.model_id,mode:'fast',timeoutMs:parsed.value.timeout_ms,includeMetrics:parsed.value.include_metrics});
      if(controller.signal.aborted)return {status:'cancelled',provider:'mock',message:'پاسخ متوقف شد؛ چیزی در حافظه ذخیره نشد.'};
      if (result.provider !== 'mock' && !result.fallback) {
        return { status: 'ok', provider: result.provider, output: result.output,...(result.metrics?{metrics:result.metrics}:{}),...(lease?{context:this.contexts.finish(lease,parsed.value.message,result.output)}:{}) };
      }
      const reason = result.fallback;
      const status = reason === 'cancelled'?'cancelled':reason === 'timeout' ? 'timeout' : reason ? 'fallback' : 'mock';
      const message = status === 'timeout'
        ? 'مهلت پاسخ مدل تمام شد؛ خروجی جایگزین mock نمایش داده نمی‌شود. این پیام پاسخ هوش مصنوعی نیست.'
        : status === 'mock'
          ? 'مدل واقعی فعال نیست؛ provider روی mock تنظیم شده است. این پیام پاسخ هوش مصنوعی نیست.'
          : 'مدل پاسخ معتبر نداد یا در دسترس نیست؛ خروجی جایگزین mock نمایش داده نمی‌شود. این پیام پاسخ هوش مصنوعی نیست.';
      return { status, provider: 'mock', message, ...(reason ? { reason } : {}),...(lease?{context:this.contexts.metadata(lease)}:{}) };
    } finally { response.removeListener('close', cancel);if(lease)this.contexts.release(lease); }
  }
}
