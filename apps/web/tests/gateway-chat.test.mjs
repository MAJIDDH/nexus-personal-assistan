import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sendChatMessage} from '../src/lib/chat.ts';
test('explicit gateway selection forwards consent references, never credentials',async()=>{
 const gateway={modelId:'groq/synthetic',remote:{request_id:'11111111-1111-4111-8111-111111111111',consent_id:'22222222-2222-4222-8222-222222222222',policy_version:'remote-v1',scopes:['message']}};
 const result=await sendChatMessage('سلام',[],async(url,options)=>{const body=JSON.parse(options.body);assert.equal(body.model_id,gateway.modelId);assert.deepEqual(body.remote,gateway.remote);assert.equal(body.mode,'fast');assert.equal(body.apiKey,undefined);return Response.json({status:'ok',provider:'remote',output:'پاسخ نکسوس'});},undefined,undefined,undefined,gateway);
 assert.equal(result.status,'ok');
});
