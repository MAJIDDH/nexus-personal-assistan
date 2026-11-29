export type ChatMessage = { role: 'user' | 'assistant'; content: string };
export type ChatContext={sessionId:string;retainedMessages:number;tokenBudget:number;truncated:boolean;reset:boolean;temporary:boolean};
export type GatewayChatSelection={modelId:string;remote?:{request_id:string;consent_id:string;policy_version:'remote-v1';scopes:Array<'message'|'history'|'memory'>};timeoutMs?:number};
export type ChatResult = ({ status: 'ok'; provider: 'local' | 'remote'; text: string }
  | { status: 'mock' | 'fallback' | 'timeout' | 'error' | 'cancelled'; text: string }) & {context?:ChatContext};
export async function disposeChatSession(sessionId:string,request:typeof fetch=fetch){const response=await request('/api/chat/sessions/'+encodeURIComponent(sessionId),{method:'DELETE',signal:AbortSignal.timeout(3000)});if(!response.ok)throw new Error('پاک‌سازی زمینهٔ موقت تأیید نشد؛ تا انقضا در سرور باقی می‌ماند.');}
export async function sendChatMessage(message: string, history: ChatMessage[] = [], request: typeof fetch = fetch, signal?: AbortSignal, memory?: { key: string; includeMemory?: boolean },session?:{sessionId:string;seed?:ChatMessage[]},gateway?:GatewayChatSelection): Promise<ChatResult> {
  const context = history.slice(-6).map(item => ({ role: item.role, content: item.content.slice(0, 2000) }));
  while (context.length && JSON.stringify({ message, history: context, timeZone: 'Asia/Tehran' }).length > 16000) context.shift();
  const timeout = AbortSignal.timeout(35000); // The validated server deadline is at most 30 seconds.
  try {
    const response = await request('/api/chat', {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...(memory?.key ? { Authorization: `Bearer ${memory.key}`, ...(memory.includeMemory!==false?{'X-Nexus-Memory':'true'}:{}) } : {}) }, body: JSON.stringify({...session?{message,session_id:session.sessionId,...(session.seed?{history:session.seed}:{})}:{ message, history: context },...(gateway?{model_id:gateway.modelId,mode:'fast',...(gateway.remote?{remote:gateway.remote}:{}),...(gateway.timeoutMs?{timeout_ms:gateway.timeoutMs}:{})}:{})}),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    if (!response.ok) return { status: 'error', text: response.status === 400
      ? 'پیام یا تاریخچه نامعتبر است؛ پیام را کوتاه کنید یا گفتگوی تازه‌ای شروع کنید.' : response.status===409?'پاسخ قبلی هنوز در حال دریافت است؛ آن را متوقف کنید یا کمی منتظر بمانید.':response.status===404?'نشست گفتگو در دسترس نیست؛ گفتگوی تازه‌ای شروع کنید.':response.status===429?'سقف گفتگوهای موقت پر شده است؛ یک گفتگو را ببندید یا تا انقضا صبر کنید.':'ارتباط با سرویس گفتگو برقرار نشد؛ دوباره تلاش کنید.' };
    const data: unknown = await response.json();
    if (data && typeof data === 'object') {
      const reply = data as Record<string, unknown>;
      const raw=reply.context as Partial<ChatContext>|undefined;
      const metadata=raw&&raw.sessionId===session?.sessionId&&Number.isInteger(raw.retainedMessages)&&raw.retainedMessages!>=0&&raw.retainedMessages!<=24&&raw.tokenBudget===6000&&typeof raw.truncated==='boolean'&&typeof raw.reset==='boolean'&&raw.temporary===true?{context:raw as ChatContext}:{};
      if (reply.status === 'ok' && (reply.provider === 'local' || reply.provider === 'remote')
        && typeof reply.output === 'string' && reply.output.trim() && reply.output.length <= 32000) {
        return { status: 'ok', provider: reply.provider, text: reply.output,...metadata };
      }
      if ((reply.status === 'mock' || reply.status === 'fallback' || reply.status === 'timeout'||reply.status==='cancelled')
        && reply.provider === 'mock' && typeof reply.message === 'string' && reply.message.trim()) {
        return { status: reply.status, text: reply.message,...metadata }; // Never read/display mock output.
      }
    }
    return { status: 'error', text: 'پاسخ سرویس گفتگو نامعتبر بود؛ پاسخ هوش مصنوعی نمایش داده نشد.' };
  } catch (error) {
    if(signal?.aborted)return {status:'cancelled',text:'دریافت پاسخ متوقف شد؛ هیچ عملیات یا ذخیرهٔ حافظه‌ای انجام نشد.'};
    if (timeout.aborted || (error instanceof Error && error.name === 'TimeoutError')) {
      return { status: 'timeout', text: 'مهلت ارتباط با سرویس گفتگو تمام شد؛ هیچ پاسخ هوش مصنوعی دریافت نشد.' };
    }
    return { status: 'error', text: 'اتصال به سرویس گفتگو قطع شد؛ API محلی را بررسی کنید.' };
  }
}
