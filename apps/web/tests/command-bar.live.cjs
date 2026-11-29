// Read-only smoke against the real local API/PostgreSQL; never seeds task data.
async (page) => {
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  await page.unrouteAll({ behavior: 'wait' });
  const writes = [];
  await page.route('**/api/**', route => {
    if (route.request().method() === 'GET') return route.continue();
    writes.push(route.request().method());
    return route.abort();
  });
  const base = 'http://127.0.0.1:5173';
  const read = async path => {
    const response = await page.request.get(`${base}${path}`);
    assert(response.ok(), `API failed: ${response.status()}`);
    return response.json();
  };
  const ready = await read('/api/health/ready');
  assert(ready.dependencies.database === 'ok', 'Database is not ready');
  const open = await read('/api/tasks?status=open');
  const all = await read('/api/tasks');
  assert(Array.isArray(open) && Array.isArray(all), 'Invalid tasks response');
  await page.goto(base);
  const input = page.getByRole('textbox', { name: 'فرمان یا پیام' });
  const send = page.getByRole('button', { name: 'ارسال', exact: true });
  const result = page.getByRole('log', { name: 'نتیجه فرمان' });
  const submit = async command => {
    await input.fill(command);
    const response = page.waitForResponse(r => r.url().includes('/api/tasks') && r.request().method() === 'GET');
    await send.click();
    assert((await response).ok(), 'Command API request failed');
    await page.waitForFunction(() => document.querySelector('[role="log"]').getAttribute('aria-busy') === 'false');
    return result.innerText();
  };
  const openText = await submit('وظایف باز');
  assert(open.length ? openText.includes(open[0].title) : openText.includes('یافت نشد'), 'Open results differ from API');
  const high = all.filter(t => ['open', 'in_progress'].includes(t.status) && t.priority_score >= 16).sort((a, b) => b.priority_score - a.priority_score);
  const highText = await submit('وظایف با اولویت بالا');
  assert(high.length ? highText.includes(high[0].title) : highText.includes('یافت نشد'), 'High-priority results differ from API');
  const task = open[0] ?? all[0];
  if (task) {
    const details = await submit(`جزئیات وظیفه ${task.id}`);
    assert(details.includes(task.id) && details.includes(task.title), 'Details differ from API');
    if (task.description) assert(details.includes(task.description), 'Missing description');
  }
  assert(writes.length === 0, 'Unexpected write request');
  return { result: 'LIVE PASS', open: open.length, high: high.length,
    details: task ? 'passed' : 'skipped: no existing tasks', writes: writes.length };
}
