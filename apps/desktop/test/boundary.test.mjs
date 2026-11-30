import test from 'node:test';import assert from 'node:assert/strict';import {createRequire}from'node:module';import{mkdtempSync,writeFileSync,rmSync}from'node:fs';import{tmpdir}from'node:os';import{join}from'node:path';
const {check}=createRequire(import.meta.url)('../scripts/check-hud-boundary.cjs');
test('packaging refuses unexpected foreign asset paths',()=>{const root=mkdtempSync(join(tmpdir(),'nexus-hud-boundary-'));try{writeFileSync(join(root,'unapproved.html'),'synthetic asset marker only');assert.throws(()=>check(root),/Unapproved HUD/);}finally{rmSync(root,{recursive:true});}});
test('packaging accepts the current independent NEXUS asset tree',()=>assert.equal(check(),true));
