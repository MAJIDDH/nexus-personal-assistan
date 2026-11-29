import {MEMORY_CATEGORIES,type MemoryContextRecord} from './memory-context';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { contentFingerprint, memoryDigest, MemoryOperation, validateMemoryOperation, normalizeMemoryText } from './memory-validation';

type Queryable={query:(sql:string,values?:unknown[])=>Promise<{rows:Record<string,any>[];rowCount:number|null}>};
const CATEGORIES:readonly string[]=MEMORY_CATEGORIES;
@Injectable()
export class MemoryService {
 constructor(private readonly database:DatabaseService){}
 private table(kind:'memory'|'conversation'){return kind==='memory'?'structured_memories':'memory_conversations';}
 private async owned(owner:string,kind:'memory'|'conversation',id:string,db:Queryable=this.database,lock=false){
  const result=await db.query(`SELECT * FROM ${this.table(kind)} WHERE owner_id=$1 AND id=$2${lock?' FOR UPDATE':''}`,[owner,id]);
  if(!result.rows[0])throw new NotFoundException('رکورد حافظه یافت نشد.');return result.rows[0];
 }
 private async source(owner:string,data:Record<string,any>,db:Queryable=this.database){
  if(data.source_type==='conversation'){
   const source=await this.owned(owner,'conversation',data.source_conversation_id,db);
   if(new Date(source.expires_at).getTime()<=Date.now())throw new ConflictException('ابتدا مهلت منبع گفتگو را با تأیید تمدید کنید.');
   if(source.sensitivity==='sensitive'&&data.sensitivity!=='sensitive')throw new BadRequestException('خلاصه یا ارجاعِ گفتگوی حساس نمی‌تواند غیرحساس ذخیره شود.');
  }
  if(data.source_type==='task'){
   const result=await db.query('SELECT task_id FROM task_ownership WHERE owner_id=$1 AND task_id=$2',[owner,data.source_task_id]);
   if(!result.rows.length)throw new NotFoundException('منبع وظیفه متعلق به این کاربر یافت نشد.');
  }
 }
 private async conflicts(owner:string,target:string|null,value:Record<string,any>,db:Queryable=this.database,lock=false){
  const subject=value.subject_key===undefined?null:normalizeMemoryText(value.subject_key);
  let previous:Record<string,any>|undefined;
  if(value.supersedes_id){
   previous=await this.owned(owner,'memory',value.supersedes_id,db,lock);
   if(previous.version!==value.supersedes_version||previous.status==='superseded'||previous.subject_key!==subject)throw new ConflictException('نسخه یا موضوع حافظهٔ قبلی تغییر کرده است؛ انتخاب جایگزینی را دوباره بررسی کنید.');
  }
  if(subject){
   const found=await db.query("SELECT id FROM structured_memories WHERE owner_id=$1 AND subject_key=$2 AND status<>'superseded' AND ($3::uuid IS NULL OR id<>$3) LIMIT 1",[owner,subject,target]);
   if(found.rows.some(row=>row.id!==value.supersedes_id))throw new ConflictException('برای این موضوع حافظهٔ دیگری وجود دارد؛ اصلاح همان رکورد یا جایگزینی صریح با شناسه و نسخه را انتخاب کنید.');
  }
  return previous;
 }
 async cancel(owner:string,id:string){
  return this.database.transaction(async client=>{
   const result=await client.query('UPDATE memory_approvals SET cancelled_at=now() WHERE owner_id=$1 AND id=$2 AND used_at IS NULL AND cancelled_at IS NULL RETURNING operation,target_id',[owner,id]);
   if(!result.rows[0])throw new NotFoundException('تأیید قابل لغو یافت نشد؛ نتیجهٔ سرور را بررسی کنید.');
   const row=result.rows[0];await client.query("INSERT INTO memory_audit_events(owner_id,entity_type,entity_id,action,metadata) VALUES($1,$2,$3,'approval_cancelled',$4::jsonb)",[owner,row.operation.startsWith('memory.')?'memory':'conversation',row.target_id??id,JSON.stringify({operation:row.operation})]);
   return {id,cancelled:true};
  });
 }
 async prepare(owner:string,operation:MemoryOperation,target:string|null,data:unknown){
  const value=validateMemoryOperation(operation,data);
  const kind=operation.startsWith('memory.')?'memory':'conversation';
  if(operation.endsWith('.create')){if(target)throw new BadRequestException('ایجاد رکورد شناسهٔ مقصد ندارد.');}
  else {if(!target)throw new BadRequestException('شناسهٔ مقصد لازم است.');const current=await this.owned(owner,kind,target);if(current?.version!==value.version)throw new ConflictException('نسخه تغییر کرده است؛ دوباره بخوانید و تأیید تازه بگیرید.');}
  if(operation==='conversation.append'){const current=await this.owned(owner,'conversation',target!);if(current.sensitivity==='sensitive'&&value.sensitive_consent!==true)throw new BadRequestException('افزودن پیام حساس به رضایت مشخص نیاز دارد.');}
  await this.source(owner,value);
  if(operation==='memory.create'||operation==='memory.update')await this.conflicts(owner,target,value);
  const digest=memoryDigest(owner,operation,target,value);
  const result=await this.database.query('INSERT INTO memory_approvals(owner_id,operation,target_id,payload_digest) VALUES($1,$2,$3,$4) RETURNING id,expires_at',[owner,operation,target,digest]);
  return {...result.rows[0],operation,target_id:target,data:value,requires_confirmation:true,
   summary:'هنوز ذخیره نشده است. محتوای زیر و حساسیت آن را بررسی و فقط در صورت رضایت تأیید کنید.'};
 }
 async mutate(owner:string,operation:MemoryOperation,target:string|null,approval:string,data:unknown){
  const value=validateMemoryOperation(operation,data);
  const kind=operation.startsWith('memory.')?'memory':'conversation';
  try{return await this.database.transaction(async client=>{
   let current:Record<string,any>|undefined;
   if(!operation.endsWith('.create')){if(!target)throw new BadRequestException('شناسه لازم است.');current=await this.owned(owner,kind,target,client,true);if(current?.version!==value.version)throw new ConflictException('نسخه تغییر کرده است؛ تأیید قبلی معتبر نیست.');}
   const consumed=await client.query(`UPDATE memory_approvals SET used_at=now() WHERE id=$1 AND owner_id=$2 AND operation=$3
    AND target_id IS NOT DISTINCT FROM $4::uuid AND payload_digest=$5 AND used_at IS NULL AND cancelled_at IS NULL AND expires_at>now() RETURNING id`,
    [approval,owner,operation,target,memoryDigest(owner,operation,target,value)]);
   if(consumed.rowCount!==1)throw new ConflictException('تأیید معتبر، تازه و منطبق با همین محتوا لازم است؛ هیچ داده‌ای ذخیره نشد.');
   if(operation==='conversation.append'&&current?.sensitivity==='sensitive'&&value.sensitive_consent!==true)throw new BadRequestException('افزودن پیام حساس به رضایت مشخص نیاز دارد.');
   if(operation==='memory.update'&&current?.status==='superseded')throw new ConflictException('نسخهٔ جایگزین‌شده قابل بازنویسی نیست؛ نسخهٔ فعال را اصلاح کنید.');
   await this.source(owner,value,client);
   let record:Record<string,any>;
   if(operation==='memory.create'||operation==='memory.update'){
    const previous=await this.conflicts(owner,target,value,client,true);
    if(previous)await client.query("UPDATE structured_memories SET status='superseded',version=version+1,updated_at=now() WHERE owner_id=$1 AND id=$2",[owner,previous.id]);
    const fields=[value.category,value.content,value.sensitivity,value.source_type,value.source_reference,value.source_conversation_id??null,contentFingerprint(value.content),value.retention_days,
     value.status??current?.status??'draft',value.subject_key===undefined?null:normalizeMemoryText(value.subject_key),value.source_task_id??null,value.long_term===true,value.sensitive_consent===true?new Date():null];
    const result=operation==='memory.create'
     ?await client.query(`INSERT INTO structured_memories(owner_id,category,content,sensitivity,source_type,source_reference,source_conversation_id,content_hash,expires_at,status,subject_key,source_task_id,long_term,sensitive_consent_at,supersedes_id)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,now()+$9*interval '1 day',$10,$11,$12,$13,$14,$15) RETURNING *`,[owner,...fields,value.supersedes_id??null])
     :await client.query(`UPDATE structured_memories SET category=$3,content=$4,sensitivity=$5,source_type=$6,source_reference=$7,source_conversation_id=$8,
       content_hash=$9,expires_at=now()+$10*interval '1 day',status=$11,subject_key=$12,source_task_id=$13,long_term=$14,sensitive_consent_at=$15,
       version=version+1,updated_at=now() WHERE owner_id=$1 AND id=$2 AND version=$16 RETURNING *`,[owner,target,...fields,value.version]);
    record=result.rows[0];
    if(previous)await client.query("INSERT INTO memory_audit_events(owner_id,entity_type,entity_id,action,metadata) VALUES($1,'memory',$2,'updated',$3::jsonb)",[owner,previous.id,JSON.stringify({version:previous.version+1,status:'superseded',superseded_by:record.id})]);
   }else if(operation==='conversation.create'){
    const result=await client.query(`INSERT INTO memory_conversations(owner_id,title,sensitivity,expires_at,long_term,sensitive_consent_at) VALUES($1,$2,$3,now()+$4*interval '1 day',$5,$6) RETURNING *`,[owner,value.title,value.sensitivity,value.retention_days,value.long_term===true,value.sensitive_consent===true?new Date():null]);
    record=result.rows[0];await this.appendMessages(client,owner,record.id,value.messages);
   }else if(operation==='conversation.append'){
    const count=await client.query('SELECT count(*)::integer AS count FROM memory_messages WHERE owner_id=$1 AND conversation_id=$2',[owner,target]);
    if(count.rows[0].count+value.messages.length>200)throw new BadRequestException('سقف ۲۰۰ پیام این گفتگو پر شده است.');
    await this.appendMessages(client,owner,target!,value.messages);
    const result=await client.query('UPDATE memory_conversations SET version=version+1,updated_at=now() WHERE owner_id=$1 AND id=$2 RETURNING *',[owner,target]);record=result.rows[0];
   }else if(operation==='conversation.update'){
    const result=await client.query(`UPDATE memory_conversations SET title=$3,sensitivity=$4,expires_at=now()+$5*interval '1 day',long_term=$6,sensitive_consent_at=$7,version=version+1,updated_at=now() WHERE owner_id=$1 AND id=$2 RETURNING *`,[owner,target,value.title,value.sensitivity,value.retention_days,value.long_term===true,value.sensitive_consent===true?new Date():null]);record=result.rows[0];
   }else{
    if(kind==='conversation'){const linked=await client.query('SELECT id FROM structured_memories WHERE owner_id=$1 AND source_conversation_id=$2 LIMIT 1',[owner,target]);if(linked.rows.length)throw new ConflictException('ابتدا حافظه‌های وابسته به این گفتگو را ویرایش یا با تأیید جداگانه حذف کنید.');}
    const result=await client.query(`DELETE FROM ${this.table(kind)} WHERE owner_id=$1 AND id=$2 RETURNING id,version`,[owner,target]);record={...result.rows[0],deleted:true};
   }
   if(!record)throw new ConflictException('رکورد هم‌زمان تغییر کرده است.');
   const action=operation.endsWith('.create')?'created':operation.endsWith('.delete')?'deleted':operation.endsWith('.append')?'messages_appended':'updated';
   // Deliberately omit titles, content, source text and before/after bodies from audit.
   await client.query(`INSERT INTO memory_audit_events(owner_id,entity_type,entity_id,action,metadata) VALUES($1,$2,$3,$4,$5::jsonb)`,
    [owner,kind,record.id,action,JSON.stringify({version:record.version,previous_version:current?.version??null,category:record.category??null,sensitivity:record.sensitivity??current?.sensitivity??null,status:record.status??null,long_term:record.long_term??null,retention_days:value.retention_days??null,sensitive_consent:value.sensitive_consent===true,supersedes_id:record.supersedes_id??null,message_count:value.messages?.length??0})]);
   return record;
  });}catch(error){if((error as {code?:string}).code==='23505')throw new ConflictException('حافظهٔ تکراری یا تعارض موضوع برای این کاربر وجود دارد؛ رکورد فعال را بررسی و صریحاً اصلاح یا جایگزین کنید.');if((error as {code?:string}).code==='23503')throw new NotFoundException('منبع گفتگو یافت نشد یا متعلق به این کاربر نیست.');throw error;}
 }
 private async appendMessages(client:Queryable,owner:string,conversation:string,messages:Array<{role:string;content:string}>){
  for(const message of messages)await client.query('INSERT INTO memory_messages(owner_id,conversation_id,role,content) VALUES($1,$2,$3,$4)',[owner,conversation,message.role,message.content]);
 }
 async list(owner:string,kind:'memory'|'conversation',limit:number,q='',category?:string){
  if(category&&!CATEGORIES.includes(category))throw new BadRequestException('دستهٔ حافظه نامعتبر است.');
  if(kind==='conversation')return (await this.database.query(`SELECT *,expires_at<=now() AS expired FROM memory_conversations WHERE owner_id=$1 ORDER BY updated_at DESC,id LIMIT $2`,[owner,limit])).rows;
  return (await this.database.query(`SELECT *,expires_at<=now() AS expired FROM structured_memories WHERE owner_id=$1 AND ($2::text IS NULL OR category=$2)
    AND (position(lower($3) in lower(replace(replace(replace(content,'ي','ی'),'ك','ک'),chr(8204),' ')))>0 OR $3='') ORDER BY updated_at DESC,id LIMIT $4`,[owner,category??null,normalizeMemoryText(q),limit])).rows;
 }
 async get(owner:string,kind:'memory'|'conversation',id:string){
  const record=await this.owned(owner,kind,id);
  if(new Date(record.expires_at).getTime()<=Date.now())throw new NotFoundException('رکورد منقضی شده است.');
  if(kind==='conversation')record.messages=(await this.database.query(`SELECT id,role,content,ordinal,created_at FROM memory_messages WHERE owner_id=$1 AND conversation_id=$2 ORDER BY ordinal DESC LIMIT 50`,[owner,id])).rows.reverse();
  return record;
 }
 async audit(owner:string,limit:number){return (await this.database.query('SELECT id,entity_type,entity_id,action,metadata,occurred_at FROM memory_audit_events WHERE owner_id=$1 ORDER BY id DESC LIMIT $2',[owner,limit])).rows;}
 async context(owner:string,message:string):Promise<MemoryContextRecord[]>{
  const terms=[...new Set(normalizeMemoryText(message).match(/[\p{L}\p{N}]{2,}/gu)??[])].slice(0,8);
  if(!terms.length)return [];
  const result=await this.database.query<MemoryContextRecord>(`SELECT id,category,left(content,700) AS content,source_type,source_reference,source_conversation_id,source_task_id FROM structured_memories
    WHERE owner_id=$1 AND sensitivity='standard' AND status='confirmed' AND expires_at>now() AND EXISTS(SELECT 1 FROM unnest($2::text[]) term WHERE position(term in lower(replace(replace(replace(content,'ي','ی'),'ك','ک'),chr(8204),' ')))>0)
    AND (source_type<>'conversation' OR EXISTS(SELECT 1 FROM memory_conversations c WHERE c.owner_id=structured_memories.owner_id AND c.id=source_conversation_id AND c.sensitivity='standard' AND c.expires_at>now()))
    AND (source_type<>'task' OR EXISTS(SELECT 1 FROM task_ownership o WHERE o.owner_id=structured_memories.owner_id AND o.task_id=source_task_id))
    ORDER BY updated_at DESC,id LIMIT 4`,[owner,terms]);
  const bounded:MemoryContextRecord[]=[];for(const memory of result.rows){if(JSON.stringify([...bounded,memory]).length>3200)break;bounded.push(memory);}return bounded;
 }
}
