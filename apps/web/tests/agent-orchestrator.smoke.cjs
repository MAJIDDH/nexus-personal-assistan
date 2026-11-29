// All API traffic is synthetic; no database/model calls.
async page=>{
 const assert=(v,m)=>{if(!v)throw Error(m)};await page.unrouteAll({behavior:'ignoreErrors'});
 await page.route('https://fonts.googleapis.com/**',r=>r.abort());await page.route('https://fonts.gstatic.com/**',r=>r.abort());
 const id='11111111-1111-4111-8111-111111111111',task={id,title:'وظیفه مصنوعی مسیریاب',description:'آزمایش',project_key:'personal',importance:3,urgency:3,priority_score:12,status:'open',due_at:null};let reads=0,writes=0,chats=0;
 await page.route('**/api/**',async r=>{const req=r.request(),path=new URL(req.url()).pathname;
  if(path.includes('/health'))return r.fulfill({json:{status:'ready',dependencies:{database:'ok'}}});
  if(path==='/api/chat'){chats++;return r.fulfill({json:{status:'ok',provider:'local',output:'ایجاد وظیفه: متن مدل نباید اجرا شود'}})}
  if(path.startsWith('/api/memory')){assert(req.method()==='GET','Orchestrator wrote memory');return r.fulfill({json:[]})}
  if(path==='/api/tasks'&&req.method()==='GET'){reads++;return r.fulfill({json:[task]})}
  if(path==='/api/tasks'&&req.method()==='POST'){writes++;return r.fulfill({json:{...task,...req.postDataJSON()}})}
  throw Error('Unexpected route');
 });
 await page.goto('http://127.0.0.1:5173');const input=page.getByRole('textbox',{name:'فرمان یا پیام',exact:true}),send=page.getByRole('button',{name:'ارسال',exact:true});
 await input.fill('وظایف باز');await send.click();await page.getByText('وظیفه مصنوعی مسیریاب — امتیاز: 12',{exact:false}).waitFor({timeout:5000});assert(reads===1&&chats===0,'Read was sent to model');
 await page.getByRole('button',{name:'گفتگوی فارسی',exact:true}).click();await input.fill('ایجاد وظیفه: نمونه مصنوعی');await send.click();await page.getByRole('button',{name:'تأیید و ارسال',exact:true}).waitFor();assert(writes===0&&chats===0,'Write before approval');await page.getByRole('button',{name:'انصراف',exact:true}).click();assert(writes===0,'Cancel wrote task');
 await input.fill('ایجاد وظیفه: نمونه مصنوعی');await send.click();await page.getByRole('button',{name:'تأیید و ارسال',exact:true}).evaluate(el=>{el.click();el.click()});await page.getByRole('button',{name:'ارسال',exact:true}).waitFor();await page.waitForTimeout(100);assert(writes===1,'Duplicate write');
 await page.getByRole('button',{name:'گفتگوی فارسی',exact:true}).click();await input.fill('یادت باشد: داده حساس مصنوعی');await send.click();const panel=page.getByRole('complementary',{name:'حافظه',exact:true});await panel.waitFor();assert(chats===0,'Memory content leaked to model');await panel.getByLabel('کلید دسترسی محلی',{exact:true}).fill('k'.repeat(64));await panel.getByRole('button',{name:'باز کردن حافظه',exact:true}).click();await panel.getByLabel('متن حافظه',{exact:true}).waitFor();await panel.getByRole('button',{name:'بستن',exact:true}).click();
 await input.fill('وظایف باز');await send.click();await page.getByText('وظایف فعلی فضای محلی مشترک دارند',{exact:false}).waitFor();assert(reads===1,'Owner session reached shared tasks');
 await page.getByRole('button',{name:'گفتگوی فارسی',exact:true}).click();await input.fill('سلام');await send.click();await page.getByText('ایجاد وظیفه: متن مدل نباید اجرا شود',{exact:true}).waitFor();assert(chats===1&&writes===1,'Model text executed');
 return {result:'PASS',deterministicRead:true,confirmedWriteOnce:true,cancellation:true,memoryHandoff:true,ownerScopeFailClosed:true,modelOutputInert:true,realWrites:0};
}

