const {spawn}=require('node:child_process');
const path=require('node:path');
const {createFixture}=require('./fixture.cjs');
async function main(){
 const fixture=await createFixture();
 const child=spawn(path.resolve(__dirname,'../src-tauri/target/release/nexus-desktop.exe'),[],{env:{...process.env,...fixture.env},stdio:'ignore'});
 const cleanup=async()=>{if(!child.killed)child.kill();await fixture.cleanup();};
 process.once('SIGINT',cleanup);process.once('SIGTERM',cleanup);
 child.once('error',async()=>{await cleanup();process.exitCode=1;});
 child.once('exit',async()=>{await fixture.cleanup();});
}
main().catch(()=>{console.error('Isolated desktop could not start; no primary settings were used.');process.exitCode=1;});
