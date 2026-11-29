/** Real browser interaction, synthetic intercepted HTTP only. No real owner/session/DB is used. */
module.exports=async page=>{
 const checks=[],check=(name,pass)=>{checks.push({name,pass:!!pass});if(!pass)throw Error(name)};
 const base='http://127.0.0.1:4359',runs=new Map();let creates=0,mode='normal',sequence=0,advanceCalls=0;
 await page.route('**/*',route=>route.request().url().startsWith(base)?route.continue():route.abort());
 await page.route('**/api/**',async route=>{
  const req=route.request(),url=new URL(req.url()),path=url.pathname;const body=req.method()==='POST'?req.postDataJSON():null;
  if(path==='/api/agent/runs'&&req.method()==='POST'){
   creates++;if(mode==='migration')return route.fulfill({status:503,json:{message:'schema absent'}});
   const id='33333333-3333-4333-8333-'+String(++sequence).padStart(12,'0');const run={id,session:body.session_id,mode:'synthetic',goal:body.goal,state:'running',phase:'plan',steps:0,plans:0,maxSteps:8,deadline:Date.now()+60000,version:1,reason:'فقط مصنوعی',observations:[]};runs.set(id,run);return route.fulfill({json:run});
  }
  const matched=path.match(/^\/api\/agent\/runs\/([0-9a-f-]+)(?:\/(advance|control))?$/);
  if(matched){const run=runs.get(matched[1]);if(!run)return route.fulfill({status:404,json:{}});
   if(matched[2]==='advance'){advanceCalls++;if(mode==='slow')await new Promise(r=>setTimeout(r,1200));if(run.state==='running'){if(!run.steps){run.steps=1;run.plans=1;run.phase='observe';run.reason='شاهد مصنوعی تأیید شد';run.observations=[{step:1,tool:'synthetic.inspect',status:'verified',source:'synthetic:fixture-v1',digest:'a'.repeat(64)}];}else{run.state='succeeded';run.reason='آزمون مصنوعی پایان یافت؛ تحقیق واقعی انجام نشد.';}}}
   if(matched[2]==='control'){run.state=body.action==='resume'?'running':body.action==='pause'?'paused':'cancelled';run.reason='کنترل مالک ثبت شد';}
   return route.fulfill({json:run});
  }
  if(path.startsWith('/api/memory/'))return route.fulfill({json:[]});
  if(path==='/api/agent/tasks/status')return route.fulfill({json:{agent:'tasks',capabilities:['task.list'],latest:null}});
  if(req.method()!=='GET')throw Error('Unexpected non-synthetic write: '+path);
  return route.fulfill({json:path.includes('health')?{status:'ready',dependencies:{database:'ok'}}:[]});
 });
 const login=async()=>{await page.getByRole('button',{name:'حافظه',exact:true}).click();await page.getByRole('textbox',{name:'کلید دسترسی محلی'}).fill('synthetic_owner_key_'.padEnd(64,'s'));await page.getByRole('button',{name:'باز کردن حافظه',exact:true}).click();await page.getByRole('button',{name:'قفل کردن حافظه',exact:true}).waitFor();await page.getByRole('button',{name:'بستن',exact:true}).click();};
 const open=async()=>{await page.getByRole('button',{name:'عامل‌ها',exact:true}).click();await page.locator('.autonomous-activity > summary').click();};
 for(const width of [1440,390]){
  mode='normal';await page.setViewportSize({width,height:900});await page.goto(base);await page.evaluate(()=>sessionStorage.clear());await login();await open();
  check('seven-agents-'+width,await page.getByRole('navigation',{name:'عامل‌های تخصصی'}).getByRole('button').count()===7);
  const before=creates;await page.getByRole('button',{name:'شروع آزمون مصنوعی',exact:true}).dblclick();await page.getByRole('heading',{name:'آزمون مصنوعی تأیید شد',exact:true}).waitFor();check('duplicate-start-'+width,creates-before===1);
  check('truthful-synthetic-'+width,(await page.locator('.autonomous-activity').innerText()).includes('تحقیق واقعی انجام نشد'));
  await page.getByText('شواهد و شناسهٔ اجرا',{exact:true}).click();await page.screenshot({path:'output/autonomous-evidence-'+width+'.png',fullPage:true});
  await page.getByRole('button',{name:'آزمون جدید',exact:true}).click();mode='slow';await page.getByRole('button',{name:'شروع آزمون مصنوعی',exact:true}).click();await page.getByRole('button',{name:'توقف',exact:true}).click();await page.getByRole('heading',{name:'متوقف',exact:true}).waitFor();
  check('pause-'+width,await page.getByRole('button',{name:'ادامه',exact:true}).isEnabled());const advancesBeforeReload=advanceCalls;await page.reload();await login();await open();await page.getByRole('heading',{name:'متوقف',exact:true}).waitFor();check('restore-without-auto-dispatch-'+width,advanceCalls===advancesBeforeReload);mode='normal';await page.getByRole('button',{name:'ادامه',exact:true}).click();await page.getByRole('heading',{name:'آزمون مصنوعی تأیید شد',exact:true}).waitFor();check('resume-'+width,true);
  await page.getByRole('button',{name:'آزمون جدید',exact:true}).click();await page.getByRole('button',{name:'شروع آزمون مصنوعی',exact:true}).click();await page.getByRole('button',{name:'لغو اجرا',exact:true}).click();await page.getByRole('heading',{name:'لغوشده',exact:true}).waitFor();check('cancel-'+width,await page.getByRole('button',{name:'ادامه',exact:true}).isDisabled());
  const count=advanceCalls;await page.getByRole('button',{name:'تازه‌سازی وضعیت',exact:true}).click();check('cancel-no-replay-'+width,advanceCalls===count);
  await page.getByRole('button',{name:'آزمون جدید',exact:true}).click();mode='migration';await page.getByRole('button',{name:'شروع آزمون مصنوعی',exact:true}).click();await page.getByText('اجرای پایدار هنوز آماده نیست؛ طرح migration باید جداگانه تأیید و اعمال شود.',{exact:true}).waitFor();check('migration-blocker-'+width,true);
  check('no-horizontal-overflow-'+width,await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.screenshot({path:'output/autonomous-activity-'+width+'.png',fullPage:true});await page.getByRole('button',{name:'بستن',exact:true}).click();
 }
 await page.emulateMedia({reducedMotion:'reduce'});check('reduced-motion',await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches));
 return {checks,passed:checks.length,widths:[1440,390],externalCalls:0,realWrites:0};
};
