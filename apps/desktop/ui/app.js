const invoke=window.__TAURI__.core.invoke;
const status=document.getElementById('status'),refresh=document.getElementById('refresh');
let busy=false;
async function check(){if(busy)return;busy=true;refresh.disabled=true;status.textContent='در حال بررسی اتصال ایزوله…';try{const r=await invoke('check_backend');status.textContent=r.connected?`Backend ایزوله متصل است؛ ${r.task_count} وظیفه مصنوعی. هیچ داده واقعی خوانده نشد.`:r.message;}catch{status.textContent='ارتباط در دسترس نیست؛ داده‌ای تغییر نکرد.';}finally{busy=false;refresh.disabled=false;}}
refresh.addEventListener('click',check);
document.getElementById('minimize').addEventListener('click',()=>invoke('window_action',{action:'minimize'}).catch(()=>{}));
document.getElementById('hide').addEventListener('click',()=>invoke('window_action',{action:'hide'}).catch(()=>{}));
check();
