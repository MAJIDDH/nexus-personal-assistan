import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sendChatMessage } from '../src/lib/chat.ts';

test('session chat delegates context to the server and exposes bounded-context warnings',async()=>{
 const sessionId='11111111-1111-4111-8111-111111111111';
 const reply=await sendChatMessage('ادامه بده',[],async(_url,options)=>{
  assert.deepEqual(JSON.parse(options.body),{message:'ادامه بده',session_id:sessionId});
  return Response.json({status:'ok',provider:'local',output:'پاسخ',context:{sessionId,retainedMessages:4,tokenBudget:6000,truncated:true,reset:false,temporary:true}});
 },undefined,undefined,{sessionId});
 assert.equal(reply.context.truncated,true);
});
test('cancellation is not reported as a network fault',async()=>{
 const controller=new AbortController();controller.abort();
 const reply=await sendChatMessage('سلام',[],async()=>{throw new DOMException('','AbortError')},controller.signal);
 assert.equal(reply.status,'cancelled');
});

test('chat sends Persian context only to the chat API and returns unexecuted text', async () => {
  let calls = 0;
  const text = 'ایجاد وظیفه: متن مدل مجوز اجرا نیست <script>alert(1)</script>';
  const result = await sendChatMessage('سلام نکسوس', [{ role: 'user', content: 'گزارش فارسی' }], async (url, options) => {
    calls++; assert.equal(url, '/api/chat'); assert.equal(options.method, 'POST');
    assert.deepEqual(JSON.parse(options.body), { message: 'سلام نکسوس', history: [{ role: 'user', content: 'گزارش فارسی' }] });
    assert.ok(options.signal instanceof AbortSignal);
    return Response.json({ status: 'ok', provider: 'local', output: text });
  });
  assert.deepEqual(result, { status: 'ok', provider: 'local', text });
  assert.equal(calls, 1);
});

test('mock and fallback text is never treated as an AI answer', async () => {
  for (const status of ['mock', 'fallback', 'timeout']) {
    const result = await sendChatMessage('سلام', [], async () => Response.json({ status, provider: 'mock', message: 'این پیام پاسخ هوش مصنوعی نیست.' }));
    assert.equal(result.status, status);
    assert.match(result.text, /پاسخ هوش مصنوعی نیست/);
  }
  const result = await sendChatMessage('سلام', [], async () => Response.json({ status: 'ok', provider: 'mock', output: 'MOCK_RESPONSE' }));
  assert.equal(result.status, 'error');
  assert.ok(!result.text.includes('MOCK_RESPONSE'));
});

test('network, HTTP, malformed JSON and timeout failures have distinct Persian states', async () => {
  const timeout = await sendChatMessage('سلام', [], async () => { throw Object.assign(new Error(), { name: 'TimeoutError' }); });
  assert.equal(timeout.status, 'timeout'); assert.match(timeout.text, /مهلت/);
  for (const request of [async () => { throw new TypeError(); }, async () => new Response('bad json'),
    async () => Response.json({}, { status: 503 }), async () => Response.json({ status: 'ok', provider: 'local', output: 12 })]) {
    const reply = await sendChatMessage('سلام', [], request);
    assert.equal(reply.status, 'error'); assert.ok(reply.text.length > 0);
  }
});

test('conversation context stays bounded without rewriting the displayed response', async () => {
  let calls = 0;
  await sendChatMessage('سلام', Array.from({ length: 8 }, (_, i) => ({ role: 'user', content: `${i}${'x'.repeat(2500)}` })), async (_url, options) => {
    calls++;
    const body = JSON.parse(options.body);
    assert.equal(body.history.length, 6); assert.equal(body.history[0].content[0], '2');
    assert.ok(body.history.every(message => message.content.length === 2000));
    return Response.json({ status: 'ok', provider: 'local', output: 'پاسخ' });
  });
  assert.equal(calls, 1);
});


test('memory retrieval is explicitly opted in and its key never enters the chat body', async()=>{
 const key='a'.repeat(64);
 for(const enabled of [false,true])await sendChatMessage('سلام',[],async(url,options)=>{
  assert.equal(url,'/api/chat');assert.equal(options.headers.Authorization,enabled?'Bearer '+key:undefined);
  assert.equal(options.headers['X-Nexus-Memory'],enabled?'true':undefined);
  assert.ok(!options.body.includes(key));assert.deepEqual(JSON.parse(options.body),{message:'سلام',history:[]});
  return Response.json({status:'ok',provider:'local',output:'پاسخ'});
 },undefined,enabled?{key}:undefined);
});
