// All writes are intercepted in this browser. Never creates or updates real task data.
async (page) => {
  const assert = (value, message) => { if (!value) throw new Error(message); };
  const id = '11111111-1111-4111-8111-111111111111';
  const task = { id, title: 'عنوان واقعی پاسخ', description: 'توضیحات پاسخ', project_key: 'nexus',
    importance: 3, urgency: 3, priority_score: 12, status: 'open', due_at: null,
    created_at: '2026-10-28T00:00:00Z', updated_at: '2026-10-28T00:00:00Z', completed_at: null };
  await page.unrouteAll({ behavior: 'wait' });
  // Existing dashboard web fonts are external; keep this local smoke independent of them.
  await page.route('https://fonts.googleapis.com/**', route => route.abort());
  await page.route('https://fonts.gstatic.com/**', route => route.abort());
  const writes = [];
  let mode = 'success';
  let release;
  await page.route('**/api/**', async route => {
    const req = route.request();
    if (req.method() === 'GET') return route.fulfill({ json: req.url().includes('/health/ready') ? { status: 'ready', dependencies: { database: 'ok' } } : [] });
    const body = req.postDataJSON();
    writes.push({ url: new URL(req.url()).pathname, body });
    if (mode === 'hold') await new Promise(resolve => { release = resolve; });
    if (mode === 'network') return route.abort();
    if (mode === 'validation') return route.fulfill({ status: 400, json: { message: 'Invalid input' } });
    if (mode === 'server') return route.fulfill({ status: 500, json: { message: 'Internal failure' } });
    return route.fulfill({ status: 201, json: { ...task, status: body.status ?? 'open' } });
  });
  await page.goto('http://127.0.0.1:5173');
  await page.getByRole('button', { name: 'فرمان وظایف', exact: true }).click();
  const input = page.getByRole('textbox', { name: 'فرمان یا پیام' });
  const send = page.getByRole('button', { name: 'ارسال', exact: true });
  const dialog = page.getByRole('dialog', { name: 'تأیید عملیات وظیفه' });
  const confirm = page.getByRole('button', { name: 'تأیید و ارسال', exact: true });
  const cancel = page.getByRole('button', { name: 'انصراف', exact: true });
  const result = page.getByRole('log', { name: 'نتیجه فرمان' });
  const prepare = async text => { await input.fill(text); await send.click(); await dialog.waitFor(); };

  await input.fill('ایجاد وظیفه: عنوان درخواست | توضیحات: شرح درخواست | پروژه: nexus | موعد: 2026-11-02');
  await input.press('Enter');
  await dialog.waitFor();
  assert(writes.length === 0, 'Write sent before confirmation');
  assert(await cancel.evaluate(button => button === document.activeElement), 'Confirmation is the unsafe default keyboard focus');
  assert(await input.isDisabled(), 'Preview can be edited without new confirmation');
  const preview = await dialog.innerText();
  for (const expected of ['عنوان درخواست', 'شرح درخواست', 'nexus', '2026-11-02', 'UTC']) assert(preview.includes(expected), `Missing preview ${expected}`);
  await page.keyboard.press('Enter');
  await dialog.waitFor({ state: 'hidden' });
  assert(writes.length === 0, 'Cancel sent a write');
  await prepare('ایجاد وظیفه: عنوان درخواست | پروژه: nexus');
  await confirm.evaluate(button => { button.click(); button.click(); });
  await result.getByText('عنوان واقعی پاسخ', { exact: false }).waitFor();
  assert(writes.length === 1 && writes[0].url === '/api/tasks', 'Create request mismatch');
  assert(writes[0].body.title === 'عنوان درخواست', 'Wrong create title');
  assert(!(await result.innerText()).includes('عنوان درخواست'), 'Request echoed as fabricated API result');

  mode = 'hold';
  await prepare(`تغییر وضعیت ${id} به در حال انجام`);
  assert(writes.length === 1, 'Status write sent before confirmation');
  // Two synchronous DOM clicks exercise the guard before React can re-render.
  await confirm.evaluate(button => { button.click(); button.click(); });
  await result.getByText('در حال ارسال', { exact: false }).waitFor();
  assert(await send.isDisabled() && await input.isDisabled(), 'Controls enabled during write');
  assert(writes.length === 2, 'Duplicate status submission');
  release();
  await result.getByText('وضعیت: در حال انجام', { exact: false }).waitFor();
  assert(writes[1].url === `/api/tasks/${id}/status` && writes[1].body.status === 'in_progress', 'Wrong status endpoint');

  for (const [nextMode, expected] of [['validation', 'نامعتبر'], ['server', 'نامشخص'], ['network', 'نامشخص']]) {
    mode = nextMode;
    await prepare('ایجاد وظیفه: بررسی خطا');
    await confirm.click();
    await result.getByText(expected, { exact: false }).waitFor();
    assert(await confirm.count() === 0, 'Failed plan can be confirmed again');
    assert(await input.inputValue() === '', 'Uncertain write left in input for accidental retry');
  }
  const count = writes.length;
  await input.fill('ایجاد وظیفه: کار | موعد: 2026-02-30');
  await send.click();
  await result.getByText('موعد نامعتبر', { exact: false }).waitFor();
  assert(await dialog.count() === 0 && writes.length === count, 'Invalid command produced writable preview');

  await page.setViewportSize({ width: 390, height: 844 });
  await prepare('ایجاد وظیفه: بررسی موبایل');
  assert(await confirm.isVisible() && await cancel.isVisible(), 'Confirmation controls hidden on mobile');
  await cancel.click();
  assert(writes.length === count, 'Mobile cancellation sent a write');
  return { result: 'PASS', writesIntercepted: writes.length, realWrites: 0,
    checks: 'preview, cancel, confirm, API result, status, duplicate, errors, validation, mobile' };
}
