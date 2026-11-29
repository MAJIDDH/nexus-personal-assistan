import {parseInput} from './task-validation';
describe('authoritative due date validation',()=>{
 it.each(['2026-02-30T00:00:00Z','2026-10-29T12:00:00','2026-10-29T24:00:00Z','2026-13-01','yesterday'])('rejects ambiguous or invalid dates: %s',due_at=>expect(()=>parseInput({title:'مصنوعی',due_at},false)).toThrow());
 it('canonicalizes explicit offsets and date-only compatibility before approval',()=>{expect(parseInput({title:'مصنوعی',due_at:'2026-10-29T12:00:00+03:30'},false).due_at).toBe('2026-10-29T08:30:00.000Z');expect(parseInput({title:'مصنوعی',due_at:'2026-10-29'},false).due_at).toBe('2026-10-29T00:00:00.000Z');});
});
