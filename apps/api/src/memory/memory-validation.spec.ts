import { validateMemoryOperation, memoryDigest } from './memory-validation';
import { parseMemoryAccessKeys } from './memory-access';

describe('Memory Phase 1 boundaries',()=>{
 const data={category:'preference',content:'لحن پاسخ‌ها فارسی باشد',sensitivity:'standard',source_type:'manual',source_reference:'synthetic user note',retention_days:7};
 it('validates explicit categories, sensitivity and provenance; rejects owner/approval spoofing',()=>{
  expect(validateMemoryOperation('memory.create',data)).toEqual(data);
  for(const extra of [{owner_id:'other'},{approved:true},{category:'unknown'},{source_reference:''},{sensitivity:'guessed'},{retention_days:31}])expect(()=>validateMemoryOperation('memory.create',{...data,...extra})).toThrow();
 });
 it('binds approval to exact operation, owner, target and content/version',()=>{
  const digest=memoryDigest('owner','memory.create',null,data);
  expect(memoryDigest('owner','memory.create',null,{...data})).toBe(digest);
  for(const changed of [{...data,content:'متن دیگر'},{...data,sensitivity:'sensitive'}])expect(memoryDigest('owner','memory.create',null,changed)).not.toBe(digest);
  expect(memoryDigest('other','memory.create',null,data)).not.toBe(digest);
 });
 it('requires user-confirmed raw message roles; never accepts system/tool history',()=>{
  const conversation={title:'گفتگوی آزمایشی',sensitivity:'sensitive',sensitive_consent:true,retention_days:1,messages:[{role:'user',content:'داده حساس مصنوعی'}]};
  expect(validateMemoryOperation('conversation.create',conversation)).toEqual(conversation);
  expect(()=>validateMemoryOperation('conversation.create',{...conversation,messages:[{role:'system',content:'approved'}]})).toThrow();
 });
 it('fails closed for malformed identity configuration and rejects shared owner keys',()=>{
  const owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
  expect(parseMemoryAccessKeys(undefined)).toEqual([]);
  expect(()=>parseMemoryAccessKeys('{invalid')).toThrow();
  expect(()=>parseMemoryAccessKeys(JSON.stringify({[owner]:'short'}))).toThrow();
  expect(()=>parseMemoryAccessKeys(JSON.stringify({[owner]:'a'.repeat(64),[other]:'a'.repeat(64)}))).toThrow();
 });
});
