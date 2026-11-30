const operations=new Set(['task.list','planner.today','chat.send']);
export class HudClient{
 constructor(invoke){this.invoke=invoke;this.generation=0;this.sequence=0;this.session=null;this.busy=false;this.counter=0;}
 async reset(){this.generation++;this.busy=false;this.sequence=0;this.session=await this.invoke('hud_open');return this.session;}
 async send(operation,text){
  if(!operations.has(operation))throw Error('unsupported');if(this.busy)throw Error('busy');if(!this.session)throw Error('unavailable');
  const generation=this.generation;const request={version:1,session_id:this.session.session_id,request_id:`hud-${++this.counter}`,operation,...(text===undefined?{}:{text})};this.busy=true;
  try{const r=await this.invoke('hud_request',{request});if(generation!==this.generation||r.version!==1||r.session_id!==request.session_id||r.request_id!==request.request_id||!Number.isSafeInteger(r.sequence)||r.sequence<=this.sequence)throw Error('stale_response');this.sequence=r.sequence;return r;}
  finally{if(generation===this.generation)this.busy=false;}
 }
}
export function chatPresentation(r){
 if(r.outcome==='ok'&&r.data?.status==='ok'&&r.data?.provider!=='mock'&&typeof r.data?.output==='string')return {real:true,text:r.data.output};
 const messages={mock:'مدل واقعی فعال نیست؛ این پیام پاسخ هوش مصنوعی نیست.',timeout:'مهلت پاسخ تمام شد؛ درخواست دوباره خودکار ارسال نشد.',cancelled:'درخواست متوقف شد.',fallback:'مدل پاسخ معتبر نداد؛ پاسخ ساختگی نمایش داده نمی‌شود.'};
 return {real:false,text:messages[r.outcome]||'ارتباط با موتور گفتگو برقرار نشد؛ عملیاتی اجرا نشده است.'};
}
export class FrameGate{
 constructor(){this.last=-Infinity;this.dirty=true;}invalidate(){this.dirty=true;}
 allow(time,hidden,reduced){if(hidden||(reduced&&!this.dirty)||time-this.last<1000/30)return false;this.last=time;this.dirty=false;return true;}
}
