# زیرساخت اجرای عامل — مرحلهٔ اول

تاریخ: ۲۰۲۶/۱۱/۲۷ · ADR 0010 همچنان **Proposed** است.

## دامنهٔ واقعی

این مرحله زیرساخت است، نه عامل تحقیقاتی یا برنامه‌ریز هوشمند آمادهٔ استفاده.
AgentModule موجود با APIهای `/api/agent/runs` توسعه یافته است؛ مسیرهای قبلی
Router، Chat، Task، Memory و Planner، قراردادهای approval و Remote Guard تغییر نکرده‌اند.
Planner به قرارداد مستقل از Provider متصل است؛ فعلاً فقط SyntheticRunPlanner وجود دارد.
این planner یک fixture را بررسی می‌کند و هدف طبیعی کاربر را تحلیل نمی‌کند. کیفیت Ollama فرض نشده است.

چرخه: پیشنهاد دادهٔ ساختاریافته → اعتبارسنجی قرارداد و allowlist سرور → checkpoint ارسال →
فراخوانی محدود ابزار → اعتبارسنجی خروجی و hash شاهد → بازبرنامه‌ریزی/پایان/درخواست دخالت مالک.
خروجی مدل یا متن هدف حق اجرای کد، تغییر permission، تأیید write یا افزودن ابزار ندارد.

تنها ابزار فعال `synthetic.inspect@1` است؛ هزینهٔ مجاز صفر. قراردادهای Task list و Memory context
به Executorهای موجود delegate می‌کنند، اما در این مرحله غیرفعال‌اند. ابزار write، مرورگر، جستجو،
n8n، MCP عملیاتی، shell یا inference خارجی اضافه یا فعال نشده‌اند.

## وضعیت، امنیت و محدودیت اجرا

- حالت‌ها: running، paused، awaiting_owner، cancelled، failed، unknown، succeeded.
- حداکثر ۸ فراخوانی ابزار، ۱۶ پیشنهاد، ۶۰ ثانیه کل، ۳ ثانیه planner، حداکثر ۵ ثانیه هر ابزار؛ lease ده‌ثانیه‌ای.
- پایان پس از هشتمین ابزار مجاز است؛ ابزار نهم رد می‌شود. موفقیت نیازمند شاهد معتبر است.
- مالک از Guard موجود، نشست مستقل UUID؛ owner/capability/approval ادعایی در بدنه پذیرفته نمی‌شوند.
- قفل سطری، fencing token و زمان PostgreSQL؛ قفل هنگام فراخوانی ابزار نگه داشته نمی‌شود.
- request_id با digest هدف/نشست؛ تکرار یکسان همان اجرا، payload متفاوت خطای ۴۰۹؛ سقف اتمیک پنج اجرای حل‌نشده برای هر مالک.
- شکست قطعاً بدون اثر، فقط با استثنای trusted adapter قابل بازبرنامه‌ریزی محدود است؛ timeout، crash یا قطع نامعلوم تکرار خودکار ندارد.
- توقف پیش از dispatch مانع ارسال است؛ رقابت توقف با checkpoint ارسال، unknown محسوب می‌شود؛ ادعای undo یا exactly-once خارجی نداریم.
- نتیجهٔ دیررس یا lease منقضی نمی‌تواند شاهد موفقیت ثبت کند. unknown قابل resume نیست؛ تسویه/بازاجرای واقعی آن در این مرحله پیاده نشده است.
- audit موجود فقط state، phase، version و شمارش می‌گیرد؛ نه هدف، ورودی/خروجی خام، کلید یا خطای Provider.
- checkpoint عملیاتی از حافظهٔ بلندمدت جداست؛ هیچ ذخیرهٔ خودکار Memory یا آموزش مدل انجام نمی‌شود.

## UI و ادامه پس از قطع

پنل «فعالیت عامل خودگردان · آزمایش زیرساخت» در ماژول عامل‌ها اضافه شده است.
هدف آزمایشی، مرحله، تعداد فراخوانی، شواهد معتبر، دلیل توقف و شناسهٔ اجرا نشان داده می‌شود.
توقف، ادامه، لغو و تازه‌سازی وضعیت وجود دارد؛ کلیک تکراری شروع مهار می‌شود.
هر هفت عامل، ربات، اتصالات و طراحی قبلی حفظ شده‌اند.

در sessionStorage فقط شناسهٔ اجرا و نشست ذخیره می‌شود؛ نه کلید/هدف/شاهد.
برای بازکردن checkpoint بعد از reload، همان مالک باید دوباره وارد شود. اطلاعات مالک قبلی
پیش از اجرای effect نیز از نمایش مالک جدید حذف می‌شوند. پنل پس از بازکردن خودکار اجرا را ادامه نمی‌دهد.
ادامه تا پایان فقط هنگام بازبودن پنل با درخواست‌های محدود advance انجام می‌شود؛ scheduler پس‌زمینه وجود ندارد.
deadline با resume تمدید نمی‌شود؛ پس از یک دقیقه، ادامه مجاز نیست. دخالت مالک فعلاً شامل کنترل اجراست؛
فرم پاسخ به سؤال planner یا تغییر برنامهٔ واقعی هنوز وجود ندارد.

## طرح PostgreSQL — منتظر تأیید جداگانه

`docs/proposals/012_autonomous_runs.sql` عمداً خارج از پوشهٔ migration است.
جدول agent_runs، indexها و گسترش سازگار allowlist audit موجود را پیشنهاد می‌کند.
هیچ DDL در startup یا service وجود ندارد. نبود جدول → 503 و پیام روشن UI؛ fallback حافظهٔ RAM نداریم.
مهاجرت اصلی **اجرا نشده است**. پیش از آن: تأیید مالک، بررسی ledger واقعی، backup قابل‌بازیابی،
آزمون روی clone ایزوله و زمان نگهداری برای قفل audit لازم است. شکست DDL در تراکنش rollback می‌شود؛
rollback برنامه جدول را حذف نمی‌کند و restore/حذف داده نیازمند مجوز مستقل است.

## بازتولید آزمون‌ها

در `apps/api`:

```powershell
npm test -- --runInBand
npm run test:e2e -- --runInBand
npx --no-install tsc --noEmit
npm run build
npx --no-install ts-node test/autonomous-postgres.integration.ts
```

آزمون آخر فقط کانتینر، volume، شبکه و credentials تصادفی خودش را استفاده می‌کند؛ نه dotenv/DATABASE_URL.
ساختار 001–011 و طرح 012 فقط روی همان PostgreSQL مصنوعی اعمال می‌شوند؛ پاک‌سازی فقط پس از کنترل label مالکیت.
بازیابی در process جدید Node، رقابت چند اجراکننده، شکست audit، عدم تغییر رکورد قبلی و timeout بررسی می‌شوند.

در `apps/web`: `npm test` و `npm run build`.
`tests/autonomous-activity.smoke.cjs` برای مرورگر واقعی با HTTP کاملاً مصنوعی است؛
هیچ کلید واقعی، Task/Memory واقعی یا API خارجی را استفاده نمی‌کند. runner آن باید Playwright ازپیش‌موجود
را به کار گیرد؛ هیچ نصب یا دانلود خودکار مجاز نیست.

## Playwright و مرحلهٔ Research Agent

منبع رسمی بررسی‌شده در ۲۷ نوامبر ۲۰۲۶: https://playwright.dev/docs/intro
پشتیبانی رسمی فعلی Windows 11+/Server 2019+/WSL است؛ Windows 10 رسماً تأیید نشده است.
دستگاه: Windows 10 Pro 19045، حدود ۷٫۸ GiB RAM قابل‌مشاهده.
CLI ازپیش‌موجود 0.1.22 با Playwright 1.64.0-alpha-1790635538000 و Chrome محلی برای QA استفاده شد؛
این آزمون محدود، تضمین سازگاری پایدار Windows 10 یا مرورگر عملیاتی نیست.
نمونهٔ مقطعی Working Set درخت هشت process مرورگر حدود ۷۰ MiB بود؛ peak، حافظهٔ GPU یا benchmark
مرورگری چندسایتی اندازه‌گیری نشده و حداقل RAM قابل اتکا از آن استنتاج نمی‌شود.

پیش‌نیاز مرحلهٔ بعد: تأیید/اعمال جداگانهٔ schema، معیار پایان قابل‌سنجش برای هدف، benchmark planner،
ابزار جستجو/دریافت فقط‌خواندنی با source/evidence واقعی، محدودیت egress/SSRF/redirect، سیاست prompt injection،
بودجهٔ زمان/حجم، worker و نشست مرورگر ایزوله، handoff انسانی CAPTCHA/MFA و رضایت انتقال اطلاعات.
فعال‌سازی ابزار واقعی، مرورگر یا Provider هیچ‌کدام از تأیید این زیرساخت استنتاج نمی‌شود.

## نتیجهٔ آزمون این مرحله

- API: ۴۴۸ تست در ۳۸ suite؛ HTTP/e2e: ۶۱ تست در ۳ suite؛ بدون شکست.
- frontend: ۸۲ تست؛ بدون شکست. TypeScript و build هر دو بخش موفق.
- PostgreSQL مستقل: ۱۹ گروه موفق، شامل بازیابی در process جدید Node؛ دیتابیس اصلی استفاده نشد.
- مرورگر واقعی با HTTP مصنوعی: ۲۱ بررسی موفق در عرض‌های ۳۹۰/۱۴۴۰؛ کنترل‌ها، منع شروع تکراری،
  reload بدون dispatch خودکار، ادامه، لغو، مانع migration، نبود overflow و reduced-motion.
- تصاویر: `output/autonomous-activity-{390,1440}.png` و `output/autonomous-evidence-{390,1440}.png`.
- بازبینی مستقل فقط‌خواندنی: ایرادهای lease، سقف آخرین مرحله، بازیابی وضعیت و نمایش اطلاعات مالک قبلی
  با تست بازتولید و اصلاح شدند؛ P0–P2 باز در دامنهٔ بررسی گزارش نشد. این نتیجه تضمین نبود همهٔ خطاها نیست.
- کانتینر، شبکه و volume آزمون با کنترل label پاک شدند. هیچ migration اصلی، inference خارجی،
  تغییر Task/Memory واقعی، تغییر کلید/مجوز/n8n یا عملیات Git انجام نشد.

آزمون UI از پاسخ مصنوعی استفاده کرده است؛ اتصال UI به PostgreSQL اصلی، کیفیت مدل، تحقیق اینترنتی،
عملیات واقعی مرورگر، benchmark peak RAM و اجرای مستقل بدون بازبودن UI **تأیید نشده‌اند**.

## فایل‌های تغییرکرده در این مرحله

- API: `apps/api/src/agent/autonomous-contract.ts`، `autonomous-tools.ts`، `autonomous-run.ts`،
  `autonomous-store.ts`، `autonomous.controller.ts` و wiring در `agent.module.ts`.
- آزمون API: `apps/api/src/agent/autonomous-run.spec.ts`،
  `apps/api/test/autonomous-run.e2e-spec.ts`، `autonomous-postgres.integration.ts`،
  `test/helpers/autonomous-test-store.ts` و `test/helpers/autonomous-restart-child.cjs`.
- UI: `apps/web/src/components/nexus/AutonomousActivityPanel.tsx`، دو خط اتصال در `AgentWorkspace.tsx`،
  `apps/web/src/lib/autonomous-run.ts` و قواعد CSS محدود به پنل در `apps/web/src/styles.css`.
- آزمون UI: `apps/web/tests/autonomous-run.test.mjs`، `autonomous-activity-owner.test.mjs` و `autonomous-activity.smoke.cjs`.
- مستندات: این گزارش، `docs/adr/0010-supervised-autonomous-execution.md` و
  `docs/proposals/012_autonomous_runs.sql`. هیچ dependency یا migration قابل اجرای خودکاری افزوده نشد.
