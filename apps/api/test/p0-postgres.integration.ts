/** Self-created synthetic PostgreSQL only; never reads dotenv or primary configuration. */
import 'reflect-metadata';
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync,readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {Pool} from 'pg';
import {ContentIdeasService} from '../src/content-ideas/content-ideas.service';
async function main(){
 const token=randomUUID().replace(/-/g,''),name='nexus-p0-'+token,network=name+'-net',volume=name+'-data',label='nexus.p0-test';
 const docker=(args:string[])=>execFileSync('docker',args,{encoding:'utf8',stdio:'pipe'}).trim();
 let container='',net=false,vol=false,pool:Pool|undefined,checks=0;
 const pass=(s:string)=>{checks++;console.log('PASS '+s)};
 try{
  docker(['network','create','--label',label+'='+token,network]);net=true;docker(['volume','create','--label',label+'='+token,volume]);vol=true;
  const password=randomBytes(28).toString('hex');
  container=docker(['run','-d','--pull=never','--name',name,'--label',label+'='+token,'--network',network,'--mount','type=volume,source='+volume+',target=/var/lib/postgresql/data','-p','127.0.0.1::5432','-e','POSTGRES_USER=p0_test','-e','POSTGRES_PASSWORD='+password,'-e','POSTGRES_DB=p0_test','postgres:16-alpine']);
  const info=JSON.parse(docker(['inspect',name]))[0];assert.deepEqual(info.Mounts.map((m:any)=>m.Name),[volume]);assert.deepEqual(Object.keys(info.NetworkSettings.Networks),[network]);
  const port=Number(info.NetworkSettings.Ports['5432/tcp'][0].HostPort);pool=new Pool({host:'127.0.0.1',port,user:'p0_test',password,database:'p0_test',max:4});const p=pool;
  for(let i=0;;i++){try{await p.query('SELECT 1');break}catch(e){if(i>120)throw e;await new Promise(r=>setTimeout(r,250))}}
  const dir=resolve(__dirname,'../src/database/migrations'),files=readdirSync(dir).filter(f=>/^\d{3}_[a-z0-9_]+\.sql$/.test(f)).sort();
  for(const file of files.filter(f=>f<'012')){await p.query(readFileSync(resolve(dir,file),'utf8'));await p.query('INSERT INTO schema_migrations(version) VALUES($1)',[file.slice(0,-4)]);}
  const legacy=(await p.query("INSERT INTO content_ideas(title,concept,objective) VALUES('synthetic legacy','preserve exactly','educate') RETURNING *")).rows[0];
  const env={...process.env,DATABASE_URL:`postgresql://p0_test:${password}@127.0.0.1:${port}/p0_test`};
  for(let i=0;i<2;i++)execFileSync(process.execPath,[resolve(__dirname,'../scripts/migrate.cjs')],{env,stdio:'pipe'});
  assert.deepEqual((await p.query('SELECT version FROM schema_migrations ORDER BY version')).rows.map(r=>r.version),files.map(f=>f.slice(0,-4)));pass('migration manifest and repeatable actual runner');
  const kept=(await p.query('SELECT * FROM content_ideas WHERE id=$1',[legacy.id])).rows[0];assert.equal(kept.owner_id,null);delete kept.owner_id;assert.deepEqual(kept,legacy);pass('legacy rows preserved exactly and never guessed an owner');
  const service=new ContentIdeasService({query:(sql:string,args:any[])=>p.query(sql,args)} as any),a=randomUUID(),b=randomUUID(),data={title:'مصنوعی',concept:'فقط آزمایش',objective:'educate' as const};
  const ar=await service.create(data,a),br=await service.create(data,b);assert.deepEqual((await service.list(a)).map(r=>r.id),[ar.id]);assert.deepEqual((await service.list(b)).map(r=>r.id),[br.id]);pass('two-owner lists exclude each other and unowned legacy');
  await assert.rejects(()=>service.updateDraft(br.id,{title:'forged'},a));await assert.rejects(()=>service.submitForReview(br.id,a));assert.equal((await service.list(b))[0].title,data.title);pass('foreign writes denied without mutation');
  assert.equal((await service.updateDraft(ar.id,{title:'اصلاح مصنوعی'},a)).title,'اصلاح مصنوعی');assert.equal((await service.submitForReview(ar.id,a)).status,'in_review');await assert.rejects(()=>service.updateDraft(ar.id,{title:'late'},a));pass('own updates/review preserve draft transition guard');
  await assert.rejects(()=>service.list());await assert.rejects(()=>service.create(data));pass('missing owner fails closed');
  console.log(JSON.stringify({result:'PASS',checks,primaryDatabaseTouched:false}));
 }finally{
  await pool?.end();
  if(container){const i=JSON.parse(docker(['inspect',container]))[0];assert.equal(i.Config.Labels[label],token);docker(['rm','-f',container]);}
  if(vol){const i=JSON.parse(docker(['volume','inspect',volume]))[0];assert.equal(i.Labels[label],token);assert.equal(docker(['ps','-aq','--filter','volume='+volume]),'');docker(['volume','rm',volume]);}
  if(net){const i=JSON.parse(docker(['network','inspect',network]))[0];assert.equal(i.Labels[label],token);assert.equal(Object.keys(i.Containers||{}).length,0);docker(['network','rm',network]);}
 }
}
main().catch(e=>{console.error(e.message);process.exitCode=1});
