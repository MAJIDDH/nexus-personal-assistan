const assert=require('node:assert/strict');
const http=require('node:http');const {createHmac}=require('node:crypto');const {promisify}=require('node:util');const {execFile}=require('node:child_process');const path=require('node:path');
const run=promisify(execFile),token='a'.repeat(64);
async function scenario(mode){
 let authBeforeProof=false,taskCalls=0,writes=0;
 const server=http.createServer((req,res)=>{
  if(req.method!=='GET')writes++;
  const url=new URL(req.url,'http://127.0.0.1');
  if(url.pathname==='/__desktop_fixture/identity'){
   if(req.headers.authorization)authBeforeProof=true;
   if(mode==='timeout')return;
   if(mode==='redirect'){res.writeHead(302,{location:'http://127.0.0.1:'+server.address().port+'/api/tasks'});return res.end();}
   const proof=mode==='bad-proof'?'b'.repeat(64):createHmac('sha256',token).update('nexus-desktop-fixture-v1:'+url.searchParams.get('nonce')).digest('hex');
   return res.end(JSON.stringify({proof}));
  }
  if(url.pathname==='/api/health/ready')return res.end(JSON.stringify(mode==='unready'?{status:'ok'}:{status:'ready',service:'nexus-api',dependencies:{database:'ok'}}));
  if(url.pathname==='/api/tasks'){taskCalls++;assert.equal(req.headers.authorization,'Bearer '+token);if(mode==='oversized')return res.end(' '.repeat(65537));if(mode==='invalid-json')return res.end('not json');return res.end('[]');}
  res.writeHead(404);res.end();
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{
  const start=performance.now();const {stdout}=await run(path.resolve(__dirname,'../adapter/target/debug/examples/probe.exe'),[],{env:{...process.env,NEXUS_DESKTOP_FIXTURE:'1',NEXUS_DESKTOP_FIXTURE_URL:`http://127.0.0.1:${server.address().port}`,NEXUS_DESKTOP_FIXTURE_TOKEN:token},timeout:7000});
  const status=JSON.parse(stdout);assert.equal(status.connected,mode==='ready',mode);assert.equal(authBeforeProof,false);assert.equal(writes,0);
  if(['bad-proof','redirect','timeout','unready'].includes(mode))assert.equal(taskCalls,0);
  if(mode==='timeout')assert.ok(performance.now()-start<5000);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
}
(async()=>{for(const mode of ['ready','unready','bad-proof','redirect','oversized','invalid-json','timeout'])await scenario(mode);console.log('PASS 7 transport/security cases');})().catch(e=>{console.error('FAIL transport case: '+(e.message.includes('unready')?'unready':'assertion'));process.exitCode=1;});
