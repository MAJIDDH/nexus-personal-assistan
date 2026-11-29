import { CanActivate, ExecutionContext, Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';

export function parseMemoryAccessKeys(raw: string | undefined): Array<{owner:string;hash:Buffer}> {
 if(!raw)return [];
 const value:unknown=JSON.parse(raw);
 if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('MEMORY_ACCESS_KEYS_JSON must map owner UUIDs to SHA-256 key hashes');
 const entries=Object.entries(value);if(!entries.length||entries.length>10)throw new Error('Configure 1 to 10 memory owners');
 const hashes=new Set<string>();
 return entries.map(([owner,hash])=>{
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(owner)||typeof hash!=='string'||!/^[0-9a-f]{64}$/.test(hash)||hashes.has(hash))throw new Error('Invalid or shared memory access key');
  hashes.add(hash);return {owner:owner.toLowerCase(),hash:Buffer.from(hash,'hex')};
 });
}
@Injectable()
export class MemoryIdentityService {
 private readonly identities:ReturnType<typeof parseMemoryAccessKeys>;
 constructor(config:ConfigService){this.identities=parseMemoryAccessKeys(config.get<string>('MEMORY_ACCESS_KEYS_JSON'));}
 resolve(authorization:unknown):string {
  if(!this.identities.length)throw new ServiceUnavailableException('حافظهٔ پایدار فعال نیست؛ کلیدهای دسترسی محلی پیکربندی نشده‌اند.');
  const match=typeof authorization==='string'?authorization.match(/^Bearer ([A-Za-z0-9_-]{32,128})$/):null;
  if(!match)throw new UnauthorizedException('کلید دسترسی حافظه لازم است.');
  const hash=createHash('sha256').update(match[1]).digest();let owner:string|undefined;
  for(const identity of this.identities)if(timingSafeEqual(hash,identity.hash))owner=identity.owner;
  if(!owner)throw new UnauthorizedException('کلید دسترسی حافظه نامعتبر است.');
  return owner;
 }
}
export type MemoryRequest=Request&{memoryOwner:string};
@Injectable()
export class MemoryAccessGuard implements CanActivate {
 constructor(private readonly identities:MemoryIdentityService){}
 canActivate(context:ExecutionContext):boolean {const request=context.switchToHttp().getRequest<MemoryRequest>();request.memoryOwner=this.identities.resolve(request.headers.authorization);return true;}
}
