// Synthetic browser fixtures only; no actual database/model calls.
async page=>{
 const assert=(v,m)=>{if(!v)throw new Error(m)};
 await page.unrouteAll({behavior:'ignoreErrors'});await page.route('https://fonts.googleapis.com/**',r=>r.abort());await page.route('https://fonts.gstatic.com/**',r=>r.abort());
 const key='a'.repeat(64),id='11111111-1111-4111-8111-111111111111',cid='22222222-2222-4222-8222-222222222222';let records=[],conversations=[],writes=[],chats=[],release,hold=false;
 await page.route('**/api/**',async r=>{
  const req=r.request(),path=new URL(req.url()).pathname,body=req.postData()?req.postDataJSON():null;
  if(path.includes('/health'))return r.fulfill({json:{status:'ready',dependencies:{database:'ok'}}});
  if(path==='/api/chat'){chats.push({headers:req.headers(),body});return r.fulfill({json:{status:'ok',provider:'local',output:'پاسخ مصنوعی برای ذخیره'}})}
  if(path.startsWith('/api/memory')){
   assert(req.headers().authorization===`Bearer ${key}`,'Missing owner access key');
   assert(!JSON.stringify(body??{}).includes(key),'Key leaked into stored content');
   assert(!new URL(req.url()).search.includes(encodeURIComponent('خصوصی')),'Prior owner search was reused');
   if(req.method()==='GET')return r.fulfill({json:path.endsWith('/conversations/'+cid)?{...conversations[0],messages:[{role:'user',content:'پیام بازیابی‌شده مصنوعی'},{role:'assistant',content:'پاسخ بازیابی‌شده مصنوعی'}]}:path.endsWith('/conversations')?conversations:records});
   if(path.endsWith('/approvals'))return r.fulfill({json:{id,operation:body.operation,target_id:body.target_id,data:body.data,summary:'محتوا هنوز ذخیره نشده است؛ تأیید این نسخه لازم است.'}});
   writes.push({path,method:req.method(),body});if(hold)await new Promise(resolve=>release=resolve);
   if(path.includes('/conversations')){const row={id:cid,version:1,...body.data};conversations=[row];return r.fulfill({json:row})}
   if(req.method()==='DELETE'){records=[];return r.fulfill({json:{id,deleted:true}})}
   const row={...body.data,id,version:req.method()==='PATCH'?2:1};records=[row];return r.fulfill({json:row});
  }
  if(req.method()!=='GET')throw new Error('Unexpected write outside memory');return r.fulfill({json:[]});
 });
 await page.goto('http://127.0.0.1:5174');await page.getByRole('button',{name:'حافظه',exact:true}).click();
 const panel=page.getByRole('complementary',{name:'حافظه',exact:true}),dialog=panel.getByRole('dialog',{name:'تأیید ذخیره حافظه',exact:true});
 await panel.getByLabel('کلید دسترسی محلی',{exact:true}).fill(key);await panel.getByRole('button',{name:'باز کردن حافظه',exact:true}).click();await panel.getByRole('textbox',{name:'متن حافظه',exact:true}).waitFor();
 assert(!await panel.getByRole('checkbox',{name:'استفاده از حافظهٔ غیرحساس در گفتگو',exact:true}).isChecked(),'Context enabled without opt-in');
 await panel.getByRole('textbox',{name:'متن حافظه',exact:true}).fill('حافظه حساس مصنوعی');await panel.getByRole('button',{name:'پیش‌نمایش حافظه',exact:true}).click();await dialog.waitFor();assert(writes.length===0,'Stored before approval');assert((await dialog.innerText()).includes('حافظه حساس مصنوعی'),'Missing exact sensitive preview');
 await panel.getByRole('button',{name:'انصراف',exact:true}).click();assert(writes.length===0,'Cancellation stored data');
 await panel.getByRole('button',{name:'پیش‌نمایش حافظه',exact:true}).click();hold=true;await dialog.getByRole('button',{name:'تأیید و اجرا',exact:true}).evaluate(el=>{el.click();el.click()});await page.waitForTimeout(100);assert(writes.length===1,'Duplicate storage');hold=false;release();
 await panel.getByText('حافظه حساس مصنوعی',{exact:true}).waitFor();
 await panel.getByRole('button',{name:'ویرایش حافظه',exact:true}).click();await panel.getByRole('textbox',{name:'متن حافظه',exact:true}).fill('حافظه مصنوعی اصلاح شد');await panel.getByRole('button',{name:'پیش‌نمایش حافظه',exact:true}).click();await dialog.getByRole('button',{name:'تأیید و اجرا',exact:true}).click();await panel.getByText('حافظه مصنوعی اصلاح شد',{exact:true}).waitFor();
 await panel.getByRole('button',{name:'حذف حافظه',exact:true}).click();await dialog.waitFor();await panel.getByRole('button',{name:'انصراف',exact:true}).click();assert(writes.length===2,'Deletion before approval');
 await panel.getByRole('checkbox',{name:'استفاده از حافظهٔ غیرحساس در گفتگو',exact:true}).check();await panel.getByRole('button',{name:'بستن',exact:true}).click();
 await page.getByRole('textbox',{name:'فرمان یا پیام',exact:true}).fill('سلام حافظه');await page.getByRole('button',{name:'ارسال',exact:true}).click();await page.getByText('پاسخ مصنوعی برای ذخیره',{exact:true}).waitFor();assert(chats[0].headers['x-nexus-memory']==='true'&&chats[0].headers.authorization===`Bearer ${key}`,'Chat opt-in missing');
 await page.getByRole('button',{name:'حافظه',exact:true}).click();await panel.getByRole('button',{name:'پیش‌نمایش ذخیره گفتگوی اخیر',exact:true}).click();await dialog.waitFor();assert(writes.length===2,'History saved automatically');assert((await dialog.innerText()).includes('پاسخ مصنوعی برای ذخیره'),'History not previewed');await dialog.getByRole('button',{name:'تأیید و اجرا',exact:true}).click();await panel.getByRole('button',{name:'بازیابی گفتگو',exact:true}).waitFor();assert(writes.length===3,'History write missing');
 await panel.getByRole('button',{name:'بازیابی گفتگو',exact:true}).click();await panel.getByRole('button',{name:'بستن',exact:true}).click();await page.getByText('پیام بازیابی‌شده مصنوعی',{exact:true}).waitFor();
 await page.setViewportSize({width:390,height:844});await page.getByRole('button',{name:'حافظه',exact:true}).click();await panel.getByRole('button',{name:'حذف حافظه',exact:true}).click();await dialog.waitFor();await dialog.getByRole('button',{name:'انصراف',exact:true}).scrollIntoViewIfNeeded();await page.screenshot({path:'output/playwright/memory-phase1-mobile-verified.png',fullPage:true});await dialog.getByRole('button',{name:'انصراف',exact:true}).click();
 await page.getByRole('textbox',{name:'فرمان یا پیام',exact:true}).fill('پیش‌نویس خصوصی مالک اول');await panel.getByLabel('عنوان گفتگو',{exact:true}).fill('عنوان خصوصی مالک اول');await panel.getByLabel('جستجوی حافظه',{exact:true}).fill('جستجوی خصوصی');
 await panel.getByRole('button',{name:'قفل کردن حافظه',exact:true}).click();await panel.getByRole('textbox',{name:'کلید دسترسی محلی',exact:true}).waitFor();assert(!await panel.getByText('حافظه مصنوعی اصلاح شد',{exact:true}).count(),'Prior owner records remain visible');
 await page.waitForFunction(()=>document.querySelector('[aria-label="فرمان یا پیام"]').value==='');
 assert(await page.getByRole('textbox',{name:'فرمان یا پیام',exact:true}).inputValue()==='','Private composer draft survived lock');await panel.getByLabel('کلید دسترسی محلی',{exact:true}).fill(key);await panel.getByRole('button',{name:'باز کردن حافظه',exact:true}).click();await panel.getByLabel('عنوان گفتگو',{exact:true}).waitFor();assert(await panel.getByLabel('عنوان گفتگو',{exact:true}).inputValue()==='گفتگوی مصنوعی','Private title survived lock');assert(await panel.getByLabel('جستجوی حافظه',{exact:true}).inputValue()==='','Private query survived lock');
 await page.setViewportSize({width:1440,height:900});await page.screenshot({path:'output/playwright/memory-phase1-desktop-verified.png',fullPage:true});await panel.getByRole('button',{name:'حذف حافظه',exact:true}).click();await dialog.getByRole('button',{name:'تأیید و اجرا',exact:true}).click();await panel.getByText('حافظه‌ای پیدا نشد.',{exact:true}).waitFor();assert(writes.length===4&&writes[3].method==='DELETE','Confirmed deletion missing');
 assert(await page.evaluate(k=>!Object.values(localStorage).includes(k)&&!Object.values(sessionStorage).includes(k),key),'Key persisted in browser storage');
 return {result:'PASS',checks:'unlock, opt-in, sensitive preview/cancel/confirm, duplicate guard, update, confirmed deletion, history save/restore, logout, RTL mobile',writesMocked:writes.length,realWrites:0};
}
