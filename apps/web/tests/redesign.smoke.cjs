async page => {
  const errors=[]; page.on('pageerror',error=>errors.push(error.message));
  const assert = (v, m) => { if (!v) throw new Error(m); };
  await page.route('https://fonts.googleapis.com/**', r => r.abort());
  await page.route('https://fonts.gstatic.com/**', r => r.abort());
  let release, writes = 0;
  await page.route('**/api/**', async r => {
    if (r.request().method() === 'GET') return r.fulfill({json: new URL(r.request().url()).pathname.includes('health') ? {status:'ready',dependencies:{database:'ok'}} : []});
    if (!r.request().url().endsWith('/api/chat')) { writes++; return r.abort(); }
    await new Promise(resolve => { release = resolve; });
    return r.fulfill({json:{status:'ok',provider:'local',output:'سلام! آماده‌ام به شما کمک کنم.'}});
  });
  await page.setViewportSize({width:1440,height:1000});
  await page.goto('http://127.0.0.1:5173');
  await page.screenshot({path:'output/playwright/robot-layout-welcome.png',fullPage:true});
  const core = page.locator('[data-neural-state]');
  assert(await core.count() === 1, 'Missing stateful neural core');
  await page.getByRole('button',{name:'گفتگوی فارسی',exact:true}).click();
  await page.getByRole('textbox',{name:'فرمان یا پیام'}).fill('سلام');
  await page.getByRole('button',{name:'ارسال',exact:true}).click();
  await page.waitForFunction(() => document.querySelector('[data-neural-state]')?.dataset.neuralState === 'thinking');
  await page.waitForFunction(() => document.querySelector('[aria-busy="true"]'));
  release();
  await page.getByText('سلام! آماده‌ام به شما کمک کنم.',{exact:true}).waitFor();
  await page.waitForFunction(()=>document.querySelector('[data-neural-state]')?.dataset.neuralState==='speaking');
  for (const width of [1440,1024,900,768,390,375]) {
    await page.setViewportSize({width,height:width===390?844:1000});
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),'Horizontal overflow');
    const a = await core.boundingBox(), b = await page.locator('.command-workspace').boundingBox();
    assert(a && b && (a.x+a.width<=b.x+1 || b.x+b.width<=a.x+1 || a.y+a.height<=b.y+1 || b.y+b.height<=a.y+1),'Core overlaps workspace');
    if ([1440,900,390].includes(width)) await page.screenshot({path:`output/playwright/robot-layout-${width}.png`,fullPage:true});
  }
  await page.getByRole('button',{name:'وظایف',exact:true}).click();
  await page.getByRole('complementary',{name:'وظایف',exact:true}).waitFor();
  await page.getByRole('button',{name:'بستن',exact:true}).click();
  assert(await page.getByRole('complementary',{name:'وظایف',exact:true}).count()===0,'Module close failed');
  await page.locator('.conversation-log').evaluate(el => { const p=document.createElement('p');p.textContent='متن بلند '.repeat(1000);el.append(p); });
  assert(await page.locator('.conversation-log').evaluate(el=>el.scrollHeight>el.clientHeight),'Chat does not scroll independently');
  const formBox = await page.locator('.command-composer').boundingBox();
  const logBox = await page.locator('.conversation-log').boundingBox();
  assert(logBox.y+logBox.height<=formBox.y,'Messages overlap composer');
  await page.emulateMedia({reducedMotion:'reduce'});
  assert(await core.evaluate(el => [...el.querySelectorAll('*')].every(n => getComputedStyle(n).animationName === 'none')),'Reduced motion ignored');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.getByRole('button',{name:'فرمان وظایف',exact:true}).click();
  for (const viewport of [{width:900,height:700},{width:390,height:844}]) {
    await page.setViewportSize(viewport);
    const help = page.locator('details');
    if ((await help.getAttribute('open')) === null) await help.locator('summary').click();
    const input = page.getByRole('textbox',{name:'فرمان یا پیام'});
    await input.fill('ایجاد وظیفه: بررسی طراحی');
    await page.getByRole('button',{name:'ارسال',exact:true}).click();
    const cancel = page.getByRole('button',{name:'انصراف',exact:true});
    await cancel.scrollIntoViewIfNeeded();
    const cb=await cancel.boundingBox(), wb=await page.locator('.command-workspace').boundingBox();
    assert(cb.y>=0 && cb.y+cb.height<=viewport.height,'Confirmation clipped');
    await cancel.click();
    await input.scrollIntoViewIfNeeded();
    const ib=await input.boundingBox();
    assert(ib.y>=wb.y && ib.y+ib.height<=wb.y+wb.height,'Composer clipped with help open');
  }
  assert(errors.length===0,`Browser errors: ${errors.join(', ')}`);
  assert(writes===0,'Unexpected write');
  return 'PASS: core states, 6 widths, scrolling, help/confirmation, reduced motion, no browser errors or writes; 4 screenshots';
}
