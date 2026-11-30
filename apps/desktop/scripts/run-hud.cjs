const {spawn}=require('node:child_process');const path=require('node:path');const {createFixture}=require('./fixture.cjs');
async function main(){
 let model='mock';try{const response=await fetch('http://127.0.0.1:11434/api/tags',{signal:AbortSignal.timeout(2000)});const data=await response.json();if(data.models?.some(m=>m.name==='qwen3:1.7b'))model='local';}catch{}
 const fixture=await createFixture({model});
 const child=spawn(path.resolve(__dirname,'../src-tauri/target/release/nexus-desktop.exe'),[],{env:{...process.env,...fixture.env,NEXUS_DESKTOP_HUD:'1'},stdio:'ignore'});
 console.log(JSON.stringify({desktopPid:child.pid,model,fixture:'synthetic-isolated'}));
 const stop=async()=>{if(!child.killed)child.kill();await fixture.cleanup();};
 for(const signal of ['SIGINT','SIGTERM','SIGHUP'])process.once(signal,stop);
 child.once('error',async()=>{await stop();process.exitCode=1;});child.once('exit',async()=>{await fixture.cleanup();});
}
main().catch(()=>{console.error('HUD isolated launch failed; primary configuration was not used.');process.exitCode=1;});
