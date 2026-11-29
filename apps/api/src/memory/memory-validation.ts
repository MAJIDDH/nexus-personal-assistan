import {MEMORY_CATEGORIES,MEMORY_SOURCE_TYPES} from './memory-context';
import { BadRequestException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import * as Joi from 'joi';

export const MEMORY_OPERATIONS = ['memory.create','memory.update','memory.delete','conversation.create','conversation.update','conversation.append','conversation.delete'] as const;
export type MemoryOperation = typeof MEMORY_OPERATIONS[number];
const sensitivity=Joi.string().valid('standard','sensitive').required();
const retention=Joi.number().integer().min(1).max(3650).required();
const version=Joi.number().integer().min(1).required();
const messages=Joi.array().max(20).items(Joi.object({role:Joi.string().valid('user','assistant').required(),content:Joi.string().min(1).max(2000).required()}).unknown(false));
const memory={category:Joi.string().valid(...MEMORY_CATEGORIES).required(),content:Joi.string().min(1).max(2000).required(),sensitivity,
 source_type:Joi.string().valid(...MEMORY_SOURCE_TYPES).required(),source_reference:Joi.string().min(1).max(200).required(),
 status:Joi.string().valid('draft','confirmed','disputed'),subject_key:Joi.string().min(1).max(120),
 source_task_id:Joi.when('source_type',{is:'task',then:Joi.string().uuid().required(),otherwise:Joi.forbidden()}),
 source_conversation_id:Joi.when('source_type',{is:'conversation',then:Joi.string().uuid().required(),otherwise:Joi.forbidden()}),retention_days:retention,long_term:Joi.boolean(),sensitive_consent:Joi.boolean()};
const conversation={title:Joi.string().min(1).max(120).required(),sensitivity,retention_days:retention,long_term:Joi.boolean(),sensitive_consent:Joi.boolean()};
const schemas:Record<MemoryOperation,Joi.ObjectSchema>={
 'memory.create':Joi.object({...memory,supersedes_id:Joi.string().uuid(),supersedes_version:version.optional()}),'memory.update':Joi.object({...memory,version}),'memory.delete':Joi.object({version}),
 'conversation.create':Joi.object({...conversation,messages:messages.required()}),'conversation.update':Joi.object({...conversation,version}),
 'conversation.append':Joi.object({version,messages:messages.min(1).required(),sensitive_consent:Joi.boolean()}),'conversation.delete':Joi.object({version}),
};
export function validateMemoryOperation(operation: string, data: unknown): Record<string, any> {
 if(!MEMORY_OPERATIONS.includes(operation as MemoryOperation))throw new BadRequestException('عملیات حافظه نامعتبر است.');
 const parsed=schemas[operation as MemoryOperation].unknown(false).required().validate(data,{convert:false});
 if(parsed.error)throw new BadRequestException('دادهٔ حافظه نامعتبر است؛ دسته، منبع، حساسیت، نسخه و مهلت نگهداری را بررسی کنید.');
 const value=parsed.value;
 if(value.sensitivity==='sensitive'&&value.sensitive_consent!==true)throw new BadRequestException('ذخیرهٔ دادهٔ حساس به رضایت مشخص و جداگانه نیاز دارد.');
 if(value.retention_days>30&&value.long_term!==true)throw new BadRequestException('نگهداری بیش از ۳۰ روز به انتخاب صریح بلندمدت نیاز دارد.');
 if(value.category==='summary'&&value.source_type!=='conversation')throw new BadRequestException('خلاصه باید به گفتگوی متعلق به همین کاربر ارجاع دهد.');
 if((value.supersedes_id!==undefined)!==(value.supersedes_version!==undefined)||value.supersedes_id&&!value.subject_key?.trim())throw new BadRequestException('جایگزینی به موضوع مشخص، شناسه و نسخهٔ قبلی نیاز دارد.');
 if(value.subject_key!==undefined&&!value.subject_key.trim())throw new BadRequestException('موضوع خالی مجاز نیست.');
 for(const key of ['title','content','source_reference'])if(typeof value[key]==='string'&&!value[key].trim())throw new BadRequestException('متن خالی مجاز نیست.');
 if(value.messages?.some((m:{content:string})=>!m.content.trim()))throw new BadRequestException('پیام خالی مجاز نیست.');
 return value;
}
function canonical(value:unknown):string {
 if(Array.isArray(value))return `[${value.map(canonical).join(',')}]`;
 if(value&&typeof value==='object')return `{${Object.keys(value).sort().map(key=>`${JSON.stringify(key)}:${canonical((value as Record<string,unknown>)[key])}`).join(',')}}`;
 return JSON.stringify(value);
}
export function memoryDigest(owner:string,operation:string,target:string|null,data:unknown):string {
 return createHash('sha256').update(canonical({owner,operation,target,data})).digest('hex');
}
export function contentFingerprint(content:string):string {
 const normalized=normalizeMemoryText(content);
 return createHash('sha256').update(normalized).digest('hex');
}

export function normalizeMemoryText(text:string):string{return text.normalize("NFKC").replace(/ي/g,"ی").replace(/ك/g,"ک").replace(/\u200c/g," ").trim().replace(/\s+/g," ").toLowerCase();}
