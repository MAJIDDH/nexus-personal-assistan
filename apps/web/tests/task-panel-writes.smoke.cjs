// Every API request is intercepted. No database or model writes.
async page=>{
  const assert=(v,m)=>{if(!v)throw new Error(m)};
  await page.unrouteAll({behavior:'wait'});await page.route('https://fonts.googleapis.com/**',r=>r.abort());await page.route('https://fonts.gstatic.com/**',r=>r.abort());
  const id='11111111-1111-4111-8111-111111111111',newId='22222222-2222-4222-8222-222222222222';
  const existing={id,title:'وظیفه موجود',description:'شرح',project_key:'golddyousefi',importance:3,urgency:3,priority_score:12,status:'open',due_at:null};
  const requests=[];let mode='hold',release;
  await page.route('**/api/**',async r=>{
    const req=r.request(),path=new URL(req.url()).pathname;
    if(req.method()==='GET')return r.fulfill({json:path.includes('health')?{status:'ready',dependencies:{database:'ok'}}:[existing]});
    requests.push({path,body:req.postDataJSON()});
    if(mode==='hold')await new Promise(resolve=>release=resolve);
    if(mode==='validation')return r.fulfill({status:400,json:{}});if(mode==='server')return r.fulfill({status:500,json:{}});if(mode==='network')return r.abort();if(mode==='malformed')return r.fulfill({json:{}});
    return r.fulfill({status:201,json:{...existing,id:path==='/api/tasks'?newId:id,title:path==='/api/tasks'?'عنوان برگشتی واقعی':'وضعیت برگشتی واقعی',status:req.postDataJSON().status??'open'}});
  });
  await page.goto('http://127.0.0.1:5174');await page.getByRole('button',{name:'وظایف',exact:true}).click();
  const panel=page.getByRole('complementary',{name:'وظایف',exact:true});
  const title=panel.getByRole('textbox',{name:'عنوان وظیفه',exact:true}),description=panel.getByRole('textbox',{name:'توضیحات (اختیاری)',exact:true});
  const submit=panel.getByRole('button',{name:'ثبت وظیفه',exact:true}),dialog=panel.getByRole('dialog',{name:'تأیید عملیات وظیفه',exact:true});
  const confirm=panel.getByRole('button',{name:'تأیید و ارسال',exact:true}),cancel=panel.getByRole('button',{name:'انصراف',exact:true});
  await panel.getByText(existing.title,{exact:true}).waitFor();
  await title.fill('بررسی | عنوان: فارسی');await description.fill('متن | بدون تفسیر: کامل');
  await panel.getByRole('slider',{name:/اهمیت/}).press('Home');for(let i=0;i<3;i++)await panel.getByRole('slider',{name:/اهمیت/}).press('ArrowLeft');
  await panel.getByRole('slider',{name:/فوریت/}).press('Home');await panel.getByRole('slider',{name:/فوریت/}).press('ArrowLeft');
  await submit.click();await page.waitForTimeout(100);assert(requests.length===0,'Panel wrote before explicit confirmation');await dialog.waitFor();
  for(const text of ['بررسی | عنوان: فارسی','متن | بدون تفسیر: کامل','golddyousefi','۴','۲'])assert((await dialog.innerText()).includes(text),`Preview omitted ${text}`);
  assert(await title.isDisabled(),'Editable preview');assert(await cancel.evaluate(el=>el===document.activeElement),'Cancel is not default focus');
  await page.keyboard.press('Enter');assert(requests.length===0,'Cancel wrote');assert(await title.inputValue()==='بررسی | عنوان: فارسی','Cancel lost draft');
  await submit.evaluate(el=>{el.click();el.click()});await dialog.waitFor();
  await confirm.evaluate(el=>{el.click();el.click()});await page.waitForFunction(()=>document.querySelector('[aria-label="نتیجه عملیات وظیفه"]')?.getAttribute('aria-busy')==='true');
  assert(requests.length===1,'Duplicate create');assert(await title.isDisabled(),'Form enabled while request pending');
  assert(JSON.stringify(requests[0].body)===JSON.stringify({title:'بررسی | عنوان: فارسی',description:'متن | بدون تفسیر: کامل',project_key:'golddyousefi',importance:4,urgency:2}),'Changed API body');
  mode='success';release();await panel.getByText('عنوان برگشتی واقعی',{exact:true}).waitFor();
  const result=panel.getByRole('status',{name:'نتیجه عملیات وظیفه',exact:true});assert((await result.innerText()).includes('عنوان برگشتی واقعی'),'No actual API response');
  const status=panel.getByRole('checkbox',{name:'تغییر وضعیت وظیفه موجود',exact:true});
  await status.click();await dialog.waitFor();assert(!await status.isChecked()&&requests.length===1,'Optimistic status write');
  for(const text of [id,existing.title,'باز','تکمیل شده'])assert((await dialog.innerText()).includes(text),`Status preview omitted ${text}`);
  await cancel.click();assert(!await status.isChecked()&&requests.length===1,'Status cancellation wrote');
  await status.click();mode='hold';await confirm.evaluate(el=>{el.click();el.click()});await page.waitForTimeout(100);assert(requests.length===2,'Duplicate status');
  assert(requests[1].path===`/api/tasks/${id}/status`&&requests[1].body.status==='completed','Status route changed');release();await panel.getByText('وضعیت برگشتی واقعی',{exact:true}).waitFor();
  assert(await panel.getByRole('checkbox',{name:'تغییر وضعیت وضعیت برگشتی واقعی',exact:true}).isChecked(),'Actual status not applied');
  for(const [nextMode,expected]of [['validation','نامعتبر'],['server','نامشخص'],['network','نامشخص'],['malformed','نامعتبر']]){
    mode=nextMode;await title.fill('تست خطا');await submit.click();await dialog.waitFor();const before=requests.length;await confirm.evaluate(el=>{el.click();el.click()});
    await result.getByText(expected,{exact:false}).waitFor();assert(requests.length===before+1,'Failure retried');assert(await confirm.count()===0,'Failed approval reusable');assert(await title.inputValue()==='','Uncertain draft can be resent accidentally');
  }
  await page.setViewportSize({width:390,height:844});await title.fill('تأیید موبایل');await submit.click();await dialog.waitFor();await cancel.scrollIntoViewIfNeeded();assert(await cancel.isVisible()&&await confirm.isVisible(),'Mobile controls hidden');
  assert(await dialog.getAttribute('dir')==='rtl','Confirmation RTL missing');await page.screenshot({path:'output/playwright/task-panel-confirmation.png',fullPage:true});await cancel.click();
  await title.fill('پیش‌نمایش کنار گذاشته‌شده');await submit.click();await dialog.waitFor();const before=requests.length;await page.keyboard.press('Escape');
  assert(await dialog.count()===0&&requests.length===before,'Escape executed or retained preview');
  await submit.click();await dialog.waitFor();await panel.getByRole('button',{name:'بستن',exact:true}).click();
  await page.getByRole('button',{name:'وظایف',exact:true}).click();await panel.getByText(existing.title,{exact:true}).waitFor();
  assert(await dialog.count()===0&&requests.length===before,'Closed panel retained an approval');
  return {result:'PASS',checks:'panel create/status previews, cancel, exact payloads, actual results, duplicate clicks, four error states, mobile RTL, Escape',writesIntercepted:requests.length,realWrites:0};
}
