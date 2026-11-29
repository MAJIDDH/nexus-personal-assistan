# Backend-authoritative local orchestration

## Selected read days (local pilot)

`وظایف فردا`, `فردا چه کارهایی دارم؟`, `برنامه فردا`, and an explicit Jalali day
such as `وظایف ۱۴۰۵/۰۹/۰۱` / `برنامه 1405-9-1` use the same authenticated task
executor. Persian, Arabic and Latin digits, `/`, `-`, `.`, whitespace around numeric
separators, and full month names such as `۱ آذر ۱۴۰۵` are accepted. Years 1300–1499
are supported; incomplete, invalid, mixed-calendar or multiple-day input requires clarification.

Jalali dates are round-tripped using the runtime Persian calendar. Tehran civil-day
boundaries use the runtime timezone database, including historical midnight transitions.
Ranges are start-inclusive/end-exclusive. Selected-day task reports and plans include
only active tasks due in that day: overdue tasks from other days, undated tasks and
high-priority tasks from other days are not silently added. Existing `برنامه امروز`
candidate policy remains unchanged. Scores use report time, not a simulated future time.
There is no hourly scheduling or previous-message reference resolution.

The existing readonly repeatable-read candidate scan, result limits, counts, sources,
and explicit incompleteness warnings are retained. Signed read cursors bind owner,
filter, selected-day provenance and interval; switching days requires a new first page.
These selectors do not change write-date parsing, approvals, memory consent, or UTC storage.

`POST /api/agent/route` is the authenticated deterministic router. Frontend routing is an advisory convenience and a way to open local sign-in; it grants no execution authority. Tasks, task audit, task feedback, memory and chat use the existing local Bearer identity mapping (`MEMORY_ACCESS_KEYS_JSON`, retained for configuration compatibility). No model output is accepted as an approval, tool call or execution plan.

- Task reads use server-derived owner IDs. Task create/update/status requests require an owner-bound, exact-payload, version-bound server approval in `X-Nexus-Approval`.
- Task preview, confirmation and cancellation reuse the existing Persian confirmation component and client single-use protections; the server enforces consumption, expiry, cancellation and concurrent version protection atomically.
- Memory management requests open the existing owner-scoped panel; context reads require separate explicit opt-in. Sensitive content is not automatically copied or sent to a model. Memory's existing approval/audit flow is unchanged.
- Chat is now authenticated even when persistent memory retrieval is off. Memory retrieval remains a separate explicit opt-in and includes only the same owner's unexpired non-sensitive memories. Model responses remain inert text.
- Key changes discard previews/drafts/results, abort pending requests and ignore stale completions, including failed cancellation responses. Aborting an approved write never claims to undo a database commit.

See [BACKEND_ORCHESTRATION.md](BACKEND_ORCHESTRATION.md) for migration risks, API contracts, tests and limits. The previous shared-task fallback is removed. All pre-migration tasks remain unchanged and unassigned, hidden from user APIs until a separately reviewed ownership migration is supplied. There is no public claiming endpoint and no automatic assignment to the first key.

## Deterministic assistant reads and pagination

The existing authenticated `POST /api/agent/route` supports `خلاصه وضعیت من`, `وظایف امروز`,
`اولویت‌های من`, `وظایف عقب‌افتاده`, `جستجوی حافظه: برنامه` and a two-section request such as
`وظایف امروز | حافظه: برنامه`. Common finite aliases include `کارهای امروزم رو نشون بده`,
`امروز چه کارهایی دارم؟`, `کدوم کارهام اولویت بالاتری دارن؟`, `چه کارهایی عقب افتاده؟`,
`از برنامه چی یادت هست؟` and polite prefixes. Command labels normalize consistently while memory
query data and task titles retain their original text. Ambiguous IDs and mixed reads/writes require
clarification; neither retrieved text nor model output enters planning. `گفتگو:` still escapes routing.

Reads go only through TaskAgentExecutor.read and MemoryAgentExecutor.context; no ModelService or
Ollama participates. Task reads authorize the existing `task.list` capability. Filtering, ranking,
exact total counting and page selection happen in a single parameterized PostgreSQL statement,
scoped to the authenticated owner. The old 200-row management-list window is not used for command
reports. The existing raw `GET /api/tasks` management contract remains unchanged.

Task pages display at most 10 rows, ordered by priority descending, deadline ascending (NULL last),
then UUID ascending. High priority uses the existing score threshold 16. Today uses the existing
Asia/Tehran relative-date resolver, with an inclusive start and exclusive next-day boundary. Overdue
means active tasks whose deadline precedes the report instant, including earlier deadlines today.
Summary counts cover all matching active tasks, not just a display/read window.

`read-result` retains its version-1 message and source metadata and adds bounded structured entries,
summary/warning/note fields, and task `page: {total, offset, nextCursor, hasPrevious, asOf}`. Legacy
list commands retain `task-result` with `data/details/high` and an additive `report` carrying the same
paged report; task-details responses retain their original contract. The current frontend recognizes
both and offers next-page and restart controls. A following request resends the original command
and optional `cursor`; cursors are rejected on writes, details and memory-only requests.

Read cursors use HMAC integrity with a process-local random key (no configured/persisted secret).
They bind owner, filter, report instant, Tehran day, last sort tuple, offset and owned-data revision,
expire after 10 minutes, and grant no write authority. PostgreSQL deadline precision is preserved.
The count and page share one database statement snapshot. Subsequent pages freeze scoring/day time;
changes through the existing task/version API invalidate the cursor with 409 instead of silently
skipping/repeating records. Restarting the API also invalidates cursors. This is a local single-process
MVP: multi-replica cursor sharing and arbitrary direct-SQL changes without version updates are not
supported. Exact counts and revision checks scan the owner's matching data; no new index migration
was needed for the tested local workload.

Memory still requires explicit `X-Nexus-Memory: true`, independently on every page request. Existing
owner, confirmed-status, source ownership, expiry and sensitivity filters remain authoritative.
Context search stays lexical and bounded (4 records and 3200 serialized characters), never promises
an exhaustive list, and excludes sensitive content even when storage was approved. Authorization
errors fail closed; other section failures remain visibly unavailable rather than fabricated empty
results. Cursor/validation conflicts ask for a fresh report.

Desktop retains the existing full text presentation. Mobile places counts/warnings first, keeps them
visible while scrolling, and moves UUIDs/source references to keyboard-accessible disclosure details.
Pagination uses the same single-flight/identity-change protection as command submission. Connection,
timeout, cancellation and unreadable-response errors are Persian and never trigger automatic retry.
Existing write preview, explicit UI confirmation, one-use approval, cancellation and audit are unchanged.

Verification: API unit/security/date/contract tests; web adapter and report rendering tests; and
`cd apps/api; node -r ts-node/register test/assistant-read.integration.ts` for real authenticated HTTP,
PostgreSQL filtering/counts, full keyset traversal (ties/NULL/microseconds), scope/tampering/expiry,
changed-data rejection and owner-bound one-use audited writes. That integration test never loads
dotenv/app DB settings: it requires a cached postgres:16-alpine image, creates labelled independent
network/volume/credentials and synthetic data, and removes only ownership-verified resources.

## Daily Planning MVP (daily-v1)

`برنامه امروز`، `برنامه امروزم رو بده`، `امروز چیکار کنم؟` و `برای امروز برنامه بریزیم`
به همان router سرور و TaskAgentExecutor می‌رسند. پیشنهادها فقط خواندنی‌اند؛ مدل، approval
یا مسیر write در این شاخه فراخوانی نمی‌شود. UI و هفت عامل موجود حفظ شده‌اند.

TasksService.read فیلتر planning را پیش از LIMIT اعمال می‌کند: وظایف فعال با موعد قبل
از پایان امروز تهران (شامل عقب‌افتاده‌ها)، یا امتیاز اولویت حداقل 16. dailyCandidates
همان read و cursor را روی یک اتصال PostgreSQL در تراکنش REPEATABLE READ READ ONLY
به کار می‌برد؛ تمام صفحات یک snapshot دارند. زمان امتیاز و مرز روز ثابت‌اند.
حداکثر 100 صفحه / 1000 نامزد و بودجه بین صفحات 2500ms، statement_timeout برابر 3000ms
است. رسیدن به سقف، نتیجه ناقص اعلام می‌کند؛ شکست query هیچ برنامه ساختگی تولید نمی‌کند.

تابع خالص rankDailyTasks با سیاست daily-v1: موعد پیش از پایان امروز، امتیاز نزولی،
ترجیح پروژه صریحاً تأییدشده، موعد صعودی و UUID پایدار. موعد بحرانی در v1 همان امروز
یا گذشته است؛ عقب‌افتاده بودن به تنهایی امتیاز مهم امروز را پنهان نمی‌کند.
فقط 10 پیشنهاد نمایش داده می‌شود؛ کل نامزدها، بررسی‌شده، پیشنهادی، خارج از نمایش
و بررسی‌نشده جدا اعلام می‌شوند. تعداد، تعداد نامزدهای منطبق است نه همه وظایف کاربر.
هر پیشنهاد دلیل و منبع واقعی دارد. مدت کار، ساعات آزاد و وابستگی‌ها موجود نیستند؛
بنابراین این خروجی برنامه ساعتی یا ادعای امکان تکمیل همه پیشنهادها نیست.

ترجیح ساختاریافته اختیاری فقط برای همین درخواست:
`برنامه امروز | ترجیح تأییدشده پروژه: nexus`
این انتخاب رتبه‌بندی است، نه تأیید عملیات؛ ذخیره نمی‌شود. متن آزاد حافظه هرگز به ترجیح
یا دستور تبدیل نمی‌شود. زمینه اختیاری `برنامه امروز | حافظه: موضوع` فقط با رضایت مستقل
X-Nexus-Memory و MemoryAgentExecutor.context خوانده می‌شود؛ سیاست مالکیت، حساسیت و
انقضای موجود حفظ شده‌اند. این زمینه snapshot مستقل دارد و در رتبه‌بندی دخالت ندارد.
هیچ migration، dependency یا تنظیم جدید لازم نیست.
