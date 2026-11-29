// All API responses are intercepted. No model calls or database writes.
async page => {
  const assert=(value,message)=>{if(!value)throw new Error(message)};
  await page.unrouteAll({behavior:'wait'});
  await page.route('https://fonts.googleapis.com/**',r=>r.abort());
  await page.route('https://fonts.gstatic.com/**',r=>r.abort());
  let release,requests=0,writes=0;
  await page.route('**/api/**',async r=>{
    const path=new URL(r.request().url()).pathname;
    if(r.request().method()==='GET')return r.fulfill({json:path.includes('health')?{status:'ready',dependencies:{database:'ok'}}:[]});
    if(path==='/api/chat'){requests++;await new Promise(resolve=>release=resolve);return r.fulfill({json:{status:'ok',provider:'local',output:'سلام. برای شروع آماده‌ام.'}})}
    writes++;await new Promise(resolve=>release=resolve);
    return r.fulfill({json:{id:'11111111-1111-4111-8111-111111111111',title:'آزمایش رابط',description:'',project_key:'personal',status:'open',priority_score:9,due_at:null,importance:3,urgency:3,created_at:'2026-10-28T00:00:00Z',updated_at:'2026-10-28T00:00:00Z',completed_at:null}});
  });
  await page.setViewportSize({width:1440,height:900});
  await page.goto('http://127.0.0.1:5173');
  assert(await page.locator('.presence-shell').count()===1,'Assistant-first shell missing');
  assert(await page.getByRole('button',{name:'گفتگوی فارسی',exact:true}).getAttribute('aria-pressed')==='true','Conversation must be the initial mode');
  const core=page.getByRole('button',{name:'ارتباط با نکسوس',exact:true});
  const input=page.getByRole('textbox',{name:'فرمان یا پیام'});
  const state=page.locator('[data-neural-state]');
  assert(await state.getAttribute('data-neural-state')==='idle','Initial state');
  assert(await page.locator('[data-core-renderer="svg-robot"]').count()===1,'Animated robot missing');
  await page.screenshot({path:'output/playwright/robot-flows-idle.png',fullPage:true});
  await core.click();assert(await input.evaluate(el=>el===document.activeElement),'Core must engage input');
  assert(await state.getAttribute('data-neural-state')==='listening','Input state missing');
  await page.getByRole('button',{name:'گفتگوی فارسی',exact:true}).click();
  await input.fill('سلام');await page.getByRole('button',{name:'ارسال',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('[data-neural-state]')?.dataset.neuralState==='thinking');
  await page.waitForTimeout(100);release();await page.getByText('سلام. برای شروع آماده‌ام.',{exact:true}).waitFor();
  await page.waitForFunction(()=>document.querySelector('[data-neural-state]')?.dataset.neuralState==='speaking');
  await page.screenshot({path:'output/playwright/robot-flows-conversation.png',fullPage:true});
  assert(requests===1 && writes===0,'Unexpected requests');
  await page.getByRole('button',{name:'فرمان وظایف',exact:true}).click();
  await input.fill('ایجاد وظیفه: آزمایش رابط');await page.getByRole('button',{name:'ارسال',exact:true}).click();
  assert(writes===0,'Write before confirmation');
  await page.screenshot({path:'output/playwright/robot-flows-confirmation.png',fullPage:true});
  await page.getByRole('button',{name:'انصراف',exact:true}).click();assert(writes===0,'Cancellation wrote');
  await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='فرمان یا پیام');
  await input.fill('ایجاد وظیفه: آزمایش رابط');await page.getByRole('button',{name:'ارسال',exact:true}).click();
  await page.getByRole('button',{name:'تأیید و ارسال',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('[data-neural-state]')?.dataset.neuralState==='executing');
  await page.waitForTimeout(100);release();await page.waitForFunction(()=>!document.querySelector('[aria-busy="true"]'));
  for(const size of [{width:1440,height:900},{width:900,height:700},{width:390,height:844},{width:375,height:667}]){
    await page.setViewportSize(size);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth && document.documentElement.scrollHeight<=innerHeight+1),'Fullscreen overflow');
    await page.getByRole('button',{name:'وظایف',exact:true}).click();
    const panel=page.getByRole('complementary',{name:'وظایف',exact:true});await panel.waitFor();
    await page.keyboard.press('Escape');assert(await panel.count()===0,'Escape did not close context');
    await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='وظایف');
    await page.getByRole('button',{name:'ابزارها',exact:true}).click();
    await page.getByRole('button',{name:'تنظیمات',exact:true}).click();
    await page.getByRole('complementary',{name:'تنظیمات',exact:true}).waitFor();
    await page.getByRole('button',{name:'بستن',exact:true}).click();
    await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='ابزارها',null,{timeout:1500});
    const cb=await page.locator('.command-composer').boundingBox(), kb=await core.boundingBox();
    assert(cb.y+cb.height<=size.height && cb.y>=kb.y+kb.height-1,'Composer overlaps core or viewport');
    await page.screenshot({path:`output/playwright/robot-flows-${size.width}.png`,fullPage:true});
  }
  await page.getByRole('button',{name:'گفتگوی فارسی',exact:true}).click();
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:'output/playwright/robot-flows-mobile-chat.png',fullPage:true});
  await page.getByRole('button',{name:'فرمان وظایف',exact:true}).click();
  for(const size of [{width:375,height:667},{width:844,height:390}]){
    await page.setViewportSize(size);
    await input.fill('ایجاد وظیفه: آزمایش رابط');await page.getByRole('button',{name:'ارسال',exact:true}).click();
    const satellites=await page.locator('.satellite:visible').evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};}));
    for(let i=0;i<satellites.length;i++)for(let j=i+1;j<satellites.length;j++){
      const a=satellites[i],b=satellites[j];assert(a.x+a.w<=b.x || b.x+b.w<=a.x || a.y+a.h<=b.y || b.y+b.h<=a.y,'Satellites overlap');
    }
    await page.getByRole('button',{name:'انصراف',exact:true}).click();
    const rect=await input.boundingBox();assert(rect.y+rect.height<=size.height,'Short viewport clips input');
  }
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.waitForFunction(()=>document.querySelector('[data-motion="reduced"]'));
  assert(await page.locator('.presence-shell').evaluate(el=>el.getAnimations({subtree:true}).every(a=>a.playState!=='running')),'Reduced motion leaves running animation');
  assert(writes===1,'Duplicate write');
  return 'PASS: five states, core interaction, context navigation, confirmation/cancel, 4 widths, reduced motion; all writes mocked';
}
