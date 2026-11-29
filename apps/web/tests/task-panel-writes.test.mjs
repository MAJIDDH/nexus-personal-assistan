import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as writes from '../src/lib/task-write-commands.ts';

const id='11111111-1111-4111-8111-111111111111';
const returned={id,title:'عنوان واقعی API',description:'شرح واقعی',project_key:'golddyousefi',importance:4,urgency:2,priority_score:12,status:'open',due_at:null};
const input={title:'  بررسی | عنوان: فارسی  ',description:' متن | کامل: بدون تفسیر ',project_key:'golddyousefi',importance:4,urgency:2};

test('panel creation preserves form values and prepares a frozen preview without sending',()=>{
  const values={...input};
  const result=writes.prepareTaskCreation(values);
  assert.ok(result.plan);assert.equal(result.plan.url,'/api/tasks');
  assert.deepEqual(result.plan.body,{title:'بررسی | عنوان: فارسی',description:'متن | کامل: بدون تفسیر',project_key:'golddyousefi',importance:4,urgency:2});
  for(const value of ['بررسی | عنوان: فارسی','متن | کامل: بدون تفسیر','golddyousefi','۴','۲'])assert.ok(result.plan.summary.includes(value));
  assert.ok(Object.isFrozen(result.plan)&&Object.isFrozen(result.plan.body));
  values.title='تغییر پس از پیش‌نمایش';assert.equal(result.plan.body.title,'بررسی | عنوان: فارسی');
});

test('structured previews reject invalid titles, projects, scores, IDs and statuses',()=>{
  for(const change of [{title:''},{description:'x'.repeat(5001)},{project_key:'unknown'},{importance:0},{urgency:6},{importance:1.5},{due_at:'invalid'}]){
    assert.ok(writes.prepareTaskCreation({...input,...change}).error);
  }
  assert.ok(writes.prepareTaskStatusChange('short','completed').error);
  assert.ok(writes.prepareTaskStatusChange(id,'guessed').error);
});

test('status preview identifies the exact task, current state and requested state',()=>{
  const result=writes.prepareTaskStatusChange(id,'completed',{title:'کار انتخاب‌شده',status:'in_progress'});
  assert.deepEqual(result.plan.body,{status:'completed'});assert.equal(result.plan.url,`/api/tasks/${id}/status`);
  for(const value of [id,'کار انتخاب‌شده','در حال انجام','تکمیل شده'])assert.ok(result.plan.summary.includes(value));
});

test('panel and command executor share single-use protection and return the real API record',async()=>{
  const {plan}=writes.prepareTaskCreation({...input,title:'درخواست'});let count=0,release;
  const request=async()=>{count++;await new Promise(resolve=>release=resolve);return new Response(JSON.stringify(returned),{status:201});};
  const pending=writes.executeTaskWrite(plan,request);
  const repeated=await writes.executeTaskWrite(plan,request);assert.equal(repeated.ok,false);assert.equal(count,1);
  release();const result=await pending;assert.equal(result.ok,true);assert.equal(result.task.title,returned.title);assert.ok(result.message.includes(returned.title));
  assert.match(await writes.confirmTaskWrite(plan,request),/قبلاً/);assert.equal(count,1);
});

test('failed or malformed panel writes are consumed without a success record or automatic retry',async()=>{
  for(const request of [async()=>new Response('{}',{status:400}),async()=>new Response('{}',{status:500}),async()=>new Response('{}',{status:200}),async()=>{throw new Error('network')}]){
    const {plan}=writes.prepareTaskCreation({...input,title:'درخواست'});let count=0;
    const counted=async(...args)=>{count++;return request(...args)};
    const result=await writes.executeTaskWrite(plan,counted);assert.equal(result.ok,false);assert.equal(result.task,undefined);
    await writes.confirmTaskWrite(plan,counted);assert.equal(count,1);
  }
});
