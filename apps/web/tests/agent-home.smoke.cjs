async page=>{
 await page.unrouteAll({behavior:'ignoreErrors'});await page.route('https://fonts.googleapis.com/**',r=>r.abort());await page.route('https://fonts.gstatic.com/**',r=>r.abort());await page.route('**/api/**',r=>r.fulfill({json:{status:'ready',dependencies:{database:'ok'}}}));await page.reload();
 await page.getByRole('button',{name:'فرمان وظایف',exact:true}).click();await page.getByRole('button',{name:'گفتگو',exact:true}).click();if(await page.getByRole('button',{name:'گفتگوی فارسی',exact:true}).getAttribute('aria-pressed')!=='true')throw Error('Chat module does not select chat');
 for(const width of [1440,390]){await page.setViewportSize({width,height:900});await page.screenshot({path:'output/agent-home-'+width+'.png',fullPage:true});const boxes=await page.locator('.satellite').evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}}));for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){const a=boxes[i],b=boxes[j];if(a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y)throw Error('module overlap');}}
 return {chatNavigation:true,moduleOverlap:false};
}
