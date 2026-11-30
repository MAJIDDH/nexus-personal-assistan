const fs=require('node:fs'),path=require('node:path');
function check(root=path.resolve(__dirname,'../ui')){
 const allowed=new Set(['index.html','app.js','style.css','hud/index.html','hud/hud.css','hud/app.mjs','hud/bridge.mjs','hud/reactor.mjs']);
 function walk(dir){for(const entry of fs.readdirSync(dir,{withFileTypes:true})){const file=path.join(dir,entry.name);if(fs.lstatSync(file).isSymbolicLink())throw Error('HUD symlink blocked');if(entry.isDirectory())walk(file);else if(!allowed.has(path.relative(root,file).split(path.sep).join('/')))throw Error('Unapproved HUD asset blocked');}}
 walk(root);const config=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../src-tauri/tauri.conf.json'),'utf8'));
 if(config.build.frontendDist!=='../ui'||config.bundle.active!==false)throw Error('Distribution or alternate asset directory blocked');
 return true;
}
if(require.main===module){try{check();console.log('HUD asset boundary: PASS (NEXUS-owned files only)');}catch{console.error('HUD asset boundary: FAIL; unapproved path or packaging detected');process.exitCode=1;}}
module.exports={check};
