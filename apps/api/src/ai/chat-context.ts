import {BadRequestException,ConflictException,HttpException,NotFoundException} from '@nestjs/common';
export type ContextMessage={role:'user'|'assistant';content:string};
export const CONTEXT_BYTES=6000;
const TTL=30*60*1000,MAX_MESSAGES=24;
type Session={owner:string;messages:ContextMessage[];at:number;memory:boolean;busy?:AbortController;truncated:boolean};
export type ContextLease={id:string;session:Session;controller:AbortController;history:ContextMessage[];reset:boolean;truncated:boolean};
/** Process-local conversation data only. No database, Executor, credentials or content logging. */
export class ChatContextManager{
 private readonly sessions=new Map<string,Session>();
 private readonly timer:ReturnType<typeof setInterval>;
 constructor(private readonly clock=()=>Date.now()){
  this.timer=setInterval(()=>this.sweep(),60000);this.timer.unref();
 }
 destroy(){clearInterval(this.timer);for(const session of this.sessions.values())session.busy?.abort();this.sessions.clear();}
 private sweep(){for(const [id,session] of this.sessions)if(this.clock()-session.at>=TTL){session.busy?.abort();this.sessions.delete(id);}}
 begin(owner:string,id:string,memory:boolean,newTopic:boolean,seed?:ContextMessage[]):ContextLease{
  if(!owner)throw new NotFoundException('نشست گفتگو در دسترس نیست.');
  this.sweep();let session=this.sessions.get(id);const reset=!session;
  if(session&&session.owner!==owner)throw new NotFoundException('نشست گفتگو در دسترس نیست.');
  if(session?.busy)throw new ConflictException('پاسخ قبلی در حال دریافت است؛ ابتدا منتظر بمانید یا متوقفش کنید.');
  if(session&&seed!==undefined)throw new BadRequestException('تاریخچهٔ نشست از سرور خوانده می‌شود؛ گفتگوی تازه‌ای شروع کنید.');
  if(!session){
   if(this.sessions.size>=100||[...this.sessions.values()].filter(s=>s.owner===owner).length>=4)throw new HttpException('سقف گفتگوهای موقت پر است؛ یک گفتگو را ببندید.',429);
   // Legacy restored messages are untrusted context, never permissions.
   const messages=seed?.map(m=>({...m}))??[];let truncated=false;
   while(messages.length>MAX_MESSAGES||Buffer.byteLength(JSON.stringify(messages))>CONTEXT_BYTES-100){messages.splice(0,2);truncated=true;}
   session={owner,messages,at:this.clock(),memory,truncated};this.sessions.set(id,session);
  }
  if(newTopic||session.memory!==memory){session.messages=[];session.truncated=false;}
  session.memory=memory;session.at=this.clock();const controller=new AbortController();session.busy=controller;
  return {id,session,controller,history:session.messages.map(m=>({...m})),reset,truncated:session.truncated};
 }
 input(lease:ContextLease,message:string,memories?:unknown[],modelBudget=CONTEXT_BYTES){
  if(!Number.isSafeInteger(modelBudget)||modelBudget<1)throw new BadRequestException('سقف زمینهٔ مدل نامعتبر است.');
  const budget=Math.min(CONTEXT_BYTES,modelBudget);
  const context={message,history:lease.history,timeZone:'Asia/Tehran',...(memories===undefined?{}:{memories})};
  while(Buffer.byteLength(JSON.stringify(context))>budget&&context.history.length){context.history.splice(0,2);lease.truncated=true;}
  if(Buffer.byteLength(JSON.stringify(context))>budget)throw new BadRequestException('پیام و زمینه بیش از سقف گفتگوی موقت است؛ پیام را کوتاه کنید یا حافظه را خاموش کنید.');
  return context;
 }
 finish(lease:ContextLease,message:string,output:string){
  if(this.clock()-lease.session.at>=TTL){lease.controller.abort();if(this.sessions.get(lease.id)===lease.session)this.sessions.delete(lease.id);}
  if(this.sessions.get(lease.id)===lease.session&&!lease.controller.signal.aborted&&lease.session.busy===lease.controller){
   const messages:ContextMessage[]=[...lease.history,{role:'user',content:message},{role:'assistant',content:output}];
   // Never keep a sliced answer which would misrepresent the original conversation.
   if(output.length>2000||Buffer.byteLength(JSON.stringify(messages.slice(-2)))>CONTEXT_BYTES-100){lease.truncated=true;lease.session.messages=lease.history;}
   else{
    while(messages.length>MAX_MESSAGES||Buffer.byteLength(JSON.stringify(messages))>CONTEXT_BYTES-100){messages.splice(0,2);lease.truncated=true;}
    lease.session.messages=messages;
   }
   lease.session.truncated=lease.truncated;lease.session.at=this.clock();
  }
  this.release(lease);return this.metadata(lease);
 }
 metadata(lease:ContextLease){return {sessionId:lease.id,retainedMessages:lease.session.messages.length,tokenBudget:CONTEXT_BYTES,truncated:lease.truncated,reset:lease.reset,temporary:true};}
 release(lease:ContextLease){if(lease.session.busy===lease.controller)lease.session.busy=undefined;}
 dispose(owner:string,id:string){const session=this.sessions.get(id);if(session&&session.owner!==owner)throw new NotFoundException('نشست گفتگو در دسترس نیست.');session?.busy?.abort();this.sessions.delete(id);return {cleared:true};}
}
