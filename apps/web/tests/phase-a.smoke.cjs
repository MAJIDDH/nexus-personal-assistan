// Entire API is synthetic. No owner data, real model or database is used.
async page=>{
 const assert=(v,m)=>{if(!v)throw Error(m)};await page.unrouteAll({behavior:'ignoreErrors'});
 await page.route('https://**',r=>r.abort());
 const key='s'.repeat(64);let sessions=[],disposed=[],writes=0,hold=false,release,writeEntered;
 await page.route('**/api/**',async route=>{
  const req=route.request(),path=new URL(req.url()).pathname,body=req.postData()?req.postDataJSON():{};
  if(path.includes('/health'))return route.fulfill({json:{status:'ready',dependencies:{database:'ok'}}});
  if(path==='/api/agent/route'){
   if(body.text.startsWith('ایجاد وظیفه:'))return route.fulfill({json:{kind:'task-preview',approval:{id:'11111111-1111-4111-8111-111111111111',operation:'task.create',target_id:null,version:0,data:{title:'مصنوعی',description:'',project_key:'personal',importance:3,urgency:3,due_at:null},summary:'پیش‌نمایش مصنوعی',requires_confirmation:true}}});
   return route.fulfill({json:{kind:'chat',text:body.text}});
  }
  if(path.startsWith('/api/chat/sessions/')){disposed.push(path);return route.fulfill({json:{cleared:true}})}
  if(path==='/api/chat'){
   sessions.push(body);if(hold)await new Promise(r=>release=r);
   return route.fulfill({json:{status:'ok',provider:'local',output:'پاسخ مصنوعی '+sessions.length,context:{sessionId:body.session_id,retainedMessages:2,tokenBudget:6000,truncated:false,reset:sessions.length===1,temporary:true}}});
  }
  if(path==='/api/tasks'&&req.method()==='POST'){writes++;writeEntered=true;await new Promise(r=>release=r);return route.fulfill({json:{id:'22222222-2222-4222-8222-222222222222',...body,status:'open',priority_score:12}})}
  return route.fulfill({json:[]});
 });
 await page.goto('http://127.0.0.1:5173/');
 await page.getByRole('button',{name:'حافظه',exact:true}).first().click();
 let panel=page.getByRole('complementary',{name:'حافظه',exact:true});
 await panel.getByLabel('کلید دسترسی محلی',{exact:true}).fill(key);await panel.getByRole('button',{name:'باز کردن حافظه',exact:true}).click();
 await panel.getByLabel('متن حافظه',{exact:true}).waitFor();await panel.getByRole('button',{name:'بستن',exact:true}).click();
 const input=page.getByRole('textbox',{name:'فرمان یا پیام'}),send=page.getByRole('button',{name:'ارسال',exact:true});
 const submit=async text=>{await input.fill(text);await send.click();};
 await submit('برای یک پروژه مصنوعی هم‌فکری کنیم');await page.getByText('پاسخ مصنوعی 1',{exact:true}).waitFor();
 await submit('پیشنهاد قبلی را کوتاه‌تر کن');await page.getByText('پاسخ مصنوعی 2',{exact:true}).waitFor();
 assert(sessions[0].session_id===sessions[1].session_id&&!('history' in sessions[1]),'client echo instead of server context');
 await page.getByRole('button',{name:'گفتگوی تازه',exact:true}).click();await submit('موضوع تازه');await page.getByText('پاسخ مصنوعی 3',{exact:true}).waitFor();assert(sessions[2].session_id!==sessions[1].session_id,'topic not isolated');
 for(const width of [1440,390]){await page.setViewportSize({width,height:width===390?844:960});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'horizontal overflow');assert(await input.isVisible()&&await send.isVisible(),'composer hidden');await page.screenshot({path:'output/phase-a-'+width+'.png'});}
 hold=true;await submit('پاسخ طولانی');await page.getByRole('button',{name:'توقف پاسخ',exact:true}).click();release();hold=false;await page.getByText('دریافت پاسخ متوقف شد',{exact:true}).waitFor();
 await submit('ایجاد وظیفه: مصنوعی');await page.getByRole('button',{name:'تأیید و ارسال',exact:true}).click();
 await page.waitForFunction(()=>true);while(!writeEntered)await page.waitForTimeout(20);
 await page.getByRole('button',{name:'حافظه',exact:true}).first().click();panel=page.getByRole('complementary',{name:'حافظه',exact:true});
 await panel.getByRole('checkbox',{name:'استفاده از حافظهٔ غیرحساس در گفتگو'}).check();await page.waitForTimeout(150);release();
 await panel.getByRole('button',{name:'بستن',exact:true}).click();
 await page.waitForTimeout(200);assert(await input.isEnabled(),'memory consent stranded an operational write');assert(await page.locator('[data-neural-state="executing"]').count()===0,'operational execution state stranded after consent toggle');assert(writes===1,'duplicate task write');
 return {result:'PASS',serverSessions:true,topicReset:true,cancel:true,desktopMobile:true,consentDuringWrite:true,writesSynthetic:writes,disposed:disposed.length,realDbWrites:0};
}
