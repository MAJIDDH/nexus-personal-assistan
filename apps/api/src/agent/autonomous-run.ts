import {BadRequestException,ConflictException,Injectable} from '@nestjs/common';
import {randomUUID} from 'node:crypto';
import * as Joi from 'joi';
import {taskOwner} from '../tasks/tasks.service';
import {AutonomousToolRegistry,ToolContext,ToolNoEffectError} from './autonomous-tools';
import {AgentRun,RunPlanner,RunScope,RunStore,Proposal,digest} from './autonomous-contract';
const proposalSchema=Joi.alternatives().try(
 Joi.object({kind:Joi.string().valid('tool').required(),tool:Joi.string().max(80).required(),version:Joi.number().valid(1).required(),input:Joi.object().required()}).unknown(false),
 Joi.object({kind:Joi.string().valid('finish').required()}).unknown(false),
 Joi.object({kind:Joi.string().valid('ask').required(),question:Joi.string().min(1).max(500).required()}).unknown(false),
).required();
const scopeSchema=Joi.object({owner:Joi.string().uuid().required(),session:Joi.string().uuid().required()}).unknown(false).required();
export function validateRunScope(scope:RunScope){taskOwner(scope.owner);if(scopeSchema.validate(scope,{convert:false}).error)throw new BadRequestException('نشست اجرای نامعتبر است.');}
/** Explicit fixture planner, NOT natural-language understanding or a real research result. */
export class SyntheticRunPlanner implements RunPlanner{
 async next(run:Readonly<AgentRun>,signal:AbortSignal){if(signal.aborted)throw Error('aborted');return run.observations.some(o=>o.status==='verified')?{kind:'finish'}:{kind:'tool',tool:'synthetic.inspect',version:1,input:{}};}
}
/** Extends the existing agent module; proposals never grant permissions. No eval or tool code from a model. */
export class AutonomousRunService{
 private readonly active=new Map<string,AbortController>();
 constructor(private readonly store:RunStore,private readonly registry:AutonomousToolRegistry,private readonly planner:RunPlanner,private readonly clock=()=>Date.now()){}
 async create(scope:RunScope,requestId:string,goal:string){validateRunScope(scope);
  if(!Joi.string().uuid().required().validate(requestId).error&&typeof goal==='string'&&goal.trim()&&goal.length<=1000){const now=this.clock();return this.store.create({id:randomUUID(),...scope,requestId,goal:goal.trim(),digest:digest({session:scope.session,goal:goal.trim(),mode:'synthetic'}),version:1,mode:'synthetic',state:'running',phase:'plan',steps:0,plans:0,maxSteps:8,deadline:now+60000,lease:null,leaseUntil:0,proposal:null,observations:[],reason:'آزمون مصنوعی؛ هیچ هدف واقعی، مرورگر یا مدلی اجرا نمی‌شود.',createdAt:now,updatedAt:now});}
  throw new BadRequestException('هدف مصنوعی یا شناسهٔ درخواست نامعتبر است.');
 }
 async read(scope:RunScope,id:string){validateRunScope(scope);const run=await this.store.read(scope,id);
  if(run.state==='running'&&run.phase==='execute'&&run.leaseUntil<=this.clock())return this.store.change(scope,id,(r,now)=>{if(r.state==='running'&&r.phase==='execute'&&r.leaseUntil<=now){r.state='unknown';r.reason='lease مرحلهٔ ارسال‌شده منقضی شد؛ نتیجه نامعلوم و تکرار ممنوع است.';r.lease=null;r.leaseUntil=0;}});
  return run;
 }
 async control(scope:RunScope,id:string,action:'pause'|'resume'|'cancel'){
  validateRunScope(scope);const result=await this.store.change(scope,id,(run,now)=>{
    if(action==='resume'){if(!['running','paused','awaiting_owner'].includes(run.state)||run.lease&&run.leaseUntil>now||run.phase==='execute')throw new ConflictException('این اجرا قابل ادامه نیست؛ lease فعال یا نتیجهٔ نامعلوم باید مستقل بررسی شود.');if(now>=run.deadline)throw new ConflictException('مهلت کل اجرا تمام شده است؛ ادامه مجاز نیست.');run.state='running';run.phase='plan';run.reason='ادامه از checkpoint؛ بدون تکرار مراحل تأییدشده.';}
   else if(['running','paused','awaiting_owner'].includes(run.state)){run.state=run.phase==='execute'?'unknown':action==='pause'?'paused':'cancelled';run.reason=run.state==='unknown'?'توقف هنگام اجرای ابزار؛ نتیجه نامعلوم است و خودکار تکرار نمی‌شود.':action==='pause'?'به درخواست مالک متوقف شد.':'به درخواست مالک لغو شد.';}
   else if(action==='cancel'&&run.state==='unknown')run.reason='درخواست لغو ثبت شد؛ نتیجهٔ مرحلهٔ قبلی همچنان نامعلوم است.';
   run.lease=null;run.leaseUntil=0;
  });this.active.get(id)?.abort();return result;
 }
 /** One bounded checkpoint cycle. UI pumps until terminal; disconnect/restart requires explicit resume. */
 async advance(scope:RunScope,id:string){validateRunScope(scope);let claimed=false;const token=randomUUID();
  let run=await this.store.change(scope,id,(r,now)=>{
   if(r.state!=='running')return;
   if(r.lease&&r.leaseUntil>now)return;
   if(r.phase==='execute'){r.state='unknown';r.reason='lease مرحلهٔ ارسال‌شده منقضی شد؛ اجرای دوباره ممنوع است.';r.lease=null;return;}
   if(now>=r.deadline||r.plans>=r.maxSteps*2){r.state='failed';r.reason='سقف زمان یا تعداد مراحل تمام شد.';return;}
   r.lease=token;r.leaseUntil=Math.min(r.deadline,now+10000);r.phase='plan';r.plans++;claimed=true;
  });
  if(!claimed)return run;
  const controller=new AbortController();this.active.set(id,controller);let timer:ReturnType<typeof setTimeout>|undefined;
  const until=async<T>(work:Promise<T>,ms:number):Promise<T>=>{let abort:()=>void=()=>{};try{return await Promise.race([work,new Promise<never>((_,reject)=>{abort=()=>reject(Error('stopped'));controller.signal.addEventListener('abort',abort,{once:true});timer=setTimeout(()=>{controller.abort();reject(Error('timeout'));},Math.max(1,ms));})]);}finally{if(timer)clearTimeout(timer);controller.signal.removeEventListener('abort',abort);}};
  let dispatched=false;
  try{
   const proposed=await until(this.planner.next(structuredClone(run),controller.signal),Math.min(3000,run.deadline-this.clock()));
   const parsed=proposalSchema.validate(proposed,{convert:false});if(parsed.error)throw new BadRequestException('پیشنهاد برنامه با قرارداد سازگار نیست.');const proposal=parsed.value as Proposal;
   const context:ToolContext={...scope,signal:controller.signal,capabilities:['synthetic.read'],memoryConsent:false};
   run=await this.store.change(scope,id,(r,now)=>{
    if(r.lease!==token||r.state!=='running')return;
    if(now>=r.deadline||now>=r.leaseUntil||controller.signal.aborted){r.state='failed';r.reason='مهلت یا lease پیش از ارسال تمام شد؛ ابزاری ارسال نشد.';r.lease=null;return;}
    r.phase='validate';
    if(proposal.kind==='ask'){r.state='awaiting_owner';r.reason=proposal.question;r.lease=null;}
    else if(proposal.kind==='finish'){if(!r.observations.some(o=>o.status==='verified'))throw new BadRequestException('پایان بدون شاهد معتبر مجاز نیست.');r.state='succeeded';r.phase='observe';r.reason='آزمون مصنوعی با شاهد تأییدشده پایان یافت؛ هدف واقعی اجرا نشده است.';r.lease=null;}
    else{if(r.steps>=r.maxSteps)throw new BadRequestException('سقف فراخوانی ابزار تمام شد.');this.registry.validate(proposal.tool,proposal.version,proposal.input,context);r.proposal=proposal;r.phase='execute';r.steps++;}
   });
   if(run.lease!==token||run.state!=='running'||proposal.kind!=='tool')return run;
   // Cancellation/deadline are checked again immediately before invocation. Registry revalidates permissions.
   if(controller.signal.aborted||this.clock()>=Math.min(run.deadline,run.leaseUntil))throw Error('not dispatched');
   const tool=this.registry.validate(proposal.tool,proposal.version,proposal.input,context);dispatched=true;
   const output=await until(this.registry.execute(proposal.tool,proposal.version,proposal.input,context),Math.min(tool.timeoutMs,run.deadline-this.clock()));
   run=await this.store.change(scope,id,(r,now)=>{
    if(r.lease!==token||r.state!=='running')return;
    if(now>=r.deadline||now>=r.leaseUntil||controller.signal.aborted){r.state='unknown';r.reason='نتیجه پس از مهلت یا lease رسید؛ تأیید نشده و تکرار نمی‌شود.';}
    else{r.observations.push({step:r.steps,tool:proposal.tool,status:'verified',source:'synthetic:fixture-v1',digest:digest(output)});r.phase='observe';r.reason='شاهد مصنوعی با قرارداد ابزار تأیید شد؛ برنامه دوباره بررسی می‌شود.';}
    r.lease=null;r.leaseUntil=0;
   });
  }catch(error){run=await this.store.change(scope,id,(r,now)=>{if(r.lease!==token||r.state!=='running')return;
   if(dispatched&&error instanceof ToolNoEffectError&&!controller.signal.aborted&&now<r.deadline&&now<r.leaseUntil){r.observations.push({step:r.steps,tool:r.proposal?.kind==='tool'?r.proposal.tool:'unknown',status:'failed',source:'synthetic:fixture-v1',digest:digest({noEffect:true})});r.phase='observe';r.reason='شکست بدون اثر تأیید شد؛ در سقف مجاز بازبرنامه‌ریزی می‌شود.';}
   else{r.state=dispatched?'unknown':'failed';r.reason=dispatched?'نتیجهٔ ابزار نامعلوم است؛ تکرار خودکار انجام نمی‌شود.':'پیشنهاد، مجوز یا مهلت معتبر نبود؛ هیچ ابزاری ارسال نشد.';}
   r.lease=null;r.leaseUntil=0;});}
  finally{if(this.active.get(id)===controller)this.active.delete(id);if(timer)clearTimeout(timer);}
  return run;
 }
}
