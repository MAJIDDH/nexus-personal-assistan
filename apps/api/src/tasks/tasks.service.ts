import {BadRequestException,ConflictException,Injectable,NotFoundException,UnauthorizedException} from '@nestjs/common';
import {DatabaseService} from '../database/database.service';
import {memoryDigest} from '../memory/memory-validation';
import {parseInput,parseStatus} from './task-validation';
import type {PoolClient} from 'pg';
import {createHmac,randomBytes,timingSafeEqual} from 'node:crypto';
export const TASK_PROJECTS = ['personal', 'nexus', 'golddyousefi', 'bache-mahal'] as const;
export type TaskProject = (typeof TASK_PROJECTS)[number];
export const TASK_STATUSES = ['open', 'in_progress', 'completed', 'cancelled'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export type TaskRecord = {
  id: string; title: string; description: string; project_key: TaskProject;
  importance: number; urgency: number; due_at: Date | null; status: TaskStatus;
  priority_score: number; created_at: Date; updated_at: Date; completed_at: Date | null;
};
export type CreateTaskInput = {
  title: string; description: string; project_key: TaskProject;
  importance: number; urgency: number; due_at: string | null;
};
export type UpdateTaskInput = Partial<CreateTaskInput>;
export type TaskReadFilter='open'|'high'|'today'|'overdue'|'summary'|'planning';
export type TaskReadPage={items:TaskRecord[];total:number;limit:10;offset:number;asOf:string;hasPrevious:boolean;nextCursor:string|null;highTotal:number;todayTotal:number};
type ReadCursor={owner:string;filter:TaskReadFilter;asOf:string;start:number;end:number;selectedDay?:true;revision:string;offset:number;last:{id:string;score:number;due:string|null}};

export const TASK_SELECT = `id, title, description, project_key, importance, urgency, due_at, status,
  (importance * 2 + urgency * 2 + CASE WHEN due_at IS NOT NULL AND due_at <= now() THEN 5
    WHEN due_at IS NOT NULL AND due_at <= now() + interval '24 hours' THEN 3 ELSE 0 END) AS priority_score,
  created_at, updated_at, completed_at`;

export type TaskOperation='task.create'|'task.update'|'task.status';
const operations=['task.create','task.update','task.status'];
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function taskOwner(owner?:string):string{if(!owner||!uuid.test(owner))throw new UnauthorizedException('کلید دسترسی محلی لازم است.');return owner;}
@Injectable()
export class TasksService {
 private readonly readCursorKey=randomBytes(32); // Ephemeral read integrity, never write authority or persisted configuration.
 constructor(private readonly database:DatabaseService){}
 private cursor(value:ReadCursor){const body=Buffer.from(JSON.stringify(value)).toString('base64url');return body+'.'+createHmac('sha256',this.readCursorKey).update(body).digest('base64url');}
 private parseCursor(token:string,owner:string,filter:TaskReadFilter,now:Date):ReadCursor{
  try{
   if(typeof token!=='string'||token.length>2048||!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token))throw Error();const [body,signature,...extra]=token.split('.');
   const expected=createHmac('sha256',this.readCursorKey).update(body).digest(),actual=Buffer.from(signature,'base64url');
   if(extra.length||actual.toString('base64url')!==signature||actual.length!==expected.length||!timingSafeEqual(actual,expected))throw Error();
   const value=JSON.parse(Buffer.from(body,'base64url').toString()) as ReadCursor;
   if(value.owner!==owner||value.filter!==filter||!Number.isFinite(Date.parse(value.asOf))||+now<Date.parse(value.asOf)||+now-Date.parse(value.asOf)>600000||!Number.isSafeInteger(value.offset)||value.offset<1||!uuid.test(value.last.id)||!Number.isInteger(value.last.score)||!Number.isFinite(value.start)||!Number.isFinite(value.end))throw Error();
   return value;
  }catch{throw new BadRequestException('صفحه نامعتبر یا منقضی است؛ گزارش را از ابتدا بگیرید.');}
 }
 /** A single statement supplies a consistent count + page. Filtering always precedes LIMIT. */
 async read(owner:string,filter:TaskReadFilter,cursor:string|undefined,now:Date,range:{start:number;end:number},client?:PoolClient,strictRange=false):Promise<TaskReadPage>{
  taskOwner(owner);
  const filters:Record<TaskReadFilter,string>={open:"status='open'",high:"status IN ('open','in_progress') AND priority_score>=16",today:"status IN ('open','in_progress') AND due_at>=$3::timestamptz AND due_at<$4::timestamptz",overdue:"status IN ('open','in_progress') AND due_at<$2::timestamptz",planning:"status IN ('open','in_progress') AND (due_at<$4::timestamptz OR priority_score>=16)",summary:"status IN ('open','in_progress')"};
  if(!Object.hasOwn(filters,filter)||!Number.isFinite(+now)||!Number.isFinite(range.start)||!Number.isFinite(range.end)||range.start>=range.end)throw new BadRequestException('فیلتر یا زمان گزارش نامعتبر است.');
  const previous=cursor===undefined?undefined:this.parseCursor(cursor,owner,filter,now),asOf=previous?.asOf??now.toISOString(),start=previous?.start??range.start,end=previous?.end??range.end;
  if(previous&&(!!previous.selectedDay!==strictRange||strictRange&&(previous.start!==range.start||previous.end!==range.end)))throw new BadRequestException('صفحه متعلق به روز دیگری است؛ گزارش را از ابتدا بگیرید.');
  const select=TASK_SELECT.replace(/now\(\)/g,'$2::timestamptz');
  const query:DatabaseService['query']=client?client.query.bind(client):this.database.query.bind(this.database);
  const {rows}=await query<{items:TaskRecord[];total:number;high_total:number;today_total:number;revision:string}>(`WITH owned AS (
   SELECT ${select},o.version FROM tasks JOIN task_ownership o ON o.task_id=tasks.id WHERE o.owner_id=$1
  ), filtered AS (SELECT * FROM owned WHERE ${filters[filter]}), stats AS (
   SELECT count(*)::integer AS total,count(*) FILTER(WHERE priority_score>=16)::integer AS high_total,
    count(*) FILTER(WHERE due_at>=$3::timestamptz AND due_at<$4::timestamptz)::integer AS today_total FROM filtered
  ), page AS (
   SELECT * FROM filtered WHERE $5::uuid IS NULL OR priority_score<$6::integer OR (priority_score=$6::integer AND (
    ($7::timestamptz IS NOT NULL AND (due_at>$7::timestamptz OR due_at IS NULL)) OR (due_at IS NOT DISTINCT FROM $7::timestamptz AND id>$5::uuid)))
   ORDER BY priority_score DESC,due_at ASC NULLS LAST,id ASC LIMIT 11
  ) SELECT stats.*,(SELECT md5(coalesce(string_agg(id::text||':'||version::text,',' ORDER BY id),'')) FROM owned) AS revision,
   coalesce((SELECT jsonb_agg(to_jsonb(page) ORDER BY priority_score DESC,due_at ASC NULLS LAST,id ASC) FROM page),'[]'::jsonb) AS items FROM stats`,
   [owner,asOf,new Date(start).toISOString(),new Date(end).toISOString(),previous?.last.id??null,previous?.last.score??0,previous?.last.due??null]);
  const result=rows[0];if(previous&&previous.revision!==result.revision)throw new ConflictException('وظایف تغییر کرده‌اند؛ گزارش را از ابتدا بگیرید.');
  const items=result.items.slice(0,10),offset=previous?.offset??0,last=items.at(-1),lastDue=last?.due_at as Date|string|null|undefined;
  return {items,total:result.total,limit:10,offset,asOf,hasPrevious:!!previous,highTotal:result.high_total,todayTotal:result.today_total,
   nextCursor:result.items.length>10&&last?this.cursor({owner,filter,asOf,start,end,...(strictRange?{selectedDay:true as const}:{}),revision:result.revision,offset:offset+items.length,last:{id:last.id,score:last.priority_score,due:typeof lastDue==='string'?lastDue:lastDue?lastDue.toISOString():null}}):null};
 }
 /** All pages share one MVCC snapshot, including concurrent task writes. Bounded read only. */
 async dailyCandidates(owner:string,now:Date,range:{start:number;end:number},filter:'planning'|'today'='planning'){
  taskOwner(owner);
  return this.database.transaction(async client=>{
   await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
   await client.query("SET LOCAL statement_timeout='3000ms'");
   const items:TaskRecord[]=[];let cursor:string|undefined,total=0;const deadline=Date.now()+2500;
   for(let pageNumber=0;pageNumber<100;pageNumber++){
    const page=await this.read(owner,filter,cursor,now,range,client);total=page.total;items.push(...page.items);
    if(!page.nextCursor)return {items,total,complete:true};
    cursor=page.nextCursor;if(Date.now()>=deadline)break;
   }
   return {items,total,complete:false};
  });
 }
 private validate(operation:string,data:unknown){
  if(!operations.includes(operation))throw new BadRequestException('عملیات وظیفه پشتیبانی نمی‌شود.');
  return operation==='task.status'?parseStatus(data):parseInput(data,operation==='task.update');
 }
 private async owned(id:string,owner:string,db:{query:(sql:string,values?:unknown[])=>Promise<{rows:any[];rowCount:number|null}>}=this.database,lock=false):Promise<any>{
  if(!uuid.test(id))throw new BadRequestException('شناسه کامل لازم است.');
  const result=await db.query(`SELECT tasks.*,o.version FROM tasks JOIN task_ownership o ON o.task_id=tasks.id WHERE tasks.id=$1 AND o.owner_id=$2${lock?' FOR UPDATE OF tasks,o':''}`,[id,owner]);
  if(!result.rows[0])throw new NotFoundException('وظیفه یافت نشد.');return result.rows[0];
 }
 async list(project?:string,status?:string,owner?:string):Promise<TaskRecord[]>{
  taskOwner(owner);
  if(project&&!TASK_PROJECTS.includes(project as TaskProject))throw new BadRequestException('project is not supported.');
  if(status&&!TASK_STATUSES.includes(status as TaskStatus))throw new BadRequestException('status is not supported.');
  return (await this.database.query<TaskRecord>(`SELECT ${TASK_SELECT},o.version FROM tasks JOIN task_ownership o ON o.task_id=tasks.id
   WHERE ($1::text IS NULL OR project_key=$1) AND ($2::text IS NULL OR status=$2) AND o.owner_id=$3
   ORDER BY CASE WHEN due_at<now() AND status IN ('open','in_progress') THEN 0 ELSE 1 END,priority_score DESC,due_at ASC NULLS LAST,created_at DESC LIMIT 200`,[project??null,status??null,owner])).rows;
 }
 async get(id:string,owner:string){taskOwner(owner);await this.owned(id,owner);return (await this.database.query(`SELECT ${TASK_SELECT},o.version FROM tasks JOIN task_ownership o ON o.task_id=tasks.id WHERE tasks.id=$1 AND o.owner_id=$2`,[id,owner])).rows[0];}
 private checkTransition(current:any,data:any){const allowed:Record<string,string[]>={open:['in_progress','completed','cancelled'],in_progress:['open','completed','cancelled'],completed:[],cancelled:[]};if(!allowed[current.status]?.includes(data.status))throw new BadRequestException('این تغییر وضعیت مجاز نیست.');}
 async prepare(owner:string,operation:TaskOperation,target:string|null,data:unknown){
  taskOwner(owner);const value=this.validate(operation,data);let version=0;let current:any;
  if(operation==='task.create'){if(target)throw new BadRequestException('ایجاد شناسه مقصد ندارد.');}
  else {if(!target)throw new BadRequestException('شناسه کامل لازم است.');current=await this.owned(target,owner);version=current.version;if(operation==='task.status')this.checkTransition(current,value);else if(!['open','in_progress'].includes(current.status))throw new BadRequestException('وظیفه نهایی قابل ویرایش نیست.');}
  const result=await this.database.query(`INSERT INTO task_approvals(owner_id,operation,target_id,expected_version,payload_digest) VALUES($1,$2,$3,$4,$5) RETURNING id,expires_at`,[owner,operation,target,version,memoryDigest(owner,operation,target,{data:value,version})]);
  return {...result.rows[0],operation,target_id:target,version,data:value,requires_confirmation:true,summary:`پیش‌نمایش معتبر سرور؛ هنوز اجرا نشده است.\nعملیات: ${operation}\n${current?'وظیفه: '+current.title+'\nشناسه: '+target+'\nنسخه: '+version+'\n':''}${JSON.stringify(value,null,2)}\nموعدها قطعی و به وقت UTC هستند؛ منطقهٔ فرمان‌های نسبی Asia/Tehran است.`};
 }
 async cancel(owner:string,id:string){taskOwner(owner);if(!uuid.test(id))throw new BadRequestException('شناسه تأیید نامعتبر است.');const result=await this.database.query('UPDATE task_approvals SET cancelled_at=now() WHERE id=$1 AND owner_id=$2 AND used_at IS NULL AND cancelled_at IS NULL RETURNING id',[id,owner]);if(!result.rows[0])throw new NotFoundException('تأیید قابل لغو یافت نشد.');return {id,cancelled:true};}
 async create(input:CreateTaskInput,owner?:string,approval?:string){return this.mutate(taskOwner(owner),'task.create',null,approval,input);}
 async update(id:string,input:UpdateTaskInput,owner?:string,approval?:string){return this.mutate(taskOwner(owner),'task.update',id,approval,input);}
 async transition(id:string,status:TaskStatus,owner?:string,approval?:string){return this.mutate(taskOwner(owner),'task.status',id,approval,{status});}
 private async mutate(owner:string,operation:TaskOperation,target:string|null,approval:string|undefined,data:unknown):Promise<any>{
  const value:any=this.validate(operation,data);if(!approval||!uuid.test(approval))throw new BadRequestException('تأیید صریح و معتبر سرور لازم است.');
  return this.database.transaction(async client=>{
   const current=target?await this.owned(target,owner,client,true):null,version=current?.version??0;
   const consumed=await client.query(`UPDATE task_approvals SET used_at=now() WHERE id=$1 AND owner_id=$2 AND operation=$3 AND target_id IS NOT DISTINCT FROM $4::uuid AND expected_version=$5 AND payload_digest=$6 AND used_at IS NULL AND cancelled_at IS NULL AND expires_at>now() RETURNING id`,[approval,owner,operation,target,version,memoryDigest(owner,operation,target,{data:value,version})]);
   if(consumed.rowCount!==1)throw new ConflictException('تأیید منقضی، مصرف‌شده، لغوشده یا نامنطبق است؛ پیش‌نمایش تازه بگیرید.');
   await client.query("SELECT set_config('nexus.owner_id',$1,true)",[owner]);
   let result;
   if(operation==='task.create'){
    result=await client.query(`INSERT INTO tasks(title,description,project_key,importance,urgency,due_at) VALUES($1,$2,$3,$4,$5,$6) RETURNING ${TASK_SELECT}`,[value.title,value.description,value.project_key,value.importance,value.urgency,value.due_at]);
    await client.query('INSERT INTO task_ownership(task_id,owner_id) VALUES($1,$2)',[result.rows[0].id,owner]);
   }else if(operation==='task.status'){
    this.checkTransition(current,value);
    result=await client.query(`UPDATE tasks SET status=$2,updated_at=now(),completed_at=CASE WHEN $2='completed' THEN now() ELSE NULL END WHERE id=$1 RETURNING ${TASK_SELECT}`,[target,value.status]);
   }else{
    if(!['open','in_progress'].includes(current.status))throw new BadRequestException('وظیفه نهایی قابل ویرایش نیست.');
    result=await client.query(`UPDATE tasks SET title=coalesce($2,title),description=coalesce($3,description),project_key=coalesce($4,project_key),importance=coalesce($5,importance),urgency=coalesce($6,urgency),due_at=CASE WHEN $7::boolean THEN $8::timestamptz ELSE due_at END,updated_at=now() WHERE id=$1 RETURNING ${TASK_SELECT}`,[target,value.title??null,value.description??null,value.project_key??null,value.importance??null,value.urgency??null,Object.hasOwn(value,'due_at'),value.due_at??null]);
   }
   if(target)await client.query('UPDATE task_ownership SET version=version+1 WHERE task_id=$1 AND owner_id=$2',[target,owner]);
   return {...result.rows[0],version:version+1};
  });
 }
}
