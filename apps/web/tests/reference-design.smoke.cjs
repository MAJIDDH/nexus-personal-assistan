// Reference composition + interactions; all API traffic is intercepted, never touches real data.
async page => {
  const assert=(value,message)=>{if(!value)throw new Error(message)};
  await page.unrouteAll({behavior:'wait'});
  await page.route('https://fonts.googleapis.com/**',r=>r.abort());await page.route('https://fonts.gstatic.com/**',r=>r.abort());
  let writes=0,chatMode='ok';
  await page.route('**/api/**',r=>{
    const request=r.request(),path=new URL(request.url()).pathname;
    if(request.method()==='GET')return r.fulfill({json:path.includes('health')?{status:'ready',dependencies:{database:'ok'}}:[]});
    if(path==='/api/chat')return r.fulfill({json:chatMode==='ok'?{status:'ok',provider:'local',output:'سلام! برای برنامه‌ریزی امروز کنار شما هستم.'}:{status:'timeout',provider:'mock',message:'مهلت پاسخ مدل تمام شد؛ این پیام پاسخ هوش مصنوعی نیست.'}});
    writes++;return r.abort();
  });
  await page.addInitScript(()=>{const request=window.requestAnimationFrame.bind(window);window.animationRequests=0;window.requestAnimationFrame=callback=>{window.animationRequests++;return request(callback);};});
  await page.goto('http://127.0.0.1:5173');
  assert(await page.locator('[data-core-renderer="svg-robot"]').count()===1,'Reference robot missing');
  assert(await page.getByRole('button',{name:'ورودی صوتی؛ هنوز پیاده‌سازی نشده',exact:true}).isDisabled(),'Voice must be disabled');
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  const input=page.getByRole('textbox',{name:'فرمان یا پیام'});
  for(const size of [{width:1440,height:900},{width:1024,height:768},{width:768,height:1024},{width:390,height:844}]){
    await page.setViewportSize(size);
    const modules=page.locator('.satellite:visible');assert(await modules.count()===6,'All six modules must remain visible');
    const boxes=await modules.evaluateAll(nodes=>nodes.map(el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}}));
    for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){const a=boxes[i],b=boxes[j];assert(a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y,'Module overlap');}
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight+1),'Viewport overflow');
    const composer=await page.locator('.command-composer').boundingBox();assert(composer.y+composer.height<=size.height,'Input clipped');
    await page.screenshot({path:`output/playwright/reference-verified-${size.width}.png`,fullPage:true});
    for(const name of ['عامل‌ها','حافظه','مدیریت کسب‌وکار','وظایف','ایده‌های محتوا','اینستاگرام']){
      await page.getByRole('button',{name,exact:true}).click();
      await page.getByRole('complementary',{name,exact:true}).waitFor();
      assert(await page.locator('.energy-link.is-active').count()===1,'Active cable missing');
      await page.getByRole('button',{name:'بستن',exact:true}).click();
    }
  }
  const before=await page.evaluate(()=>window.animationRequests);await page.waitForTimeout(300);
  assert(await page.evaluate(()=>window.animationRequests)-before<=2,'Unexpected permanent JavaScript animation loop');
  const timing=await page.evaluate(()=>new Promise(resolve=>{const frames=[];let last=performance.now();const sample=now=>{frames.push(now-last);last=now;if(frames.length<30)requestAnimationFrame(sample);else{frames.sort((a,b)=>a-b);resolve({medianMs:Math.round(frames[15]*10)/10,p95Ms:Math.round(frames[28]*10)/10});}};requestAnimationFrame(sample);}));
  assert(timing.p95Ms<100,'Severe animation stalls');
  await page.getByRole('button',{name:'کنترل‌های گفتگو',exact:true}).click();
  await page.getByRole('region',{name:'کنترل‌های گفتگو',exact:true}).waitFor();
  await page.keyboard.press('Escape');assert(await page.getByRole('region',{name:'کنترل‌های گفتگو',exact:true}).count()===0,'Controls Escape failed');
  await input.fill('سلام');await page.getByRole('button',{name:'ارسال',exact:true}).click();
  await page.getByText('سلام! برای برنامه‌ریزی امروز کنار شما هستم.',{exact:true}).waitFor();
  const history=page.getByRole('button',{name:'تاریخچه گفتگو',exact:true});await history.click();assert(await page.getByRole('log',{name:'نتیجه فرمان'}).isHidden(),'History did not collapse');await history.click();
  chatMode='timeout';await input.fill('ادامه بده');await page.getByRole('button',{name:'ارسال',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('[data-neural-state]')?.dataset.neuralState==='error');
  await page.getByRole('button',{name:'فرمان وظایف',exact:true}).click();await input.fill('ایجاد وظیفه: بررسی رابط');await page.getByRole('button',{name:'ارسال',exact:true}).click();
  await page.getByRole('dialog',{name:'تأیید عملیات وظیفه'}).waitFor();assert(writes===0,'Unapproved write');await page.getByRole('button',{name:'انصراف',exact:true}).click();
  await page.setViewportSize({width:768,height:375});
  const shortBoxes=await page.locator('.satellite:visible').evaluateAll(nodes=>nodes.map(el=>{const r=el.getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height}}));
  for(let i=0;i<shortBoxes.length;i++)for(let j=i+1;j<shortBoxes.length;j++){const a=shortBoxes[i],b=shortBoxes[j];assert(a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y,'Landscape modules overlap');}
  assert(errors.length===0,`Browser errors: ${errors.join(', ')}`);
  await page.emulateMedia({reducedMotion:'reduce'});
  assert(await page.locator('.presence-shell').evaluate(el=>el.getAnimations({subtree:true}).every(a=>a.playState!=='running')),'Reduced motion leaves running animation');
  assert(await page.locator('canvas').count()===0,'Canvas loop retained');assert(writes===0,'Real write attempted');
  return {result:'PASS',checks:'robot, 4 widths, six modules, active cables, chat/history/error, confirmation, reduced motion, no writes',animationTiming:timing};
}
