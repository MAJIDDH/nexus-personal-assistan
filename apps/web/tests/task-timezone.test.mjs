import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

for (const zone of ['Asia/Tehran', 'America/Los_Angeles', 'UTC']) {
  test(`task due date always uses Tehran and 24-hour time in ${zone}`, () => {
    const script = `
      import { formatTask } from './src/lib/task-commands.ts';
      const task = {id:'synthetic',title:'آزمون',description:'',project_key:'nexus',status:'open',importance:3,urgency:3,priority_score:15,due_at:'2026-11-19T20:29:59.999Z'};
      console.log(JSON.stringify([formatTask(task),formatTask({...task,due_at:null})]));
    `;
    const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
      cwd: new URL('..', import.meta.url), env: {...process.env, TZ:zone}, encoding:'utf8',
    });
    assert.equal(result.status, 0, result.stderr);
    const [dated, undated] = JSON.parse(result.stdout);
    assert.match(dated, /۱۴۰۵\/۸\/۲۸, ۲۳:۵۹:۵۹/);
    assert.doesNotMatch(dated, /ب\.ظ\.|ق\.ظ\./);
    assert.match(undated, /موعد: تعیین نشده$/);
  });
}
