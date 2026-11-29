import {ConflictException,Injectable,NotFoundException,ServiceUnavailableException} from '@nestjs/common';
import {DatabaseService} from '../database/database.service';
import type {PoolClient} from 'pg';
import {AgentRun,RunScope,RunStore} from './autonomous-contract';
/** No DDL/auto-migration. Missing proposed schema fails closed. Every transition and its audit commit together. */
@Injectable()
export class PostgresRunStore implements RunStore{
 constructor(private readonly db:DatabaseService){}
 private async safe<T>(work:()=>Promise<T>){try{return await work();}catch(e){if((e as {code?:string}).code==='42P01')throw new ServiceUnavailableException('زیرساخت پایدار عامل هنوز فعال نیست؛ طرح migration نیازمند تأیید مالک است.');if(['55P03','57014'].includes((e as {code?:string}).code??''))throw new ServiceUnavailableException('قفل یا مهلت checkpoint آماده نیست؛ وضعیت را دوباره بخوانید.');throw e;}}
 private async audit(client:PoolClient,run:AgentRun,action:string){await client.query(`INSERT INTO audit_events(entity_type,entity_id,action,actor,source,before_data,after_data) VALUES('agent_run',$1,$2,$3,'local-agent',NULL,$4::jsonb)`,[run.id,action,run.owner,JSON.stringify({version:run.version,mode:run.mode,state:run.state,phase:run.phase,steps:run.steps,plans:run.plans,evidenceCount:run.observations.length})]);}
 async create(run:AgentRun){return this.safe(()=>this.db.transaction(async client=>{
  await client.query(`SET LOCAL lock_timeout='3s'`);await client.query(`SET LOCAL statement_timeout='5s'`);
  await client.query(`SELECT pg_advisory_xact_lock(hashtextextended($1,0))`,['agent-run:'+run.owner]);
  const existing=await client.query(`SELECT document FROM agent_runs WHERE owner_id=$1 AND request_id=$2`,[run.owner,run.requestId]);
  if(existing.rows.length){const old=existing.rows[0].document as AgentRun;if(old.digest!==run.digest||old.session!==run.session)throw new ConflictException('شناسهٔ درخواست با هدف یا نشست دیگری استفاده شده است.');return old;}
  const count=await client.query(`SELECT count(*)::int AS n FROM agent_runs WHERE owner_id=$1 AND state IN ('running','paused','awaiting_owner','unknown')`,[run.owner]);if(count.rows[0].n>=5)throw new ConflictException('سقف اجراهای باز پر شده است؛ ابتدا اجراهای قبلی را بررسی کنید.');
  const time=await client.query(`SELECT floor(extract(epoch FROM clock_timestamp())*1000)::float8 AS now`);const now=Number(time.rows[0].now);run.createdAt=now;run.updatedAt=now;run.deadline=now+60000;
  await client.query(`INSERT INTO agent_runs(id,owner_id,session_id,request_id,state,version,document) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb)`,[run.id,run.owner,run.session,run.requestId,run.state,run.version,JSON.stringify(run)]);await this.audit(client,run,'created');return run;
 }));}
 async read(scope:RunScope,id:string){return this.safe(async()=>{const result=await this.db.query(`SELECT document FROM agent_runs WHERE id=$1 AND owner_id=$2 AND session_id=$3`,[id,scope.owner,scope.session]);if(!result.rows.length)throw new NotFoundException('اجرا در این نشست یافت نشد.');return result.rows[0].document as AgentRun;});}
 async change(scope:RunScope,id:string,change:(run:AgentRun,now:number)=>void){return this.safe(()=>this.db.transaction(async client=>{
  await client.query(`SET LOCAL lock_timeout='3s'`);await client.query(`SET LOCAL statement_timeout='5s'`);
  const result=await client.query(`SELECT document FROM agent_runs WHERE id=$1 AND owner_id=$2 AND session_id=$3 FOR UPDATE`,[id,scope.owner,scope.session]);if(!result.rows.length)throw new NotFoundException('اجرا در این نشست یافت نشد.');const run=result.rows[0].document as AgentRun,before=JSON.stringify(run);
  const time=await client.query(`SELECT floor(extract(epoch FROM clock_timestamp())*1000)::float8 AS now`);const now=Number(time.rows[0].now);change(run,now);
  if(JSON.stringify(run)!==before){run.version++;run.updatedAt=now;await client.query(`UPDATE agent_runs SET state=$2,version=$3,document=$4::jsonb,updated_at=clock_timestamp() WHERE id=$1`,[id,run.state,run.version,JSON.stringify(run)]);await this.audit(client,run,'checkpoint');}return run;
 }));}
}
