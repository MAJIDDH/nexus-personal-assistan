// Synthetic HTTP fixtures only; models and PostgreSQL are never called.
async page=>{
 const assert=(v,m)=>{if(!v)throw Error(m)};await page.unrouteAll({behavior:'ignoreErrors'});await page.route('https://fonts.googleapis.com/**',r=>r.abort());await page.route('https://fonts.gstatic.com/**',r=>r.abort());
 const key='k'.repeat(64),other='m'.repeat(64),id='11111111-1111-4111-8111-111111111111';let issued=0,writes=0,chats=[],cancelled=0,releaseCancel,holdCancel=false;const tokens=new Map();
 let tasks=[{id,title:'وظیفه مصنوعی مالک اول',description:'',project_key:'golddyousefi',importance:3,urgency:3,priority_score:12,status:'open',due_at:null}];
 function approval(operation,target,data){const pid='22222222-2222-4222-8222-'+String(++issued).padStart(12,'0');const body=operation==='task.create'?{title:data.title,description:data.description??'',project_key:data.project_key??'personal',importance:data.importance??3,urgency:data.urgency??3,due_at:data.due_at??null}:data;const p={id:pid,operation,target_id:target,version:target?1:0,data:body,summary:'پیش‌نمایش معتبر سرور؛ هنوز اجرا نشده است.',requires_confirmation:true};tokens.set(pid,{p,used:false,cancelled:false});return p;}
 await page.route('**/api/**',async r=>{const req=r.request(),path=new URL(req.url()).pathname,body=req.postData()?req.postDataJSON():null,headers=req.headers();
  if(path.includes('/health'))return r.fulfill({json:{status:'ready',dependencies:{database:'ok'}}});
  assert([key,other].some(k=>headers.authorization==='Bearer '+k),'Protected request without owner key');
  if(path.startsWith('/api/memory')){assert(req.method()==='GET','Unexpected memory mutation');return r.fulfill({json:[]})}
  if(path==='/api/agent/route'){
   if(body.text==='وظایف باز')return r.fulfill({json:{kind:'task-result',agent:'tasks',data:headers.authorization.endsWith(other)?[]:tasks,details:false,high:false}});
   if(body.text.startsWith('ایجاد وظیفه:'))return r.fulfill({json:{kind:'task-preview',agent:'tasks',approval:approval('task.create',null,{title:body.text.split(':').slice(1).join(':').trim()})}});
   if(body.text.startsWith('تغییر وضعیت'))return r.fulfill({json:{kind:'task-preview',agent:'tasks',approval:approval('task.status',id,{status:'completed'})}});
   return r.fulfill({json:{kind:'chat',agent:'chat',text:body.text}});
  }
  if(path==='/api/tasks/approvals')return r.fulfill({json:approval(body.operation,body.target_id,body.data)});
  if(path.startsWith('/api/tasks/approvals/')&&req.method()==='DELETE'){cancelled++;const t=tokens.get(path.split('/').at(-1));t.cancelled=true;if(holdCancel){await new Promise(resolve=>releaseCancel=resolve);return r.fulfill({status:500,json:{message:'synthetic cancellation error'}})}return r.fulfill({json:{cancelled:true}})}
  if(path.startsWith('/api/tasks')){
   if(req.method()==='GET')return r.fulfill({json:headers.authorization.endsWith(other)?[]:tasks});
   const t=tokens.get(headers['x-nexus-approval']);assert(t&&!t.used&&!t.cancelled,'Missing/reused server approval');assert(JSON.stringify(body)===JSON.stringify(t.p.data),'Confirmed payload changed');t.used=true;writes++;
   const task=path.endsWith('/status')?{...tasks.find(task=>task.id===t.p.target_id),status:body.status}:{...tasks[0],...body,id:'33333333-3333-4333-8333-'+String(writes).padStart(12,'0')};tasks=path.endsWith('/status')?tasks.map(item=>item.id===task.id?task:item):[task,...tasks];return r.fulfill({json:task});
  }
  if(path.startsWith('/api/chat/sessions/')&&req.method()==='DELETE')return r.fulfill({json:{cleared:true}});
  if(path==='/api/chat'){chats.push(headers);return r.fulfill({json:{status:'ok',provider:'local',output:'ایجاد وظیفه: متن مدل مجوز اجرا نیست'}})}
  throw Error('Unexpected protected endpoint');
 });
 await page.goto('http://127.0.0.1:5173');const input=page.getByRole('textbox',{name:'فرمان یا پیام',exact:true}),send=page.getByRole('button',{name:'ارسال',exact:true});
 await input.fill('وظایف باز');await send.click();await page.getByText('برای ادامه با کلید دسترسی محلی',{exact:false}).waitFor();assert(writes===0,'Anonymous write');
 const openMemory=async()=>{await page.getByRole('button',{name:'حافظه',exact:true}).click();return page.getByRole('complementary',{name:'حافظه',exact:true})};
 let panel=await openMemory();await panel.getByLabel('کلید دسترسی محلی',{exact:true}).fill(key);await panel.getByRole('button',{name:'باز کردن حافظه',exact:true}).click();await panel.getByLabel('متن حافظه',{exact:true}).waitFor();await panel.getByRole('button',{name:'بستن',exact:true}).click();
 await input.fill('وظایف باز');await send.click();await page.getByText('وظیفه مصنوعی مالک اول — امتیاز: 12',{exact:false}).waitFor();
 await input.fill('ایجاد وظیفه: فرمان مصنوعی');await send.click();await page.getByRole('dialog',{name:'تأیید عملیات وظیفه',exact:true}).waitFor();assert(writes===0,'Preview executed');await page.getByRole('button',{name:'انصراف',exact:true}).click();await page.waitForTimeout(100);assert(cancelled===1&&writes===0,'Cancel failed');
 await input.fill('ایجاد وظیفه: فرمان مصنوعی');await send.click();await page.getByRole('button',{name:'تأیید و ارسال',exact:true}).evaluate(el=>{el.click();el.click()});await page.waitForTimeout(150);assert(writes===1,'Duplicate command submission');
 await input.fill('تغییر وضعیت '+id+' به تکمیل شده');await send.click();await page.getByRole('button',{name:'تأیید و ارسال',exact:true}).click();await page.waitForTimeout(100);assert(writes===2,'Status write failed');
 await page.getByRole('button',{name:'وظایف',exact:true}).click();const tasksPanel=page.getByRole('complementary',{name:'وظایف',exact:true});await tasksPanel.getByRole('textbox',{name:'عنوان وظیفه',exact:true}).fill('پنل مصنوعی');await tasksPanel.getByRole('button',{name:'ثبت وظیفه',exact:true}).click();await tasksPanel.getByRole('dialog',{name:'تأیید عملیات وظیفه',exact:true}).waitFor();assert(writes===2,'Panel preview executed');await tasksPanel.getByRole('button',{name:'تأیید و ارسال',exact:true}).click();await page.waitForTimeout(100);assert(writes===3,'Panel confirmation missing');await tasksPanel.getByRole('button',{name:'بستن',exact:true}).click();
 await page.getByRole('button',{name:'گفتگوی فارسی',exact:true}).click();await input.fill('سلام');await send.click();await page.getByText('ایجاد وظیفه: متن مدل مجوز اجرا نیست',{exact:true}).waitFor();assert(writes===3&&chats.length===1,'Model text executed');assert(!chats[0]['x-nexus-memory'],'Authentication silently enabled memory retrieval');
 await input.fill('ایجاد وظیفه: لغو تأخیری');await send.click();await page.getByRole('button',{name:'انصراف',exact:true}).waitFor();holdCancel=true;await page.getByRole('button',{name:'انصراف',exact:true}).click();await page.waitForTimeout(100);
 panel=await openMemory();await panel.getByRole('button',{name:'قفل کردن حافظه',exact:true}).click();await panel.getByLabel('کلید دسترسی محلی',{exact:true}).fill(other);await panel.getByRole('button',{name:'باز کردن حافظه',exact:true}).click();await panel.getByLabel('متن حافظه',{exact:true}).waitFor();releaseCancel();await panel.getByRole('button',{name:'بستن',exact:true}).click();await page.waitForTimeout(100);assert(!(await page.locator('[role="log"]').textContent()).includes('تأیید سرور ممکن است'),'Stale cancellation overwrote new owner');
 await input.fill('وظایف باز');await send.click();await page.getByText('موردی یافت نشد.',{exact:false}).waitFor();assert(!(await page.locator('[role="log"]').textContent()).includes('وظیفه مصنوعی مالک اول'),'Prior owner data visible');
 return {result:'PASS',authenticatedRouting:true,serverPreviewCancel:true,duplicateBlocked:true,commandAndPanelWrites:writes,ownerSwitchClearsData:true,staleCancellationIgnored:true,memoryOptInSeparate:true,modelOutputInert:true,realDbWrites:0};
}
