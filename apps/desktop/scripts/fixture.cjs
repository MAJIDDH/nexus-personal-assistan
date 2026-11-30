/* Synthetic fixture only. Never loads dotenv or primary database settings. */
const {randomBytes,randomUUID,createHash,createHmac}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const {readFileSync,readdirSync}=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const api=path.resolve(__dirname,'../../api');
const apiRequire=require('node:module').createRequire(path.join(api,'package.json'));
const {Pool}=apiRequire('pg');
const docker=args=>execFileSync('docker',args,{encoding:'utf8',stdio:'pipe'}).trim();
async function createFixture(options={}){
 if(options.model!==undefined&&!['mock','local'].includes(options.model))throw Error('invalid synthetic fixture model');
 const tag=randomUUID().replaceAll('-',''),name='nexus-desktop-'+tag,network=name+'-net',volume=name+'-data',label='nexus.desktop-fixture';
 const password=randomBytes(32).toString('hex'),token=randomBytes(32).toString('hex'),owner=randomUUID();
 let container='',net=false,vol=false,pool,app,port,stage='docker';
 let cleanupPromise;function cleanup(){return cleanupPromise??=(async()=>{
  await app?.close();app=undefined;await pool?.end();pool=undefined;
  if(container){assert.equal(JSON.parse(docker(['inspect',container]))[0].Config.Labels[label],tag);docker(['rm','-f',container]);container='';}
  if(vol){const info=JSON.parse(docker(['volume','inspect',volume]))[0];assert.equal(info.Labels[label],tag);assert.equal(docker(['ps','-aq','--filter','volume='+volume]),'');docker(['volume','rm',volume]);vol=false;}
  if(net){const info=JSON.parse(docker(['network','inspect',network]))[0];assert.equal(info.Labels[label],tag);assert.equal(Object.keys(info.Containers||{}).length,0);docker(['network','rm',network]);net=false;}
 })();}
 try{
  docker(['network','create','--label',label+'='+tag,network]);net=true;
  docker(['volume','create','--label',label+'='+tag,volume]);vol=true;
  container=docker(['run','-d','--pull=never','--name',name,'--label',label+'='+tag,'--network',network,'--mount','type=volume,source='+volume+',target=/var/lib/postgresql/data','-p','127.0.0.1::5432','-e','POSTGRES_USER=desktop_test','-e','POSTGRES_PASSWORD='+password,'-e','POSTGRES_DB=desktop_test','postgres:16-alpine']);
  const info=JSON.parse(docker(['inspect',container]))[0];assert.deepEqual(info.Mounts.map(m=>m.Name),[volume]);assert.deepEqual(Object.keys(info.NetworkSettings.Networks),[network]);
  const pgPort=Number(info.NetworkSettings.Ports['5432/tcp'][0].HostPort);
  const connectionString=`postgresql://desktop_test:${password}@127.0.0.1:${pgPort}/desktop_test`;
  pool=new Pool({connectionString,max:2});
  for(let i=0;;i++){try{await pool.query('SELECT 1');break;}catch{if(i>120)throw Error('synthetic database unavailable');await new Promise(r=>setTimeout(r,250));}}
  stage='migrations';const dir=path.join(api,'src/database/migrations');
  for(const file of readdirSync(dir).filter(f=>/^\d{3}_[a-z0-9_]+\.sql$/.test(f)).sort()){
   await pool.query(readFileSync(path.join(dir,file),'utf8'));await pool.query('INSERT INTO schema_migrations(version) VALUES($1)',[file.slice(0,-4)]);
  }
  stage='seed';const task=(await pool.query("INSERT INTO tasks(title) VALUES($1) RETURNING id",['وظیفه مصنوعی Desktop Foundation'])).rows[0];await pool.query('INSERT INTO task_ownership(task_id,owner_id) VALUES($1,$2)',[task.id,owner]);
  const foreign=(await pool.query("INSERT INTO tasks(title) VALUES($1) RETURNING id",['وظیفه مصنوعی مالک دیگر'])).rows[0];await pool.query('INSERT INTO task_ownership(task_id,owner_id) VALUES($1,$2)',[foreign.id,randomUUID()]);
  Object.assign(process.env,{NODE_ENV:'test',AI_PROVIDER:options.model==='local'?'local':'mock',AI_MODEL:options.model==='local'?'ollama/qwen3:1.7b':'mock/default',DATABASE_URL:connectionString,MEMORY_ACCESS_KEYS_JSON:JSON.stringify({[owner]:createHash('sha256').update(token).digest('hex')})});
  stage='nest-load';assert.equal(require('node:fs').existsSync(path.join(api,'.env')),false);process.chdir(api);apiRequire('reflect-metadata');
  const {NestFactory}=apiRequire('@nestjs/core');const {AppModule}=require(path.join(api,'dist/app.module.js'));
  async function start(){stage='nest-start';
   app=await NestFactory.create(AppModule,{logger:false});app.setGlobalPrefix('api');
   app.getHttpAdapter().get('/__desktop_fixture/identity',(req,res)=>{
    const nonce=req.query.nonce;if(typeof nonce!=='string'||nonce.length>160)return res.status(400).end();
    res.json({proof:createHmac('sha256',token).update('nexus-desktop-fixture-v1:'+nonce).digest('hex')});
   });
   await app.listen(port||0,'127.0.0.1');port=app.getHttpServer().address().port;assert.ok(port>=20000);
  }
  await start();
  return {get env(){return {NEXUS_DESKTOP_FIXTURE:'1',NEXUS_DESKTOP_FIXTURE_URL:`http://127.0.0.1:${port}`,NEXUS_DESKTOP_FIXTURE_TOKEN:token};},stop:async()=>{await app?.close();app=undefined;},start,cleanup};
 }catch{await cleanup();throw Error('isolated fixture setup failed at '+stage+' (sensitive diagnostics suppressed)');}
}
module.exports={createFixture};
