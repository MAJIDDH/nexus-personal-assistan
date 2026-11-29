import {randomUUID} from 'node:crypto';
import {ChatContextManager} from './chat-context';
describe('selected-model context budget',()=>{
 it('trims old context in pairs within the server model budget',()=>{
  const manager=new ChatContextManager();try{const lease=manager.begin('synthetic',randomUUID(),false,false,[{role:'user',content:'قدیمی'.repeat(50)},{role:'assistant',content:'پاسخ قدیمی'.repeat(50)}]);
   const input=(manager.input as any)(lease,'پیام تازه',undefined,200);expect(input.history).toEqual([]);expect(lease.truncated).toBe(true);expect(Buffer.byteLength(JSON.stringify(input))).toBeLessThanOrEqual(200);
  }finally{manager.destroy()}
 });
});
