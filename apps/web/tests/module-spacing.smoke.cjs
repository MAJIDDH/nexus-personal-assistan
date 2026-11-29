// UI-only fixtures: no real API/model/database writes.
async page => {
  const assert=(v,m)=>{if(!v)throw new Error(m)};
  await page.unrouteAll({behavior:'wait'});
  await page.route('https://fonts.googleapis.com/**',r=>r.abort());await page.route('https://fonts.gstatic.com/**',r=>r.abort());
  let writes=0;await page.route('**/api/**',r=>{if(r.request().method()!=='GET'){writes++;return r.abort()}return r.fulfill({json:r.request().url().includes('health')?{status:'ready',dependencies:{database:'ok'}}:[]})});
  await page.goto('http://127.0.0.1:5173');
  for(const size of [{width:1440,height:900},{width:1024,height:768},{width:768,height:1024},{width:390,height:844},{width:375,height:667},{width:768,height:375}]){
    await page.setViewportSize(size);await page.waitForTimeout(120);
    const result=await page.locator('.presence-modules').evaluate(nav=>{
      const rect=id=>{const r=nav.querySelector(`.satellite-${id}`).getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height}};
      const left=['agents','memory','gallery'].map(rect),right=['tasks','ideas','instagram'].map(rect);
      const bounds=nav.getBoundingClientRect();
      const cableErrors=[...nav.querySelectorAll('.cable-strand:not(.cable-offset)')].map((p,i)=>{const ids=['agents','memory','gallery','tasks','ideas','instagram'];const b=rect(ids[i]);const point=p.getPointAtLength(0).matrixTransform(p.getScreenCTM());return Math.max(Math.abs(point.x-(i<3?b.x+b.w:b.x)),Math.abs(point.y-(b.y+b.h/2)))});
      return{left,right,center:bounds.x+bounds.width/2,cableErrors};
    });
    for(const column of [result.left,result.right]){
      assert(Math.max(...column.map(b=>b.x))-Math.min(...column.map(b=>b.x))<1.5,`Column alignment ${size.width}`);
      const gaps=[column[1].y-column[0].y-column[0].h,column[2].y-column[1].y-column[1].h];
      assert(Math.min(...gaps)>=7.9,`Module overlap/insufficient gap ${size.width}: ${gaps}`);
      assert(Math.abs(gaps[0]-gaps[1])<1.5,`Unequal vertical spacing ${size.width}: ${gaps}`);
    }
    result.left.forEach((a,i)=>{const b=result.right[i];assert(Math.abs(a.y-b.y)<1.5&&Math.abs(a.w-b.w)<1.5&&Math.abs((a.x+a.w/2+b.x+b.w/2)/2-result.center)<1.5,'Asymmetric module pair')});
    assert(Math.max(...result.cableErrors)<1.5,'Cables detached after resize');
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight+1),'Viewport overflow');
    if([1440,1024,768,390].includes(size.width)&&size.height>600)await page.screenshot({path:`output/playwright/module-spacing-${size.width}.png`,fullPage:true});
  }
  await page.setViewportSize({width:390,height:844});
  const business=page.getByRole('button',{name:'مدیریت کسب‌وکار',exact:true});assert(await business.count()===1,'Visible module rename missing');
  assert(await page.locator('.satellite-gallery small').innerText()==='مدیریت فعالیت‌های تجاری','Wrong subtitle');
  assert(await page.locator('.satellite-gallery small').isVisible(),'Mobile subtitle hidden');
  await business.click();await page.getByRole('complementary',{name:'مدیریت کسب‌وکار',exact:true}).waitFor();
  assert(await page.locator('.satellite-gallery').getAttribute('aria-expanded')==='true','Existing gallery identifier changed');
  await page.getByRole('button',{name:'بستن',exact:true}).click();
  await page.getByRole('button',{name:'ابزارها',exact:true}).click();await page.getByRole('navigation',{name:'ناوبری اصلی'}).getByRole('button',{name:'مدیریت کسب‌وکار',exact:true}).waitFor();
  assert(writes===0,'Unexpected write');return 'PASS: symmetric columns, equal >=8px gaps, attached cables, six responsive sizes, gallery rename/identifier/menu, no writes';
}
