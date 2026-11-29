import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepareTaskWrite, confirmTaskWrite } from '../src/lib/task-write-commands.ts';

const id = '11111111-1111-4111-8111-111111111111';
const task = { id, title: 'عنوان پاسخ API', description: 'توضیح پاسخ', project_key: 'nexus',
  importance: 3, urgency: 3, priority_score: 12, status: 'open', due_at: null,
  created_at: '2026-10-28T00:00:00Z', updated_at: '2026-10-28T00:00:00Z', completed_at: null };

test('creation prepares explicit defaults and immutable preview without a request', () => {
  const { plan } = prepareTaskWrite('ایجاد وظیفه: بررسی محتوا');
  assert.deepEqual(plan.body, { title: 'بررسی محتوا', description: '', project_key: 'personal', importance: 3, urgency: 3, due_at: null });
  assert.equal(plan.url, '/api/tasks');
  for (const text of ['بررسی محتوا', 'personal', '۳', 'تعیین نشده']) assert.ok(plan.summary.includes(text));
  assert.ok(Object.isFrozen(plan) && Object.isFrozen(plan.body));
});

test('creation preserves title and description and validates optional project and due date', () => {
  const { plan } = prepareTaskWrite('ایجاد وظیفه: My  TITLE | توضیحات: متن: کامل | پروژه: nexus | موعد: ۲۰۲۶-۱۱-۰۲');
  assert.equal(plan.body.title, 'My  TITLE');
  assert.equal(plan.body.description, 'متن: کامل');
  assert.equal(plan.body.project_key, 'nexus');
  assert.equal(plan.body.due_at, '2026-11-02T00:00:00.000Z');
  assert.ok(plan.summary.includes('UTC'));
  assert.equal(prepareTaskWrite('ایجاد وظیفه: کار | موعد: 2026-11-02T12:30+03:30').plan.body.due_at, '2026-11-02T09:00:00.000Z');
});

test('all existing project keys and Persian status targets are supported', () => {
  for (const key of ['personal', 'nexus', 'golddyousefi', 'bache-mahal']) {
    assert.equal(prepareTaskWrite(`ایجاد وظیفه: کار | پروژه: ${key}`).plan.body.project_key, key);
  }
  for (const [label, status] of [['باز', 'open'], ['در حال انجام', 'in_progress'], ['تکمیل شده', 'completed'], ['لغو شده', 'cancelled']]) {
    const { plan } = prepareTaskWrite(`تغییر وضعیت ${id} به ${label}`);
    assert.equal(plan.url, `/api/tasks/${id}/status`);
    assert.deepEqual(plan.body, { status });
    assert.ok(plan.summary.includes(id) && plan.summary.includes(label));
  }
});

test('malformed and ambiguous writes never produce executable plans', () => {
  for (const text of ['ایجاد وظیفه', 'ایجاد وظیفه: ', `ایجاد وظیفه: ${'a'.repeat(201)}`,
    `ایجاد وظیفه: کار | توضیحات: ${'a'.repeat(5001)}`, 'ایجاد وظیفه: کار | پروژه: other',
    'ایجاد وظیفه: کار | پروژه: nexus | پروژه: personal', 'ایجاد وظیفه: کار | ناشناس: 1',
    'ایجاد وظیفه: کار | توضیحات', 'ایجاد وظیفه: کار | موعد: فردا صبح',
    'ایجاد وظیفه: کار | موعد: 2026-02-30', 'ایجاد وظیفه: کار | موعد: 2026-13-01',
    'ایجاد وظیفه: کار | موعد: 2026-11-01T25:00Z', 'ایجاد وظیفه: کار | موعد: 2026-11-01T12:00',
    `تغییر وضعیت ${id} به منتشر شده`, 'تغییر وضعیت 123 به باز']) {
    const parsed = prepareTaskWrite(text);
    assert.ok(parsed?.error, text);
    assert.equal(parsed.plan, undefined);
  }
  assert.equal(prepareTaskWrite('وظایف باز'), null);
  assert.equal(prepareTaskWrite('Show high-priority tasks'), null);
});

test('only explicit confirmation sends a write and result comes from actual API payload', async () => {
  let calls = 0;
  const { plan } = prepareTaskWrite('ایجاد وظیفه: عنوان درخواستی | پروژه: nexus');
  const result = await confirmTaskWrite(plan, async (url, options) => {
    calls++;
    assert.equal(url, '/api/tasks');
    assert.equal(options.method, 'POST');
    assert.equal(options.headers['Content-Type'], 'application/json');
    assert.equal(JSON.parse(options.body).title, 'عنوان درخواستی');
    assert.ok(options.signal instanceof AbortSignal);
    return Response.json(task, { status: 201 });
  });
  assert.equal(calls, 1);
  for (const text of [task.title, task.description, id, 'باز']) assert.ok(result.includes(text));
  assert.ok(!result.includes('عنوان درخواستی'));
});

test('a consumed confirmation cannot submit again, including while the first request is pending', async () => {
  const { plan } = prepareTaskWrite(`تغییر وضعیت ${id} به در حال انجام`);
  let release;
  let calls = 0;
  const request = async (_url, options) => {
    calls++;
    assert.deepEqual(JSON.parse(options.body), { status: 'in_progress' });
    await new Promise(resolve => { release = resolve; });
    return Response.json({ ...task, status: 'in_progress' });
  };
  const first = confirmTaskWrite(plan, request);
  assert.match(await confirmTaskWrite(plan, request), /قبلاً/);
  release();
  assert.match(await first, /در حال انجام/);
  assert.match(await confirmTaskWrite(plan, request), /قبلاً/);
  assert.equal(calls, 1);
});

test('validation, not found, conflict and server errors produce Persian guidance', async () => {
  for (const [status, expected] of [[400, /نامعتبر|مجاز/], [404, /یافت نشد/], [409, /تغییر/], [500, /نامشخص/]]) {
    const { plan } = prepareTaskWrite(`تغییر وضعیت ${id} به باز`);
    const result = await confirmTaskWrite(plan, async () => Response.json({ message: 'internal error' }, { status }));
    assert.match(result, expected);
    assert.ok(!result.includes('internal error'));
  }
});

test('network failure is uncertain and never retries the same confirmed write', async () => {
  const { plan } = prepareTaskWrite('ایجاد وظیفه: کار');
  let calls = 0;
  const request = async () => { calls++; throw new TypeError('Network'); };
  assert.match(await confirmTaskWrite(plan, request), /نامشخص/);
  assert.match(await confirmTaskWrite(plan, request), /قبلاً/);
  assert.equal(calls, 1);
});

test('malformed success payload never claims success and warns to check before retry', async () => {
  for (const body of [null, {}, { ...task, priority_score: '12' }]) {
    const { plan } = prepareTaskWrite('ایجاد وظیفه: کار');
    const result = await confirmTaskWrite(plan, async () => Response.json(body));
    assert.match(result, /نامعتبر/);
    assert.match(result, /بررسی/);
    assert.ok(!result.includes('با موفقیت'));
  }
});
