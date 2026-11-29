import {test} from 'node:test';import assert from 'node:assert/strict';
import {AGENTS,getSupervision} from '../src/lib/agent-registry.ts';
test('registry defines seven distinct agents with valid acyclic dependencies and explicit permissions',()=>{
 assert.equal(AGENTS.length,7);assert.equal(new Set(AGENTS.map(a=>a.id)).size,7);
 const visit=(id,path=[])=>{assert.ok(!path.includes(id),'Dependency cycle');const a=AGENTS.find(a=>a.id===id);assert.ok(a);assert.ok(a.capabilities.length);for(const c of a.capabilities){assert.ok(c.permission);assert.ok(c.state);assert.ok(c.sensitivity)}for(const d of a.dependencies)visit(d.agentId,[...path,id])};AGENTS.forEach(a=>visit(a.id));
 assert.ok(AGENTS.some(a=>a.id==='accounting-inventory'&&a.status==='interface-only'));
});
test('supervision permits only implemented low-risk reads and never auto-approves sensitive or write capabilities',()=>{
 assert.equal(getSupervision('publishing-calendar','tasks.due.read').mode,'automatic-read');assert.equal(getSupervision('publishing-calendar','tasks.create').mode,'approval-required');
 for(const a of AGENTS)for(const c of a.capabilities){const d=getSupervision(a.id,c.id);if(c.state==='planned'||c.state==='interface-only')assert.equal(d.mode,'unavailable');if(c.effect!=='read'||c.sensitivity==='sensitive')assert.notEqual(d.mode,'automatic-read');}
 assert.equal(getSupervision('accounting-inventory','accounting.write').mode,'denied');assert.equal(getSupervision('unknown','tasks.create').mode,'denied');
});
