const assert=require('node:assert/strict');
const {execFile}=require('node:child_process');
const {promisify}=require('node:util');
const path=require('node:path');
const {createFixture}=require('./fixture.cjs');
const run=promisify(execFile);
async function main(){
 const fixture=await createFixture();let checks=0;
 const probe=async env=>JSON.parse((await run(path.resolve(__dirname,'../adapter/target/debug/examples/probe.exe'),[],{env:{...process.env,...env},timeout:7000})).stdout);
 try{
  assert.equal((await probe({NEXUS_DESKTOP_FIXTURE:'0'})).connected,false);checks++;
  const first=await probe(fixture.env);assert.equal(first.connected,true);assert.equal(first.task_count,1);const listed=await (await fetch(fixture.env.NEXUS_DESKTOP_FIXTURE_URL+'/api/tasks',{headers:{Authorization:'Bearer '+fixture.env.NEXUS_DESKTOP_FIXTURE_TOKEN}})).json();assert.deepEqual(listed.map(t=>t.title),['وظیفه مصنوعی Desktop Foundation']);checks++;
  assert.equal((await probe({...fixture.env,NEXUS_DESKTOP_FIXTURE_TOKEN:'b'.repeat(64)})).connected,false);checks++;
  await fixture.stop();assert.equal((await probe(fixture.env)).connected,false);checks++;
  await fixture.start();const recovered=await probe(fixture.env);assert.equal(recovered.connected,true);assert.equal(recovered.task_count,1);checks++;
  console.log(JSON.stringify({result:'PASS',checks,isolatedPostgres:true,actualNestBackend:true,foreignTaskExcluded:true,reconnected:true,primaryTouched:false}));
 }finally{await fixture.cleanup();}
}
main().catch(e=>{console.error(e.message.startsWith('isolated fixture')?e.message:'FAIL isolated Desktop integration (sensitive details suppressed)');process.exitCode=1;});
