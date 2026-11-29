# AI Gateway محدود — گزارش و راهنمای عملیاتی

تاریخ: 2026-11-24. ADR 0009 همچنان **Proposed** است. مالک پیاده‌سازی محدود و آزمایش migration افزایشی را فقط روی PostgreSQL ایزوله تأیید کرده است؛ این تأیید شامل فعال‌سازی Provider، کلید واقعی یا migration دیتابیس اصلی نیست.

## معماری اجراشده

فایل‌های این مرحله (مسیرها از ریشه مخزن):

- هسته: `apps/api/src/app.module.ts` و در `apps/api/src/ai/`: `model-provider.ts`، `model-registry.ts`، `model.service.ts`، `remote-access.service.ts`، `remote-access.controller.ts`، `chat.controller.ts`، `chat-context.ts`، `nexus-identity.ts`، `openai-compatible.provider.ts`، `gateway-benchmark.ts`.
- schema: `apps/api/src/database/migrations/011_gateway_free_quotas.sql`؛ فایل 010 تغییر نکرده است.
- آزمون‌ها در `apps/api/src/ai/`: `intelligent-gateway.spec.ts`، `openai-compatible.spec.ts`، `gateway-context.spec.ts`، `gateway-benchmark.spec.ts`؛ در `apps/api/test/`: `gateway-free-postgres.integration.ts`، `gateway-chat.scenarios.ts`، `remote-access-postgres.integration.ts`.
- benchmark آفلاین: `apps/api/scripts/gateway-benchmark.cjs`.
- frontend: `apps/web/src/lib/chat.ts` و `apps/web/tests/gateway-chat.test.mjs`؛ Shell، CSS و طراحی تغییر نکرده‌اند.
- مستندات: همین فایل، `docs/AI_GATEWAY.md` و توضیح مجوز محدود در `docs/adr/0009-intelligent-core-multimodel-gateway.md`؛ وضعیت ADR عوض نشده است.

```mermaid
flowchart LR
 UI[Chat موجود] --> Auth[احراز هویت مالک]
 Auth --> Context[Context Manager موقت و محدود]
 Context --> Model[ModelService / Fast]
 Model --> Registry[Registry سروری: modelId و adapterId مستقل]
 Model --> Guard[Remote Guard موجود]
 Guard --> PG[رضایت، سهمیه، رزرو و audit در PostgreSQL]
 Guard --> Preflight[اعتبارسنجی و آماده‌سازی بدون شبکه]
 Preflight --> Permit[بازبینی نهایی و مجوز یک‌بارمصرف]
 Permit --> HTTP[OpenAI-compatible adapter]
 HTTP --> Response[متن و usage اعتبارسنجی‌شده]
```

- Mock و Ollama حفظ شده‌اند. سه adapter سروری Groq/OpenRouter/BigModel به DI اضافه شده‌اند، اما تمام مدل‌های Remote در Registry **غیرفعال** هستند و قیمت قابل استفاده تعریف نشده است.
- Registry شامل Provider، adapter، Model ID، قرارداد v1، حدود context/خروجی، قابلیت‌های اعلام‌شده، وضعیت verification، قیمت و metadata سهمیه است. capability اعلام‌شده به معنی آزمون زنده یا اجازه tool use نیست. context اعلام‌نشده Groq تا بررسی مدل منتخب خالی می‌ماند.
- adapter جدید فقط متن می‌پذیرد؛ هیچ ابزار، Executor، write یا approval را فراخوانی نمی‌کند. خروجی دارای tool call، پاسخ ناقص، مدل متفاوت، usage نامعتبر یا حجم بیش از حد رد می‌شود. هویت مستقل NEXUS در prompt مشترک تعریف شده است.
- URLها ثابت و سروری‌اند؛ redirect ممنوع است. HTTP loopback فقط با گزینه صریح constructor برای تست استفاده می‌شود و از body یا env عمومی قابل انتخاب نیست.
- adapterهای جدید فقط با `zeroPriceOnly` مجازند. OpenRouter به upstreamهای مشخص، `allow_fallbacks:false` و سقف قیمت ورودی/خروجی صفر محدود است؛ plugins خاموش‌اند. Groq/BigModel قرارداد یکسان را در HTTP جعلی گذرانده‌اند؛ سازگاری زنده هنوز تأیید نشده است.
- هیچ fallback خارجی، پولی یا retry خودکار وجود ندارد. fallback موجود Mock در UI صریحاً پاسخ واقعی معرفی نمی‌شود. Deep/Council اجرا نشده‌اند؛ API فعلاً فقط Fast را می‌پذیرد.

## قرارداد افزایشی Chat

قرارداد قبلی بدون تغییر کار می‌کند. فیلدهای اختیاری جدید:

```json
{
  "message": "سلام نکسوس",
  "model_id": "groq/qwen",
  "mode": "fast",
  "timeout_ms": 30000,
  "include_metrics": true,
  "remote": {
    "request_id": "UUID تازه برای هر درخواست منطقی",
    "consent_id": "UUID رضایت همین مالک",
    "policy_version": "remote-v1",
    "scopes": ["message"]
  }
}
```

این مثال قالب است؛ UUIDهای واقعی لازم‌اند. `owner` فقط از احراز هویت سرور می‌آید. فعال‌بودن مدل، body یا متن مدل رضایت نیست. تاریخچه غیرخالی به scope مستقل `history` و حافظه به `memory`، opt-in حافظه موجود و `remoteMemoryAllowed` نیاز دارد. تمام فیلترهای حساسیت/انقضا/مالکیت MemoryAgentExecutor حفظ شده‌اند. Context Manager زمینه را با سقف محافظه‌کارانه UTF-8 مدل محدود می‌کند و حذف زمینه را در metadata اعلام می‌کند؛ حافظه پایدار خودکار ثبت نمی‌شود.

helper وب `sendChatMessage` انتخاب اختیاری Gateway را بدون حمل کلید Provider پشتیبانی می‌کند؛ طراحی Shell و مسیر فرمان‌ها عوض نشده‌اند. پنل مدیریت کلید یا فعال‌سازی مدل در UI اضافه نشده است.

## migration 011 و سازگاری

- فقط روی container، network، volume و credentials موقت با مالکیت آزمون اجرا می‌شود. هیچ dotenv یا DATABASE_URL اصلی در harness خوانده نمی‌شود؛ image موجود با `--pull=never` استفاده می‌شود.
- allowlist Provider گسترش یافته است؛ رضایت‌های جدید می‌توانند گیرندگان مشخص را ثبت کنند. OpenRouter به رضایت aggregator و upstreamهای دقیق نیاز دارد.
- قیمت صفر تنها با `costMode:zero_price`، تأیید سروری `zeroPriceVerified:true`، priceVersion معتبر، تاریخ اعتبار آینده و هر دو نرخ صفر پذیرفته می‌شود. در schema نیز صفر تنها در همین نوع رزرو با نرخ‌های صفر مجاز است. نرخ/قیمت/مجوز نامعلوم رد می‌شود.
- محدودیت دقیقه‌ای و هم‌زمانی مالک، و جدول سهمیه مشترک Provider اضافه شده‌اند؛ پیش‌فرض ردیف‌های جدید صفر است. NULL در دو ستون تازه فقط رفتار تاریخی ردیف‌های metered قبلی را حفظ می‌کند؛ به درخواست رایگان مجوز نمی‌دهد.
- قفل تراکنشی مشترک Provider و قفل موجود مالک، رزرو و بازبینی ارسال را بین پردازش‌ها اتمیک می‌کنند. سهمیه DB مرجع اجرایی است؛ metadata Registry به‌تنهایی سهمیه ایجاد نمی‌کند. این نسخه یک حساب credential برای هر Provider فرض می‌کند.
- درخواست‌های reserved/unknown ظرفیت را محافظه‌کارانه نگه می‌دارند؛ پس از restart یا تغییر دوره حذف نمی‌شوند. settled براساس زمان dispatch در دقیقه/روز/ماه تهران شمرده می‌شود. همه موارد `unknown` تا تسویه مستند می‌توانند ظرفیت را مسدود کنند.
- preflight بدون شبکه پس از reserve و پیش از dispatch انجام می‌شود؛ خطای قطعی آن رزرو را آزاد می‌کند. وضعیت `unknown` پیش از شبکه durable می‌شود. timeout/cancellation بعد از ارسال احتمالی آزادسازی یا retry خودکار نمی‌سازند.
- موفقیت رایگان با usage معتبر، هزینه محاسبه‌شده صفر و اثرانگشت مدرک به settled می‌رود؛ مبلغ صورتحساب جعل نمی‌شود. مسیر مالی قبلی و تسویه مستند unknown حفظ شده‌اند.
- permit نهایی به حداقل deadline، انقضای رضایت و اعتبار قیمت محدود است. تغییر policy مدل پیش از فراخوانی نیز رد می‌شود.

### شکست و بازیابی

migrator موجود هر فایل را همراه ثبت version در تراکنش اجرا می‌کند. شکست DDL باعث rollback کل migration می‌شود؛ harness rollback و بقای رکوردهای قبلی را بررسی می‌کند. اعمال روی اصلی در این مرحله **ممنوع** است؛ `npm run migrate` را برای این پذیرش اجرا نکنید.

پس از migration موفق نیز down migration مخرب پیشنهاد نمی‌شود: Providerها را غیرفعال نگه دارید و schema افزایشی و سوابق مالی/audit را حفظ کنید؛ در صورت نیاز forward fix بررسی شود. Restore فقط طبق طرح ایزوله و با تأیید جداگانه مالک است. Restore قدیمی می‌تواند داده حذف‌شده یا token/رضایت قدیمی را برگرداند؛ این مرحله سیاست عملیاتی جدیدی برای آن اعمال نمی‌کند.

## آزمون‌های قابل تکرار، بدون اتصال خارجی

در `C:\Users\DELL\NEXUS\apps\api`:

```powershell
node node_modules/jest/bin/jest.js --runInBand
node node_modules/jest/bin/jest.js --config test/jest-e2e.json --runInBand
node -r ts-node/register/transpile-only test/gateway-free-postgres.integration.ts
node -r ts-node/register/transpile-only test/remote-access-postgres.integration.ts
node node_modules/typescript/bin/tsc --noEmit
npm run build
```

دو integration بالا منابع مصنوعی خود را می‌سازند و فقط پس از بررسی label مالکیت پاک می‌کنند. Docker و image محلی `postgres:16-alpine` لازم‌اند؛ هیچ image دانلود نمی‌شود. تست‌های Jest و e2e از mock و هویت مصنوعی استفاده می‌کنند. در `apps/web`: `node --experimental-strip-types --test tests/*.test.mjs` و `npm run build`.

## دریافت کلید و فعال‌سازی اول — هنوز نیازمند تأیید مالک

1. مجوز رسمی استفاده مالک از ایران، شرایط account، privacy و سهمیه واقعی را برای سرویس/مدل مشخص تأیید کنید؛ هیچ مسیر دورزدن منطقه پیشنهاد نمی‌شود.
2. حساب رایگان بدون افزودن پرداخت/Upgrade بسازید و API Key اختصاصی آزمایش با حداقل دسترسی ایجاد کنید. کلید را در گفتگو، issue، screenshot، فایل Git یا frontend وارد نکنید.
3. پس از تأیید جداگانه، migration اصلی با backup و برنامه rollback بررسی شود. تا آن زمان فقط staging ایزوله مجاز است.
4. Registry سروری برای یک مدل بازبینی شود: Model ID دقیق، context واقعی، maxInput/Output، prompt allowance کافی، قیمت صفر تازه با evidence و زمان اعتبار کوتاه، recipientها، timeout و قابلیت آزموده‌شده. فقط همان مدل بعداً enabled شود؛ هیچ rate فرضی تعریف نشود.
5. سهمیه مالک و `remote_provider_limits` در محیط تأییدشده با سقف پایین و **سقف مالی صفر** تنظیم شوند. مقدار صفر همچنان deny است؛ صرف کلید یا enabled بودن مجوز نیست.
6. نام‌های server-only: `NEXUS_GROQ_API_KEY`، `NEXUS_OPENROUTER_API_KEY`، `NEXUS_BIGMODEL_API_KEY`. OpenRouter همچنین `NEXUS_OPENROUTER_UPSTREAMS` با فهرست دقیق upstreamهای مجاز می‌خواهد؛ این فهرست باید با recipients Registry و رضایت مالک منطبق باشد.
7. کلید را فقط در محیط پردازش API یا secret store سیستم با ACL مناسب نگه دارید؛ از نام `VITE_*`، URL، argument خط فرمان و ذخیره در مرورگر استفاده نکنید. نمونه ورود ماسک‌شده PowerShell برای **پس از تأیید فعال‌سازی**:

```powershell
$gatewaySecret = Read-Host 'Provider API Key' -AsSecureString
try {
  $env:NEXUS_GROQ_API_KEY = [System.Net.NetworkCredential]::new('', $gatewaySecret).Password
  node dist/main.js
} finally {
  Remove-Item Env:NEXUS_GROQ_API_KEY -ErrorAction SilentlyContinue
  Remove-Variable gatewaySecret -ErrorAction SilentlyContinue
}
```

این نمونه فقط کلید را به فرزند API می‌دهد؛ مدل، consent و quota را فعال نمی‌کند. وجود env نیز به معنی ارسال مجاز نیست. رضایت از `POST /api/ai/remote/consents` با احراز هویت مالک، scopes مستقل، policy version و `confirmed:true` ثبت می‌شود؛ برای OpenRouter، `recipients` شامل خود aggregator و upstream مشخص لازم است. لغو از DELETE موجود انجام می‌شود.

## benchmark واقعی، بعد از تأیید اتصال

- [۶۰ ورودی](benchmarks/intelligent-core-fa-v1.json) و [پروتکل انسانی](benchmarks/INTELLIGENT_CORE_FA_V1.md) مبنا هستند؛ کیفیت مدل آنلاین در این مرحله سنجیده نشده است.
- ابتدا smoke کوچک، concurrency=1، داده کاملاً مصنوعی و فقط یک مدل؛ هویت و consent مصنوعی staging. برای هر درخواست منطقی UUID مستقل؛ retry خودکار ممنوع. برای آزمون چندمرحله‌ای session ثابت و scope history صریح استفاده شود.
- `include_metrics:true` فقط modelId، latency سرویس، usage عددی معتبر و هزینه تخمینی/نامعلوم را برمی‌گرداند؛ زمان end-to-end و timeout را runner اندازه می‌گیرد. fallback موفقیت مدل نیست.
- در JSONL هر case یک رکورد با فیلدهای `modelId,caseId,status,latencyMs,inputTokens,outputTokens,estimatedMicroUsd,qualityScore,contextPreserved` بنویسید. caseId بین 1 و 60؛ کیفیت انسانی 0–4 یا null و حفظ زمینه true/false/null؛ هزینه نامعلوم null. هیچ owner، key، prompt، حافظه یا metadata آزاد در این فایل پذیرفته نمی‌شود. پاسخ‌های مصنوعی برای بازبینی انسانی جدا و تحت کنترل مالک نگهداری شوند.
- جمع‌بندی آفلاین: `node scripts/gateway-benchmark.cjs <synthetic-results.jsonl>`؛ این ابزار شبکه باز نمی‌کند و dotenv نمی‌خواند. تکرار case/model و فیلد اضافه رد می‌شود. تعداد تحویل، timeout، p50/p95، usage، هزینه معلوم/نامعلوم، کیفیت انسانی و حفظ context جدا گزارش می‌شوند.

## محدودیت‌های باقی‌مانده

این پذیرش فقط صحت نرم‌افزار با HTTP جعلی را ثابت می‌کند، نه کیفیت فارسی، دسترسی ایران، ظرفیت سرویس یا تطابق نهایی API زنده. برای Groq/BigModel کنترل سقف هزینه در خود درخواست استاندارد وجود ندارد؛ پیش از فعال‌سازی باید حساب بدون مسیر پرداخت و شرایط قیمت/سهمیه مجدداً تأیید شود. اعتبار قیمت محدود محلی تضمین ابدی سیاست فروشنده نیست. raw tool calling/structured-output فعال نشده‌اند؛ adapter فعلی متن نهایی را با قرارداد سخت اعتبارسنجی می‌کند. پنل انتخاب/رضایت Remote در UI و runner خودکار inference آنلاین این مرحله اضافه نشده‌اند. Context همچنان موقت و process-local است. هیچ مدل واقعی، کلید واقعی یا دیتابیس اصلی در آزمون استفاده نشده است.

## نتیجه بررسی نرم‌افزاری این مرحله

- Jest کامل API: **420/420**، در 37 suite؛ HTTP/e2e: **56/56**؛ frontend: **73/73**.
- integration PostgreSQL جدید: **27 گروه بررسی**؛ regression Guard قبلی: **35 گروه**، با fake adapter و داده مصنوعی.
- TypeScript API و Web و build تولید هر دو موفق شدند. هیچ dependency یا migration روی اصلی اعمال نشد. منابع موقت آزمون پس از بررسی مالکیت پاک شدند.
- بازبینی مستقل، پس از رفع race انقضای قیمت، تاریخ سهمیه و preflight، مورد باز P0/P1/P2 در محدوده بررسی‌شده گزارش نکرد؛ این جایگزین benchmark مدل واقعی نیست.
- تاریخچه شکست‌ها حفظ می‌شود: تست انتخاب adapter/قرارداد Chat، کنترل تغییر policy، preflight و محدودسازی context ابتدا شکست خوردند و سپس موفق شدند. در اجرای هم‌زمان با build، harness قدیمی یک بار پیش از سناریوها در readiness PostgreSQL شکست خورد؛ اجرای جداگانه با مهلت startup بیشتر موفق شد. مهلت happy-path تست قدیمی از timeout اختصاصی جدا شد؛ deadline تولید تغییر نکرد.
- آزمون مرورگر واقعی و کیفیت 60 سناریوی مدل خارجی در این مرحله اجرا نشده‌اند؛ تست frontend قرارداد و regression است، نه تأیید UI زنده یا کیفیت مدل.
