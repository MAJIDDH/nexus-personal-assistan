import test from 'node:test';import assert from 'node:assert/strict';import {createRequire} from 'node:module';import {readFileSync} from 'node:fs';
import * as client from '../src/lib/autonomous-run.ts';
const require=createRequire(import.meta.url),ts=require('typescript'),React=require('react'),Module=require('module'),{renderToStaticMarkup}=require('react-dom/server');
const filename=new URL('../src/components/nexus/AutonomousActivityPanel.tsx',import.meta.url).pathname.replace(/^\/([A-Z]:)/,'$1');
const run={id:'33333333-3333-4333-8333-333333333333',session:'22222222-2222-4222-8222-222222222222',mode:'synthetic',goal:'OWNER_A_PRIVATE_GOAL',state:'paused',phase:'observe',steps:1,plans:1,maxSteps:8,deadline:100000,version:3,reason:'OWNER_A_REASON',observations:[{step:1,tool:'synthetic.inspect',status:'verified',source:'synthetic:fixture-v1',digest:'a'.repeat(64)}]};
function render(identity){let stateIndex=0;const loaded=new Module(filename);loaded.paths=Module._nodeModulePaths(filename.slice(0,filename.lastIndexOf('/')));loaded.require=name=>{
 if(name==='react')return {...React,useEffect(){},useMemo:fn=>fn(),useRef:value=>({current:value}),useState:initial=>{stateIndex++;const draft={identity:'owner-A',text:'OWNER_A_PRIVATE_DRAFT',toString(){return this.text},trim(){return this.text.trim()}};return [stateIndex===1?draft:stateIndex===2?{...run,identity:'owner-A',value:run}:initial,()=>{}]}};
 if(name==='@/lib/backend-agent')return {ownerRequest:()=>()=>{throw Error('No network in render test')}};
 if(name==='@/lib/autonomous-run')return client;
 if(name==='./MemorySession')return {useMemorySession:()=>({key:identity})};
 return require(name);
 };loaded._compile(ts.transpileModule(readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,filename);return renderToStaticMarkup(React.createElement(loaded.exports.AutonomousActivityPanel));}
test('owner switch hides previous draft, goal, evidence, reason and controls before passive effects',()=>{const html=render('owner-B');assert.ok(!html.includes('OWNER_A_PRIVATE_DRAFT'));assert.ok(!html.includes('OWNER_A_PRIVATE_GOAL'));assert.ok(!html.includes('OWNER_A_REASON'));assert.ok(!html.includes('synthetic:fixture-v1'));assert.ok(!html.includes('تازه‌سازی وضعیت'));});
test('the same owner can still view its draft and checkpoint',()=>{const html=render('owner-A');assert.ok(html.includes('OWNER_A_PRIVATE_DRAFT'));assert.ok(html.includes('OWNER_A_PRIVATE_GOAL'));assert.ok(html.includes('OWNER_A_REASON'));});
