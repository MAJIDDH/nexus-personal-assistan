import test from 'node:test';
import assert from 'node:assert/strict';
import {HOME_MODULE_IDS,MODULES} from '../src/lib/modules.ts';
test('home contains exactly six real modules and legacy tools stay under Agents',()=>{assert.deepEqual(HOME_MODULE_IDS,['agents','assistant','tasks','memory','calendar','settings']);for(const id of HOME_MODULE_IDS)assert.ok(MODULES.some(m=>m.id===id));for(const id of ['ideas','gallery'])assert.equal(MODULES.find(m=>m.id===id).parent,'agents');});
