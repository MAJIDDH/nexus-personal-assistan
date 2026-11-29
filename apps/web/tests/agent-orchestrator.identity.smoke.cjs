// Hold an old-scope task response while unlocking a new memory identity.
async page=>{
 const assert=(v,m)=>{if(!v)throw Error(m)};await page.unrouteAll({behavior:'ignoreErrors'});await page.route('https://fonts.googleapis.com/**',r=>r.abort());await page.route('https://fonts.gstatic.com/**',r=>r.abort());let release;
 const title='داده مشترک متعلق به درخواست قبلی',task={id:'11111111-1111-4111-8111-111111111111',title,description:'',project_key:'personal',importance:3,urgency:3,priority_score:12,status:'open',due_at:null};
 await page.route('**/api/**',async r=>{const path=new URL(r.request().url()).pathname;
  if(path.includes('/health'))return r.fulfill({json:{status:'ready',dependencies:{database:'ok'}}});
  if(path.startsWith('/api/memory'))return r.fulfill({json:[]});
  if(path==='/api/tasks'){await new Promise(resolve=>release=resolve);try{return await r.fulfill({json:[task]})}catch{return}}
  throw Error('Unexpected request');
 });
 await page.goto('http://127.0.0.1:5173');await page.getByRole('textbox',{name:'فرمان یا پیام',exact:true}).fill('وظایف باز');await page.getByRole('button',{name:'ارسال',exact:true}).click();
 await page.getByRole('button',{name:'حافظه',exact:true}).click();const panel=page.getByRole('complementary',{name:'حافظه',exact:true});await panel.getByLabel('کلید دسترسی محلی',{exact:true}).fill('k'.repeat(64));await panel.getByRole('button',{name:'باز کردن حافظه',exact:true}).click();await panel.getByLabel('متن حافظه',{exact:true}).waitFor();
 release();await page.waitForTimeout(300);await panel.getByRole('button',{name:'بستن',exact:true}).click();assert(!(await page.locator('[role="log"]').textContent()).includes(title),'Old task response leaked into new owner session');assert(!await page.getByRole('textbox',{name:'فرمان یا پیام',exact:true}).isDisabled(),'Composer stuck after identity transition');

 await page.goto('http://127.0.0.1:5173');await page.getByRole('textbox',{name:'فرمان یا پیام',exact:true}).fill('ایجاد وظیفه: پیش‌نمایش مصنوعی');await page.getByRole('button',{name:'ارسال',exact:true}).click();await page.getByRole('dialog',{name:'تأیید عملیات وظیفه',exact:true}).waitFor();
 await page.getByRole('button',{name:'حافظه',exact:true}).click();await panel.getByLabel('کلید دسترسی محلی',{exact:true}).fill('k'.repeat(64));await panel.getByRole('button',{name:'باز کردن حافظه',exact:true}).click();await panel.getByLabel('متن حافظه',{exact:true}).waitFor();await panel.getByRole('button',{name:'بستن',exact:true}).click();assert(await page.getByRole('dialog',{name:'تأیید عملیات وظیفه',exact:true}).count()===0,'Old preview survived identity change');
 await page.goto('http://127.0.0.1:5173');await page.getByRole('textbox',{name:'فرمان یا پیام',exact:true}).fill('ایجاد وظیفه: ثبت مصنوعی');await page.getByRole('button',{name:'ارسال',exact:true}).click();await page.getByRole('button',{name:'تأیید و ارسال',exact:true}).click();await page.waitForTimeout(100);
 await page.getByRole('button',{name:'حافظه',exact:true}).click();await panel.getByLabel('کلید دسترسی محلی',{exact:true}).fill('k'.repeat(64));await panel.getByRole('button',{name:'باز کردن حافظه',exact:true}).click();await panel.getByLabel('متن حافظه',{exact:true}).waitFor();release();await panel.getByRole('button',{name:'بستن',exact:true}).click();await page.waitForTimeout(100);
 const result=await page.locator('[role="log"]').textContent();assert(result.includes('ممکن است ثبت شده باشد'),'Missing uncertain-write warning');assert(!result.includes(title),'Old write result leaked');assert(!await page.getByRole('textbox',{name:'فرمان یا پیام',exact:true}).isDisabled(),'Composer stuck after write transition');
 return {result:'PASS',oldScopeResponseDiscarded:true,previewInvalidated:true,uncertainWriteWarning:true,composerEnabled:true,realWrites:0};
}
