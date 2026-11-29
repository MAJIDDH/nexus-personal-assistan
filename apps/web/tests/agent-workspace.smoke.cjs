async page=>{
 const assert=(v,m)=>{if(!v)throw Error(m)};
 await page.route('https://fonts.googleapis.com/**',r=>r.abort());await page.route('https://fonts.gstatic.com/**',r=>r.abort());
 await page.route('**/api/**',r=>{if(r.request().method()!=='GET')throw Error('Unexpected write');return r.fulfill({json:r.request().url().includes('content-ideas')?[]:{status:'ready',dependencies:{database:'ok'}}})});await page.reload();
 for(const width of [1440,390]){await page.setViewportSize({width,height:900});
 const nodes=page.locator('.satellite');assert(await nodes.count()===6,'six home nodes');
 for(const label of ['عامل‌ها','گفتگو','وظایف','حافظه','تقویم','تنظیمات'])assert(await page.locator('.satellite').getByText(label,{exact:true}).count()===1,'missing '+label);
 await page.getByRole('button',{name:'عامل‌ها',exact:true}).click();assert(await page.getByRole('navigation',{name:'عامل‌های تخصصی'}).getByRole('button').count()===7,'seven agents');
 await page.getByRole('button',{name:/عامل حسابداری و موجودی/}).click();await page.getByText('Accounting Inventory Agent (Ounce / Pejvak)',{exact:true}).waitFor();assert(await page.getByRole('button',{name:'اجرا در دسترس نیست'}).isDisabled(),'planned disabled');
 await page.screenshot({path:'output/agent-workspace-'+width+'.png',fullPage:true});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'horizontal overflow');
 await page.getByRole('navigation',{name:'ابزارهای زیرمجموعهٔ عامل‌ها'}).getByRole('button',{name:/ایده‌های محتوا/}).click();await page.locator('#context-tool').getByRole('heading',{name:'ایده‌های محتوا',exact:true}).waitFor();await page.getByRole('button',{name:'بستن',exact:true}).click();
 await page.getByRole('button',{name:'تقویم',exact:true}).click();await page.getByText('برای دیدن موعد وظایف خود وارد شوید.',{exact:false}).waitFor();await page.getByRole('button',{name:'بستن',exact:true}).click();
 }await page.emulateMedia({reducedMotion:'reduce'});return {passed:true,widths:[1440,390],writes:0};
}


