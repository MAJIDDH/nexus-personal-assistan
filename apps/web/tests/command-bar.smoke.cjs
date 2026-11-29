// Run with playwright-cli run-code --filename=apps/web/tests/command-bar.smoke.cjs
// Fixtures are isolated to the browser; this test never writes to the database.
async (page) => {
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  const id = '11111111-1111-4111-8111-111111111111';
  const task = { id, title: 'آزمون مرورگر', description: 'جزئیات آزمون', project_key: 'nexus',
    importance: 5, urgency: 4, priority_score: 18, status: 'open', due_at: null,
    created_at: '2026-10-28T00:00:00Z', updated_at: '2026-10-28T00:00:00Z', completed_at: null };
  let mode = 'success';
  let release;
  const writes = [];
  await page.route('**/api/**', async route => {
    const request = route.request();
    if (request.method() !== 'GET') { writes.push(request.method()); return route.abort(); }
    if (request.url().includes('/health/ready')) return route.fulfill({ json: { status: 'ready', dependencies: { database: 'ok' } } });
    if (mode === 'hold') await new Promise(resolve => { release = resolve; });
    if (mode === 'error') return route.fulfill({ status: 503, json: { message: 'Unavailable' } });
    return route.fulfill({ json: mode === 'empty' ? [] : [task] });
  });
  await page.goto('http://127.0.0.1:5173');
  await page.getByRole('button', { name: 'فرمان وظایف', exact: true }).click();
  const input = page.getByRole('textbox', { name: 'فرمان یا پیام' });
  const send = page.getByRole('button', { name: 'ارسال', exact: true });
  const result = page.getByRole('log', { name: 'نتیجه فرمان' });
  const submit = async command => { await input.fill(command); await send.click(); };

  await submit('وظایف باز');
  await result.getByText('آزمون مرورگر', { exact: false }).waitFor();
  assert((await result.innerText()).includes(id), 'Missing real task ID');
  assert(!(await result.innerText()).includes('پاسخ نمایشی'), 'Demo response remains');
  await submit('وظایف با اولویت بالا');
  await result.getByText('امتیاز حداقل ۱۶', { exact: false }).waitFor();
  await submit(`جزئیات وظیفه ${id}`);
  await result.getByText('جزئیات آزمون', { exact: false }).waitFor();

  mode = 'empty';
  await submit('وظایف باز');
  await result.getByText('یافت نشد', { exact: false }).waitFor();
  mode = 'error';
  await submit('وظایف باز');
  await result.getByText('اتصال', { exact: false }).waitFor();

  mode = 'hold';
  await submit('وظایف باز');
  await result.getByText('در حال دریافت', { exact: false }).waitFor();
  assert(await send.isDisabled(), 'Submit remains enabled during loading');
  assert(await input.isDisabled(), 'Input remains enabled during loading');
  mode = 'success';
  release();
  await result.getByText('آزمون مرورگر', { exact: false }).waitFor();
  assert(writes.length === 0, 'Command attempted a database write');

  await page.setViewportSize({ width: 390, height: 844 });
  assert(await input.isVisible(), 'Mobile command input is hidden');
  assert(await result.isVisible(), 'Mobile results are hidden');
  return 'PASS: commands, details, empty, error, loading, read-only requests, mobile';
}
