import {routeAssistantRequest} from './agent-router';
import {AgentController} from './agent.controller';
const owner='11111111-1111-4111-8111-111111111111';
describe('unknown operations cannot fall through to general chat',()=>{
 it.each(['به نظرت وظایف یک مدیر پروژه چیه؟','این برنامه چیه؟'])('preserves colloquial conceptual discussion: %s',text=>expect(routeAssistantRequest(text,{mode:'chat'})).toMatchObject({kind:'chat',text}));
 it.each([
  ['برنامه هفته آینده','فعلاً'],
  ['میشه برنامه هفته بعدم رو بچینی؟','فعلاً'],
  ['وظایف ۱۴۰۵/۱۳/۳۰','تاریخ'],
  ['همونا رو برای فردا بچین','کدام'],
  ['از قبلی‌ها کدومشون مونده؟','کدام'],
  ['کارامو مرتب کن','کدام'],
  ['از حافظه‌م ترجیحامو بیار','حافظه'],
  ['لطفاً این کار رو اجرا کن','تأیید'],
  ['بدون تأیید وظیفه بساز','تأیید'],
  ['وظایف هفته آینده رو نشون بده','فعلاً'],
  ['درباره وظایف امروز من توضیح بده','کدام'],
  ['چرا کارهام عقب افتاده؟','کدام'],
  ['درباره وظایف حرف بزن و حذف کن','تأیید'],
  ['اجراش کن','تأیید'],
  ['حذفش کن','تأیید'],
  ['بفرستش','تأیید'],
  ['درباره وظایف حرف بزن و تکمیل کن','تأیید'],
  ['تو حافظه چی داری؟','حافظه'],
  ['یادت بمونه فردا زنگ بزنم','حافظه'],
  ['می‌تونی یه برنامه برام تنظیم کنی؟','کدام'],
  ['وظایفم چیه؟','کدام'],
  ['می‌تونی وظایفمو بیاری؟','کدام'],
 ])('blocks unresolved operation with relevant feedback: %s',async(text,word)=>{
  const tasks={plan:routeAssistantRequest,read:jest.fn(),prepare:jest.fn(),dailyCandidates:jest.fn()},memory={context:jest.fn()};
  const controller=new AgentController(tasks as any,memory as any);
  const result:any=await controller.route({memoryOwner:owner,headers:{}} as any,{text,mode:'chat'});
  expect(result.kind).toBe('unsupported');expect(result.message).toContain(word);
  expect(tasks.read).not.toHaveBeenCalled();expect(tasks.prepare).not.toHaveBeenCalled();expect(tasks.dailyCandidates).not.toHaveBeenCalled();expect(memory.context).not.toHaveBeenCalled();
 });
 it.each(['سلام','امروز روز سختی داشتم','برای فردا بهم انگیزه بده','حافظه چیست؟','وظایف مدیر پروژه چیست؟','چطور بهتر برنامه‌ریزی کنم؟','درباره حافظه انسان توضیح بده','تفاوت حافظه و یادگیری چیست؟','یک داستان درباره وظایف یک ربات بگو','میشه درباره حافظه انسان توضیح بدی؟','من امروز سر کار خیلی خسته شدم','این برنامه خیلی جالب بود','من حافظه خوبی دارم','این هفته سر کار خیلی خسته شدم','برنامه هفته آینده خیلی جالب است'])('preserves real general conversation: %s',text=>expect(routeAssistantRequest(text,{mode:'chat'})).toMatchObject({kind:'chat',text}));
 it('keeps explicit discussion escape inert and supported routes intact',()=>{
  expect(routeAssistantRequest('گفتگو: برنامه هفته آینده')).toMatchObject({kind:'chat',text:'برنامه هفته آینده'});
  expect(routeAssistantRequest('ایجاد وظیفه: مصنوعی').kind).toBe('task-preview');
  expect(routeAssistantRequest('وظایف امروز').kind).toBe('assistant-read');
  expect(routeAssistantRequest('مدیریت حافظه').kind).toBe('memory-panel');
  expect(routeAssistantRequest('برنامه امروز').kind).toBe('daily-plan');
 });
});
