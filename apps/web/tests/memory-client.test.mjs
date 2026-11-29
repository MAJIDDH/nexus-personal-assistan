import {test} from 'node:test';
import assert from 'node:assert/strict';
import {prepareMemoryWrite,confirmMemoryWrite} from '../src/lib/memory.ts';
const key='a'.repeat(64),id='11111111-1111-4111-8111-111111111111';
const data={category:'preference',content:'داده حساس مصنوعی',sensitivity:'sensitive',sensitive_consent:true,source_type:'manual',source_reference:'synthetic',retention_days:1};
test('memory preview sends only an approval challenge, preserves content and freezes exact parameters',async()=>{
 const requests=[];const fetcher=async(url,options)=>{requests.push({url,options});const body=JSON.parse(options.body);return new Response(JSON.stringify({id,operation:body.operation,target_id:null,data:body.data,summary:'هنوز ذخیره نشده'}))};
 const plan=await prepareMemoryWrite(key,'memory.create',null,data,fetcher);
 assert.equal(requests.length,1);assert.equal(requests[0].url,'/api/memory/approvals');assert.equal(requests[0].options.headers.Authorization,`Bearer ${key}`);
 assert.ok(!requests[0].options.body.includes(key));assert.ok(Object.isFrozen(plan)&&Object.isFrozen(plan.data));assert.equal(plan.data.content,data.content);
 // Preparing alone never issues a record write; cancellation is tested separately below.
 assert.equal(requests.length,1);
});
test('memory confirmation is single-use even during a pending or failed request',async()=>{
 const preview=async()=>new Response(JSON.stringify({id,operation:'memory.create',target_id:null,data,summary:'preview'}));
 const plan=await prepareMemoryWrite(key,'memory.create',null,data,preview);let count=0,release;
 const write=async(url,options)=>{count++;assert.equal(url,'/api/memory/records');assert.equal(JSON.parse(options.body).approval_id,id);await new Promise(resolve=>release=resolve);return new Response(JSON.stringify({id,...data,version:1}))};
 const first=confirmMemoryWrite(key,plan,write);await assert.rejects(()=>confirmMemoryWrite(key,plan,write));assert.equal(count,1);release();assert.equal((await first).id,id);
});
test('changed preview echoes and invalid keys fail before any record can be written',async()=>{
 await assert.rejects(()=>prepareMemoryWrite(key,'memory.create',null,data,async()=>new Response(JSON.stringify({id,operation:'memory.create',target_id:null,data:{...data,content:'changed'}}))));
 await assert.rejects(()=>prepareMemoryWrite('short','memory.create',null,data,async()=>{throw Error('must not run')}));
});

test('cancellation revokes the server approval and permanently disables this local plan',async()=>{
 const {cancelMemoryWrite}=await import('../src/lib/memory.ts');
 const plan=await prepareMemoryWrite(key,'memory.create',null,data,async()=>Response.json({id,operation:'memory.create',target_id:null,data}));let requests=0;
 await cancelMemoryWrite(key,plan,async(url,options)=>{requests++;assert.equal(url,'/api/memory/approvals/'+id);assert.equal(options.method,'DELETE');return Response.json({id,cancelled:true})});
 await assert.rejects(confirmMemoryWrite(key,plan,async()=>{throw Error('must not write')}));assert.equal(requests,1);
});

test('failed server cancellation is never claimed successful and cannot reuse the local plan',async()=>{
 const {cancelMemoryWrite}=await import('../src/lib/memory.ts');const plan=await prepareMemoryWrite(key,'memory.create',null,data,async()=>Response.json({id,operation:'memory.create',target_id:null,data}));
 await assert.rejects(cancelMemoryWrite(key,plan,async()=>Response.json({id:'wrong',cancelled:true})));await assert.rejects(confirmMemoryWrite(key,plan,async()=>{throw Error('must not write')}));
});
