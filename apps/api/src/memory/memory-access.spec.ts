import {createHash} from 'node:crypto';
import {ConfigService} from '@nestjs/config';
import {MemoryIdentityService,MemoryAccessGuard} from './memory-access';
import type {ExecutionContext} from '@nestjs/common';
const owner='11111111-1111-4111-8111-111111111111',key='synthetic_key_'.repeat(4);
const identity=(raw?:string)=>new MemoryIdentityService({get:()=>raw} as unknown as ConfigService);
describe('memory owner boundary',()=>{
 it('fails closed when disabled or credentials are missing/invalid',()=>{
  expect(()=>identity().resolve(undefined)).toThrow('فعال نیست');
  const service=identity(JSON.stringify({[owner]:createHash('sha256').update(key).digest('hex')}));
  expect(()=>service.resolve(undefined)).toThrow('لازم است');
  expect(()=>service.resolve('Bearer '+'b'.repeat(64))).toThrow('نامعتبر');
  expect(service.resolve('Bearer '+key)).toBe(owner);
 });
 it('replaces any client-supplied principal with the trusted key mapping',()=>{
  const service=identity(JSON.stringify({[owner]:createHash('sha256').update(key).digest('hex')}));
  const request={headers:{authorization:'Bearer '+key},memoryOwner:'forged-owner'};
  expect(new MemoryAccessGuard(service).canActivate({switchToHttp:()=>({getRequest:()=>request})} as unknown as ExecutionContext)).toBe(true);
  expect(request.memoryOwner).toBe(owner);
 });
});
