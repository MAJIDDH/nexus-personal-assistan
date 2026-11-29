import { useEffect, useRef, type RefObject } from 'react';
import type { TaskWritePlan } from '@/lib/task-write-commands';

/** The same Persian preview and safe default focus for panel and command writes. */
export function TaskWriteConfirmation({ write, onConfirm, onCancel, cancelRef }: {
  write: TaskWritePlan;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
  cancelRef?: RefObject<HTMLButtonElement | null>;
}) {
  const localCancel = useRef<HTMLButtonElement>(null);
  const button = cancelRef ?? localCancel;
  useEffect(() => { button.current?.focus(); }, [write, button]);
  return <div dir="rtl" role="dialog" aria-label="تأیید عملیات وظیفه" aria-modal="false" className="glass rounded-xl p-3 text-sm">
    <p className="mb-2 font-semibold">پیش‌نمایش؛ هنوز درخواستی ارسال نشده است.</p>
    <div className="max-h-[35vh] overflow-y-auto whitespace-pre-wrap break-words text-xs leading-6">{write.summary.split(/([A-Za-z0-9][A-Za-z0-9:._()+-]*(?: \(UTC\))?)/g).map((part, index) => index % 2 ? <bdi dir="ltr" key={index}>{part}</bdi> : part)}</div>
    <div className="mt-3 flex gap-3">
      <button type="button" onClick={onConfirm} className="rounded-lg bg-primary px-3 py-2 text-primary-foreground">تأیید و ارسال</button>
      <button ref={button} type="button" onClick={onCancel} className="rounded-lg border border-primary/40 px-3 py-2">انصراف</button>
    </div>
  </div>;
}
