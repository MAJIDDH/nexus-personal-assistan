import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { runTaskCommand } from '../src/lib/task-commands.ts';

const id = '11111111-1111-4111-8111-111111111111';
const task = { id, title: 'بررسی محتوا', description: 'توضیح واقعی وظیفه', project_key: 'nexus',
  importance: 4, urgency: 4, status: 'open', priority_score: 16, due_at: null,
  created_at: '2026-10-28T00:00:00Z', updated_at: '2026-10-28T00:00:00Z', completed_at: null };

async function withApi(body, check, status = 200) {
  const requests = [];
  const server = createServer((req, res) => {
    requests.push([req.method, req.url]);
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(typeof body === 'function' ? body(req.url) : body));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const request = (path, options) => fetch(`http://127.0.0.1:${server.address().port}${path}`, options);
  try { await check(request, requests); }
  finally { await new Promise(resolve => server.close(resolve)); }
}

test('open commands request only open tasks and display API titles and IDs', async () => {
  await withApi([task], async (request, requests) => {
    for (const command of ['وظایف باز', 'نمایش وظایف باز', 'Show open tasks']) {
      const result = await runTaskCommand(command, request);
      assert.ok(result.includes(task.title));
      assert.ok(result.includes(id));
      assert.ok(result.includes('۲۰۰'));
    }
    assert.deepEqual(requests, Array(3).fill(['GET', '/api/tasks?status=open']));
  });
});

test('high priority excludes terminal and low-score tasks and sorts descending', async () => {
  await withApi([task, { ...task, title: 'کم', priority_score: 15 },
    { ...task, title: 'بسته', status: 'completed', priority_score: 25 },
    { ...task, title: 'لغو', status: 'cancelled', priority_score: 25 },
    { ...task, title: 'فوری', status: 'in_progress', priority_score: 20 }], async request => {
    for (const command of ['وظایف با اولویت بالا', 'Show high-priority tasks']) {
      const result = await runTaskCommand(command, request);
      assert.ok(result.indexOf('فوری') < result.indexOf(task.title));
      for (const excluded of ['کم', 'بسته', 'لغو']) assert.ok(!result.includes(excluded));
    }
  });
});

test('details select the exact ID and show real fields without writing data', async () => {
  await withApi([{ ...task, id: '22222222-2222-4222-8222-222222222222', title: 'دیگر' }, task], async (request, requests) => {
    for (const command of [`جزئیات وظیفه ${id}`, `Show task details ${id}`]) {
      const result = await runTaskCommand(command, request);
      for (const value of [task.title, task.description, 'nexus', 'باز', '16', '4', 'تعیین نشده']) assert.ok(result.includes(value));
      assert.ok(!result.includes('دیگر'));
    }
    assert.deepEqual(requests, Array(2).fill(['GET', '/api/tasks']));
  });
});

test('empty lists and missing details explain bounded results', async () => {
  await withApi([], async request => {
    assert.match(await runTaskCommand('وظایف باز', request), /یافت نشد/);
    assert.match(await runTaskCommand('وظایف با اولویت بالا', request), /یافت نشد/);
    const result = await runTaskCommand(`جزئیات وظیفه ${id}`, request);
    assert.match(result, /یافت نشد/);
    assert.ok(result.includes('۲۰۰'));
  });
});

test('details still resolve an open task outside the unfiltered top 200', async () => {
  await withApi(url => url === '/api/tasks?status=open' ? [task] : [], async (request, requests) => {
    assert.ok((await runTaskCommand('وظایف باز', request)).includes(id));
    assert.ok((await runTaskCommand(`جزئیات وظیفه ${id}`, request)).includes(task.description));
    assert.deepEqual(requests, [['GET', '/api/tasks?status=open'], ['GET', '/api/tasks'], ['GET', '/api/tasks?status=open']]);
  });
});

test('unknown, empty, destructive and invalid-ID commands provide help without fetching', async () => {
  let calls = 0;
  const request = async () => { calls++; throw new Error('Unexpected request'); };
  for (const input of ['', 'حذف همه وظایف', 'hello', 'جزئیات وظیفه 123']) {
    assert.match(await runTaskCommand(input, request), /شناسه/);
  }
  assert.equal(calls, 0);
});

test('HTTP errors do not become empty lists or demo responses', async () => {
  await withApi({ message: 'internal detail' }, async request => {
    const result = await runTaskCommand('وظایف باز', request);
    assert.match(result, /اتصال/);
    assert.ok(!result.includes('internal detail'));
    assert.ok(!result.includes('یافت نشد'));
  }, 503);
});

test('network and timeout errors produce actionable Persian errors', async () => {
  for (const name of ['TypeError', 'TimeoutError']) {
    const result = await runTaskCommand('وظایف باز', async () => { throw Object.assign(new Error(), { name }); });
    assert.match(result, /اتصال/);
    assert.match(result, /API/);
  }
});

test('malformed API payloads are reported rather than fabricated', async () => {
  for (const body of [{}, [null], [{ ...task, title: 12 }], [{ ...task, priority_score: '16' }]]) {
    await withApi(body, async request => assert.match(await runTaskCommand('وظایف باز', request), /نامعتبر/));
  }
});

test('Persian character and spacing variants are recognized', async () => {
  await withApi([task], async request => {
    assert.ok((await runTaskCommand('  نمايش   وظايف باز  ', request)).includes(task.title));
  });
});
