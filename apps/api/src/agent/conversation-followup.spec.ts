import {routeAssistantRequest} from './agent-router';
import {parseAssistantRead} from './assistant-read';
describe('conversation edits are not task summary reads',()=>{
 it.each(['خلاصه‌ش کن، خیلی خودمونی.','خلاصه اش کن','خلاصه بگو کدام بخش گفتگوی ما داده بود و کدام بخش درخواست توضیح.','خلاصه پاسخ قبلی را بگو','خلاصه این متن را توضیح بده'])('keeps text discussion in chat: %s',text=>{
  expect(parseAssistantRead(text)).toBeNull();expect(routeAssistantRequest(text,{mode:'chat'})).toMatchObject({kind:'chat',text});
 });
 it.each(['خلاصه وضعیت من','خلاصه وظایف من','خلاصه کارهام'])('preserves deterministic authorized summaries: %s',text=>expect(routeAssistantRequest(text).kind).toBe('assistant-read'));
 it.each(['خلاصه','خلاصه وضعیت نامعلوم','خلاصه کن و حذف کن','خلاصه وظایف و همه را تکمیل کن','خلاصه اش کن و اجرا کن'])('never grants unresolved writes or guessed data: %s',text=>expect(routeAssistantRequest(text).kind).toBe('unsupported'));
});
