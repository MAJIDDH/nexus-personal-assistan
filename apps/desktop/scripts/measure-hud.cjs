const {spawn,execFile}=require('node:child_process');const {promisify}=require('node:util');const path=require('node:path');const {createFixture}=require('./fixture.cjs');
(async()=>{const fixture=await createFixture();let child,closed;try{
 child=spawn(path.resolve(__dirname,'../src-tauri/target/release/nexus-desktop.exe'),[],{env:{...process.env,...fixture.env,NEXUS_DESKTOP_HUD:'1'},stdio:'ignore'});closed=new Promise(resolve=>child.once('close',resolve));child.once('error',()=>{});
 const result=await promisify(execFile)('powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File',path.resolve(__dirname,'measure-resources.ps1'),'-DesktopProcessId',String(child.pid)],{timeout:60000});
 console.log(result.stdout.trim());
}finally{if(child&&!child.killed){child.kill();await closed;}await fixture.cleanup();}})().catch(()=>{console.error('Desktop resource measurement failed; no metrics claimed.');process.exitCode=1;});
