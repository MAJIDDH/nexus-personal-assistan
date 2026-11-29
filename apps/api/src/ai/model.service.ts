import { BadRequestException, Inject, Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MockModelProvider } from './mock-model.provider';
import { MODEL_PROVIDERS, ModelProvider, ModelProviderKind, ModelRequest, ModelResponse } from './model-provider';
import {ModelProviderError,ProviderErrorCode} from './model-provider';
import {selectModel,MODEL_REGISTRY,MODEL_REGISTRY_TOKEN,ModelRegistration} from './model-registry';
import {RemoteAccessService,RemoteContext,RemoteDispatchPermit,checkRemoteExecution} from './remote-access.service';
import type {ModelUsage} from './model-provider';

type FallbackReason = ProviderErrorCode;
export type ModelCompletion = ModelResponse & { fallback?: FallbackReason;metrics?:{modelId:string;latencyMs:number;usage?:ModelUsage;estimatedMicroUsd:string|null} };

/** A text-generation boundary only; it has no task/tool execution dependencies. */
@Injectable()
export class ModelService {
  constructor(
    private readonly config: ConfigService,
    private readonly mock: MockModelProvider,
    @Optional() @Inject(MODEL_PROVIDERS) private readonly providers: readonly ModelProvider[] = [],
    @Optional() private readonly remoteAccess?:RemoteAccessService,
    @Optional() @Inject(MODEL_REGISTRY_TOKEN) private readonly registry:readonly ModelRegistration[]=MODEL_REGISTRY,
  ) {}

  /** Conservative UTF-8 byte upper bound, not a disclosure/authorization decision. */
  contextBudget(modelId?:string){
    const model=modelId?this.registry.find(m=>m.id===modelId&&m.enabled):selectModel(this.config.get<ModelProviderKind>('AI_PROVIDER','mock'),this.config.get<string>('AI_MODEL'),this.registry);
    if(!model?.remote)return undefined;
    const p=model.remote;
    const context=model.contextLimit===undefined?p.maxInputTokens:model.contextLimit-p.maxOutputTokens;
    const budget=Math.min(p.maxInputTokens,context)-p.promptTokenAllowance-100;
    return Number.isSafeInteger(budget)&&budget>0?budget:1;
  }

  async complete(request: ModelRequest, signal?: AbortSignal,remoteContext?:RemoteContext,selection?:Readonly<{modelId?:string;mode?:'fast';timeoutMs?:number;includeMetrics?:boolean}>): Promise<ModelCompletion> {
    const started=performance.now();
    if (!request || typeof request.task !== 'string' || !request.task.trim() || request.task.length > 100
      || typeof request.input !== 'string' || request.input.length > 16000) {
      throw new BadRequestException('Model request must contain a task (1–100 characters) and input (up to 16000 characters).');
    }
    const input=Object.freeze({task:request.task,input:request.input});
    if(signal?.aborted)return this.fallback(input,'cancelled');
    const configuredKind=this.config.get<ModelProviderKind>('AI_PROVIDER','mock');
    const requested=selection?.modelId?this.registry.find(m=>m.id===selection.modelId):undefined;
    const kind=requested?.kind??configuredKind;
    if(selection?.mode&&selection.mode!=='fast')return this.fallback(input,'policy_denied');
    const registration=selectModel(kind,selection?.modelId??this.config.get<string>('AI_MODEL'),this.registry);
    if(!registration)return this.fallback(input,'unavailable');
    const candidates=kind==='mock'?[this.mock]:this.providers.filter(provider=>provider.kind===kind&&(registration.adapterId?provider.adapterId===registration.adapterId:!provider.adapterId||provider.adapterId===registration.providerId));
    if(candidates.length!==1)return this.fallback(input,'unavailable');
    const selected:ModelProvider=candidates[0],controller=new AbortController();
    const policySnapshot=JSON.stringify(registration);
    const requestedTimeout=selection?.timeoutMs??this.config.get<number>('AI_TIMEOUT_MS',30000);
    if(!Number.isFinite(requestedTimeout)||requestedTimeout<100)return this.fallback(input,'policy_denied');
    const execution={signal:controller.signal,deadlineAt:started+Math.min(registration.maxTimeoutMs,requestedTimeout)};
    let reason:FallbackReason|undefined='error',timer:ReturnType<typeof setTimeout>|undefined;
    let stop!:(code:'timeout'|'cancelled')=>void;
    const stopped=new Promise<never>((_resolve,reject)=>{stop=code=>{if(controller.signal.aborted)return;reason=code;const error=new ModelProviderError(code);controller.abort(error);reject(error);};});
    const cancel=()=>stop('cancelled');signal?.addEventListener('abort',cancel,{once:true});
    timer=setTimeout(()=>stop('timeout'),Math.max(0,execution.deadlineAt-performance.now()));
    if(signal?.aborted)cancel();
    // The race starts BEFORE reserve/dispatch. Late database completion cannot start transport.
    const work=Promise.resolve().then(async()=>{
      let reservation:{id:string;created:boolean}|undefined,permit:RemoteDispatchPermit|undefined;
      let invoked=false,usage:ModelUsage|undefined;
      const options={signal:controller.signal,contractVersion:registration.contractVersion,model:registration.model,maxOutputCharacters:registration.maxOutputCharacters,...(registration.remote?{maxInputTokens:registration.remote.maxInputTokens,maxOutputTokens:registration.remote.maxOutputTokens,zeroPriceOnly:registration.remote.costMode==='zero_price',recipients:registration.remote.recipients}:{})};
      let prepared:(()=>Promise<ModelResponse>)|undefined;
      try{
        checkRemoteExecution(execution);
        if(kind==='remote'){
          if(!this.remoteAccess||!remoteContext)throw new ModelProviderError('policy_denied');
          reservation=await this.remoteAccess.reserve(registration,remoteContext,input,execution);
          if(!reservation.created)throw new ModelProviderError('policy_denied');
          checkRemoteExecution(execution);
          prepared=selected.prepare?.(input,options);
          checkRemoteExecution(execution);
          permit=await this.remoteAccess.dispatch(remoteContext.owner,reservation.id,execution);
          checkRemoteExecution(execution);
        }
        const invoke=()=>{
          if(!registration.enabled||JSON.stringify(registration)!==policySnapshot)throw new ModelProviderError('policy_denied');
          checkRemoteExecution(execution);invoked=true;
          return prepared?prepared():selected.complete(input,options);
        };
        const provider=kind==='remote'
          ?(await this.remoteAccess!.invokeAuthorized(remoteContext!.owner,reservation!.id,permit!,execution,invoke)).value
          :invoke();
        const response:unknown=await Promise.race([provider,stopped]);
        checkRemoteExecution(execution);
        if(!response||typeof response!=='object')throw new ModelProviderError('invalid_response');
        const result=response as Partial<ModelResponse>;
        usage=result.provider===kind&&result.task===input.task?result.usage:undefined;
        if(usage)usage=[usage.inputTokens,usage.outputTokens].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=1000000000)?{inputTokens:usage.inputTokens,outputTokens:usage.outputTokens}:undefined;
        if(result.provider!==kind||result.task!==input.task||typeof result.output!=='string'||!result.output.trim()||result.output.length>32000)throw new ModelProviderError('invalid_response');
        reason=undefined;
        const rates=registration.remote;
        const estimated=usage&&rates?((BigInt(usage.inputTokens)*BigInt(rates.inputRate)+BigInt(usage.outputTokens)*BigInt(rates.outputRate)+999999n)/1000000n).toString():null;
        return {provider:kind,task:input.task,output:result.output,...(selection?.includeMetrics?{metrics:{modelId:registration.id,latencyMs:Math.round(performance.now()-started),...(usage?{usage}:{}),estimatedMicroUsd:estimated}}:{})};
      }catch(error){
        if(error instanceof ModelProviderError&&(error.code==='timeout'||error.code==='cancelled'))stop(error.code);
        if(!controller.signal.aborted)reason=error instanceof ModelProviderError?error.code:invoked?'error':'policy_denied';
        throw error;
      }finally{
        if(reservation?.created&&remoteContext&&this.remoteAccess){
          try{
            if(!invoked){
              if(permit)await this.remoteAccess.releaseBeforeInvocation(remoteContext.owner,reservation.id,permit);
              else await this.remoteAccess.release(remoteContext.owner,reservation.id);
            }else await this.remoteAccess.finish(remoteContext.owner,reservation.id,usage,reason);
          }catch{/* Lost acknowledgement or failed cleanup retains the durable obligation; never retry transport. */}
        }
      }
    });
    try{return await Promise.race([work,stopped]);}
    catch{return this.fallback(input,reason??'error');}
    finally{if(timer!==undefined)clearTimeout(timer);signal?.removeEventListener('abort',cancel);}
  }

  private async fallback(request: ModelRequest, fallback: FallbackReason): Promise<ModelCompletion> {
    const response = await this.mock.complete(request);
    return { provider: 'mock', task: request.task, output: response.output, fallback };
  }
}
