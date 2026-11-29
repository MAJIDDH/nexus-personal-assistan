import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runTaskCommand } from '../src/lib/task-commands.ts';
import { prepareTaskWrite } from '../src/lib/task-write-commands.ts';

const id = '11111111-1111-4111-8111-111111111111';
const now = new Date('2026-10-28T21:00:00Z'); // Already Oct 29 in Tehran.

test('common Persian list variants use the existing read-only routes', async () => {
  for (const [text, url] of [
    ['کارهای باز رو نشون بده', '/api/tasks?status=open'],
    ['لیست وظایف باز', '/api/tasks?status=open'],
    ['تسک‌های باز را نشان بده', '/api/tasks?status=open'],
    ['لطفاً فهرست کارهای باز را نمایش بده؟', '/api/tasks?status=open'],
    ['کارهای مهم رو نشون بده', '/api/tasks'],
    ['نمایش تسک‌های با اولویت بالا', '/api/tasks'],
  ]) {
    let calls = 0;
    await runTaskCommand(text, async (path, options) => {
      calls++; assert.equal(path, url, text); assert.equal(options.method, 'GET');
      return Response.json([]);
    });
    assert.equal(calls, 1, text);
  }
});

test('creation aliases preserve user content and canonicalize optional field names', () => {
  for (const prefix of ['ثبت کار', 'ساخت وظیفه', 'کار جدید', 'تسک جدید', 'یه کار بساز', 'افزودن تسک']) {
    const parsed = prepareTaskWrite(`${prefix}: My  Title | شرح: متن: اصلی | پروژه: nexus | سررسید: فردا`, now);
    assert.ok(parsed?.plan, prefix);
    assert.equal(parsed.plan.body.title, 'My  Title');
    assert.equal(parsed.plan.body.description, 'متن: اصلی');
    assert.equal(parsed.plan.body.project_key, 'nexus');
    assert.equal(parsed.plan.body.due_at, '2026-10-30T20:29:59.999Z');
    assert.ok(Object.isFrozen(parsed.plan));
    assert.match(parsed.plan.summary, /Asia\/Tehran/);
  }
});

test('relative dates resolve to the end of the specified Tehran day across boundaries', () => {
  for (const [clock, word, expected] of [
    ['2026-10-28T20:29:59Z', 'امروز', '2026-10-28T20:29:59.999Z'],
    ['2026-10-28T20:30:00Z', 'امروز', '2026-10-29T20:29:59.999Z'],
    ['2026-10-28T21:00:00Z', 'فردا', '2026-10-30T20:29:59.999Z'],
    ['2026-12-31T09:00:00Z', 'فردا', '2027-01-01T20:29:59.999Z'],
    ['2028-02-28T09:00:00Z', 'فردا', '2028-02-29T20:29:59.999Z'],
  ]) {
    const parsed = prepareTaskWrite(`ایجاد وظیفه: کار | موعد: ${word}`, new Date(clock));
    assert.ok(parsed?.plan, `${clock} ${word}`);
    assert.equal(parsed.plan.body.due_at, expected);
    assert.match(parsed.plan.summary, /پایان روز/);
  }
  assert.equal(prepareTaskWrite('ایجاد وظیفه: کار | موعد: 2026-11-02', now).plan.body.due_at, '2026-11-02T00:00:00.000Z');
});

test('status aliases always require a complete explicit ID', () => {
  for (const [text, status] of [
    [`تغییر وضعیت کار ${id} به انجام‌شده`, 'completed'],
    [`کار ${id} رو تکمیل کن`, 'completed'],
    [`تسک ${id} را شروع کن`, 'in_progress'],
    [`لغو وظیفه ${id}`, 'cancelled'],
    [`وضعیت ${id} به باز`, 'open'],
  ]) {
    const parsed = prepareTaskWrite(text, now);
    assert.ok(parsed?.plan, text);
    assert.equal(parsed.plan.url, `/api/tasks/${id}/status`);
    assert.deepEqual(parsed.plan.body, { status });
  }
});

test('ambiguous commands ask for clarification without requests or executable plans', async () => {
  for (const text of ['لیست کارها', 'کارهای فوری', 'جزئیات کار گزارش', 'وظایف باز و مهم']) {
    let calls = 0;
    const reply = await runTaskCommand(text, async () => { calls++; return Response.json([]); });
    assert.equal(calls, 0);
    assert.match(reply, /؟/);
  }
  for (const text of ['کار گزارش رو تکمیل کن', 'تکمیل وظیفه قبلی', 'تغییر وضعیت 123 به باز',
    `تغییر وضعیت ${id} به __proto__`, `تغییر وضعیت ${id} به constructor`,
    `تغییر وضعیت ${id} به تکمیل یا لغو`, 'ثبت کار: گزارش | موعد: امروز یا فردا',
    'ساخت وظیفه: گزارش | موعد: فردا صبح', 'کار جدید: گزارش | موعد: امروز | سررسید: فردا']) {
    const parsed = prepareTaskWrite(text, now);
    assert.ok(parsed?.error, text);
    assert.equal(parsed.plan, undefined);
    assert.match(parsed.error, /؟/);
  }
});
