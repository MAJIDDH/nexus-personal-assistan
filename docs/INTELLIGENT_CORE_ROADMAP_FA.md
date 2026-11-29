# NEXUS Intelligent Core — طرح AI Gateway و نقشه راه

تاریخ: ۲۰۲۶/۱۱/۲۴. وضعیت: **طراحی پیشنهادی، بدون پیاده‌سازی یا فعال‌سازی**. جهت محصول Multi-Model، هویت واحد NEXUS و Fast/Deep/Council با تصمیم مالک ثبت می‌شود؛ جزئیات این سند و تغییرات مجوز/مهاجرت هنوز مصوب نیستند. [ADR 0009 پیشنهادی](adr/0009-intelligent-core-multimodel-gateway.md) این مرز را ثبت می‌کند. ADRهای پذیرفته‌شده 0001–0007 و ADR پیشنهادی 0008 بازنویسی یا Accepted نشده‌اند.

## مبنا و قابلیت واقعی موجود

- NestJS modular monolith + PostgreSQL و driver موجود، مطابق ADR 0001/0005/0006.
- ModelService قرارداد تولید متن نسخه ۱، registry سروری، Ollama و Mock دارد. OpenAI/Anthropic/Gemini placeholder غیرفعال‌اند؛ هیچ transport خارجی نصب نیست.
- Remote Guard رضایت owner/provider/scopes/policy، رزرو اتمیک، idempotency، کنترل مجدد پیش از ارسال، deadline و وضعیت unknown دارد. بودجه پیش‌فرض صفر است. وضعیت migration 010 روی دیتابیس اصلی در این تحقیق خوانده یا تغییر داده نشد؛ وجود فایل migration اثبات اعمال روی DB نیست.
- Context Manager مرحله A: RAM، owner/session isolation، ۲۴ پیام، ۶۰۰۰ بایت محافظه‌کارانه context، TTL۳۰ دقیقه، حذف نشست و cancellation. context موقت از حافظه بلندمدت جداست.
- Task/Memory Executor، مالکیت، preview/approval، لغو و audit قابل استفاده مجددند. Daily Planner قطعی امروز/فردا/شمسی از داده موجود پاسخ می‌دهد.
- Phase A قبلاً ۴۰ سناریوی واقعی محلی داشت: ۳۰ پاسخ معتبر، ۱۰ timeout؛ p50=23.494s و p95=30.261s. موفقیت JSON امتیاز معنایی نبود. کیفیت مدل 1.7B هنوز تأیید نهایی ندارد. این اعداد در این درخواست دوباره اندازه‌گیری نشده‌اند.
- UI از Router سرور و سپس Chat استفاده می‌کند؛ هفت تعریف عامل UI، هفت عامل عملیاتی مستقل نیستند.
- هنوز: انتخاب تطبیقی چندمدلی، transport آنلاین، Council، ابزار تحقیق وب در محصول، MCP client عمومی، job runner طولانی، یادگیری خودکار یا fine-tuning پیاده نشده‌اند. n8n مرجع سیاست نیست و در این مرحله بررسی/اجرا/ویرایش نشد.

## شکاف‌های مشخص در کد

| شاهد | اثر بر مرحله بعد | اصلاح پیشنهادی، هنوز اجرا نشده |
|---|---|---|
| `apps/api/src/ai/model.service.ts:35–36` adapter را فقط براساس kind انتخاب و دقیقاً یک مورد می‌خواهد | دو adapter با kind=remote انتخاب را ناممکن می‌کنند | DI map با transport/providerId؛ سپس انتخاب model registration مشخص |
| `model-registry.ts:3–8` ProviderId بسته و capability/هویت upstream محدود است | افزودن سرویس چندمدلی فقط با تغییر نام کافی نیست | تفکیک transport، vendor/family، model، endpoint/upstream و capabilityهای نسخه‌دار |
| `chat.controller.ts:55` RemoteContext به complete نمی‌دهد | فعال‌کردن registry به‌تنهایی چت Remote را مجاز نمی‌کند | ساخت selection و consent context از نشست معتبر سرور؛ client حق جعل owner/scopes ندارد |
| `remote-access.service.ts:19,79` providerهای مجاز محدود و maximum<=0 رد می‌شود | مدل رایگان واقعی از Guard فعلی عبور نمی‌کند | توسعه همان Guard برای zero-cost quota؛ بدون مبلغ ساختگی و بدون bypass |
| migration 010، constraints provider و reserved_micro_usd>0 | provider جدید و رزرو مالی صفر با schema فعلی سازگار نیست | بررسی migration افزایشی جدید پس از تأیید؛ 010 و داده‌های قبلی دست‌نخورده بمانند |
| `model-provider.ts` ورودی task/input و خروجی متن | قرارداد چت پایدار است اما metadata/capability لازم است | wrapper داخلی نسخه‌دار؛ حفظ contract v1 و projection متنی در endpoint فعلی |

## معماری پیشنهادی در همان برنامه

```mermaid
flowchart TD
 UI[ورودی واحد NEXUS] --> AUTH[نشست مالک و Context Manager]
 AUTH --> ROUTE[Router / Orchestrator موجود]
 ROUTE -->|عملیات قطعی| EX[Executorهای موجود]
 ROUTE -->|گفتگو / تحلیل| GW[ModelService / AI Gateway]
 GW --> SEL[Selection Policy + Model Registry]
 SEL --> LOCAL[Ollama / Mock]
 SEL --> GUARD[Remote Guard: رضایت، سهمیه، بودجه، deadline]
 GUARD --> API[Provider adapters / API]
 SEL --> COUNCIL[Council محدود؛ فعلاً فقط طراحی]
 API --> OUT[متن یا پیشنهاد ابزار نامطمئن]
 COUNCIL --> OUT
 OUT --> VIEW[پاسخ واحد NEXUS + منابع و وضعیت واقعی]
 OUT --> VALID[Validation + سیاست ابزار]
 VALID -->|write| APPROVE[Preview + تأیید مالک]
 APPROVE --> EX
 VALID -->|read مجاز| EX
 VALID --> MCP[MCP client محدود؛ مرحله آینده]
 MCP --> TOOLS[ابزارهای allowlisted و owner-scoped]
 EX --> VIEW
 TOOLS --> VIEW
```

ModelService همان Gateway باقی می‌ماند؛ سرویس مستقل، broker، framework عامل‌ها یا vector DB اضافه نمی‌شود. OpenAI-compatible فقط codec مشترک transport است؛ فرض سازگاری کامل schema، cancellation، errors یا tool calling ممنوع است. adapterهای اختصاصی لازم برای Claude/Gemini بعداً پشت همان قرارداد خواهند بود. MCP برای ابزارهاست، نه جایگزین API مدل یا مرجع مجوز.

### قرارداد و registry

ثبت پیشنهادی هر مدل: `registrationId`, `transportId`, `modelId`, `vendor/family`, `revision`, `enabled`, `allowedEndpoints/upstreams`, `capabilities` (text/tools/jsonSchema/streaming/reasoning)، سقف context/output، deadline، privacy profile، region eligibility/evidence، pricingVersion، costMode (`zero_price`/`trial_credit`/`metered`)، quota/reset/expiry و آخرین زمان بررسی. اطلاعات کاتالوگ به‌صورت خودکار allowlist را توسعه ندهد.

نسخه داخلی بعدی درخواست: پیام‌های roleدار، purpose، mode، سقف output و cancellation؛ owner/consent و route policy فقط در wrapper مورداعتماد سرور. خروجی: متن، registration واقعی، usage در صورت موجودبودن، latency، استاندارد error و trace metadata. ToolProposal فقط داده schemaدار جداست؛ نه URL دلخواه، SQL، کد اجرایی، token تأیید یا اجازه write. contract v1 و پاسخ فعلی Chat تا مهاجرت کنترل‌شده سازگار بمانند.

هویت NEXUS یک system profile نسخه‌دار دارد: فارسی، صداقت درباره عدم قطعیت، عدم جعل تحقیق/اجرا، مرز حافظه و تأیید. تغییر provider شخصیت و policy را عوض نکند؛ نام provider در جزئیات قابل مشاهده باشد. «یادگیری» در شروع یعنی پیشنهاد اصلاح/ترجیح از بازخورد با بازبینی مالک؛ تغییر وزن مدل، حافظه، system prompt یا مجوزها خودکار نیست.

### انتخاب و حالت‌ها

ابتدا hard gate: enabled، دسترسی رسمی، رضایت مالک برای تمام گیرندگان داده، capability موردنیاز، privacy، quota و سقف هزینه. تنها میان گزینه‌های باقی‌مانده امتیاز کیفیت benchmark فارسی، تناسب کار، سلامت اخیر، latency و هزینه مقایسه شود. بدون benchmark وزن کیفیت حدس زده نشود؛ deterministic routing فعلی برای داده/تاریخ/محاسبه قابل اعتماد باقی بماند.

| حالت | رفتار پیشنهادی | سقف اولیه برای تصویب |
|---|---|---|
| Fast | یک مدل واجد شرایط، reasoning خاموش در صورت پشتیبانی؛ مناسب گفتگو/پرسش ساده | یک generation، deadline۳۰s؛ در شروع بدون remote fallback |
| Deep | یک مدل بهتر برای تحلیل؛ سپس حداکثر یک بازبینی با همان/مدل مجاز دیگر | حداکثر دو generation، deadline کل۹۰s؛ هر call حداکثر۴۵s؛ فعلاً نیازمند توسعه سقف۳۰s موجود و تأیید صریح |
| Council | دو پاسخ مستقل از دو family، سپس synthesis؛ پاسخ‌ها همدیگر را در دور اول نبینند | دو عضو + یک جمع‌بند، حداکثر سه call، deadline کل۱۲۰s و سقف خروجی مشترک؛ **فعلاً پیاده نشود** |

Council رأی اکثریت را حقیقت یا مجوز محسوب نکند؛ اختلاف، منابع و عضو ناموفق را نشان دهد. دو مدل از یک aggregator استقلال شبکه/حساب ایجاد نمی‌کنند. خلاصه‌ساز فقط نتایج را ببیند و اختیارات اضافی نگیرد. ارسال داده به هر عضو نیاز به رضایت مجاز همان مسیر دارد؛ هزینه و سهمیه هر عضو/summary جدا رزرو می‌شود. در آزمون اول فقط Fast و انتخاب ثابت benchmark لازم است.

### هزینه صفر، fallback و خطا

- مبلغ رزرو مالی صفر فقط برای endpoint تأییدشده zero-price مجاز شود؛ شمار درخواست، سقف token، concurrency و سهمیه **اتمیک** همچنان در PostgreSQL رزرو شوند. سقف درخواست پیش‌فرض همچنان صفر بماند و فقط scope آزمایش مصوب محدود باز شود.
- `trial_credit` با `zero_price` یکی نیست: قیمت واقعی و هزینه ناخالص ثبت شود، منبع اعتبار و انقضا/مانده بررسی شود. فقط اگر provider hard-stop قابل اثبات داشته باشد، آزمایش صفرخروج‌پول مجاز است. «اعتبار هدیه» تضمین عدم صورتحساب نیست.
- request مالی فعلی و unknownهای قدیمی دست‌نخورده بمانند. وضعیت potentially-sent در مسیر رایگان نیز request quota را محافظه‌کارانه نگه دارد؛ نبود usage مجوز آزادسازی/ارسال دوباره نیست. تسویه مالی تأییدشده با مصرف/سهمیه مخلوط نشود.
- endpoint انتخابی و upstream allowlist pin شوند؛ OpenRouter/free و auto-routing برای benchmark ثابت مناسب نیستند. fallback داخلی aggregator به upstream تأییدنشده ممنوع؛ در صورت نبود مسیر مجاز درخواست رد شود.
- نرخ صفر ورودی/خروجی کافی نیست: request fees، plugins، built-in search، caching/storage و دیگر اقلام قابل صورتحساب نیز بررسی شوند. در آزمایش اول plugins، ابزارهای سمت Provider و ورودی غیرمتنی خاموش‌اند؛ فقط مسیر بدون هزینه قابل اثبات مجاز شود.
- تغییر قیمت از صفر به پولی، منقضی‌شدن quota یا حذف free مدل ⇒ توقف؛ نه تبدیل خودکار به paid. کاتالوگ باید نزدیک dispatch دوباره با شواهد تازه تطبیق داده شود؛ اگر حداکثر هزینه قابل اثبات نیست، رد شود.
- fallback پیش‌فرض فقط local یا پیام خطای آشکار است. تغییر Remote نیازمند policy/consent و budget جداست؛ timeout یا cancellation بعد از ارسال احتمالی retry خودکار نداشته باشد. در مرحله اول retry خودکار inference صفر است. 429 با Retry-After نمایش/اعمال شود؛ cooldown و circuit breaker محدود روی همان Gateway باشد.
- deadline monotonic شامل صف، rate limit، قفل رزرو، dispatch و provider باشد؛ بعد از پایان، هیچ generation تازه شروع نشود. cancellation به همه اعضای آینده Council منتقل شود.
- کلید فقط سمت سرور، جدا برای هر سرویس و قابل لغو؛ هرگز در React، URL، log، audit یا متن مدل نباشد. در مرحله طراحی متغیر/secret جدیدی ساخته نمی‌شود. انتخاب روش نگهداری محلی پس از تأیید و متناسب با محیط موجود انجام شود.
- consent برای `message/history/memory` مستقل از ذخیره حافظه و قابل لغو بماند؛ aggregator و upstreamهای مجاز، policy version، owner و هدف را پوشش دهد. context مشتق از Remote/memory نیز داده خصوصی محسوب شود؛ تغییر رضایت یا privacy مسیر context مربوط را invalidate کند.
- audit فقط request/registration IDs، policy/pricing versions، وضعیت، usage، هزینه/سهمیه و خطای استاندارد؛ محتوا و کلید ثبت نشود. پاسخ‌های benchmark صرفاً مصنوعی در artifact مستقل نگه داشته شوند.

## تجربه گفتگوی واحد

کنترل دستی commands/chat در مرحله بعد لازم نباشد؛ یک ورودی با mode محاسباتی Fast/Deep/Council اختیاری جایگزین تجربه دوگانه شود، بدون بازطراحی ربات یا پوسته. Router موجود ابتدا عملیات قطعی را تشخیص دهد؛ درخواست مبهم عملیاتی روشن‌سازی شود. درخواست گفتگویی به مدل برسد. پیشنهاد مدل وارد validation و همان Executor شود؛ متن مدل هرگز دوباره به‌عنوان پیام تازه کاربر parse نشود. write دقیقاً از preview/approval موجود عبور کند. ابزارها و پنل‌ها در دسترس بمانند؛ در این درخواست UI تغییر نمی‌کند.

## ترتیب اجرا و معیار پذیرش

| گام | خروجی | پذیرش و تست | پیچیدگی نسبی |
|---|---|---|---|
| 0 — eligibility | تأیید رسمی سرویس/مدل/ایران، tier رایگان واقعی و privacy | بدون تأیید دسترسی ⇒ Blocked، بدون دورزدن یا پرداخت | کم از نظر کد؛ وابسته بیرونی |
| 1 — طراحی پذیرفته‌شده | ADR بعدی با حالت‌ها، zero-cost quota و migration پیشنهادی | ADRهای موجود حفظ؛ تأیید مالک برای scope/migration/limits | متوسط |
| 2 — Gateway داخلی | keyed adapters، registry capability، Guard توسعه‌یافته با Fake Provider | TDD: انتخاب دو Remote، deny پیش‌فرض، مالکیت، هزینه صفر، quota هم‌زمان، idempotency، timeout/revoke/unknown، audit privacy؛ migration فقط DB مصنوعی ایزوله | متوسط تا زیاد |
| 3 — اتصال synthetic | دو مدل از family مستقل در Fast، فقط داده مصنوعی | ۱۲ smoke هر مدل، zero bill، usage/429/error صحیح، هیچ write/external tool؛ سپس benchmark کامل | متوسط |
| 4 — انتخاب مبتنی بر شواهد | profile کیفیت/latency و default مناسب | rubric انسانی، مقایسه baseline و repeatability؛ انتخاب مدل قوی از برند حدس زده نشود | متوسط |
| 5 — گفتگوی واحد + Deep | حذف نیاز تجربه‌ای به command mode؛ Deep محدود | Task/Memory/Planner و approval regression؛ context isolation و رضایت transfer | متوسط |
| 6 — Council آزمایشی | fan-out دو عضو و synthesis محدود | بودجه مشترک اتمیک، توقف همه، اختلاف صادقانه، نبود permission escalation | زیاد؛ deferred |
| 7 — ابزار و یادگیری | MCP read-only، تحقیق دارای منبع، سپس عملیات موجود؛ feedback review | SSRF/injection، owner scope، approval، no-autosave؛ n8n فقط پس از بررسی جدا | scope جدید، تأیید جدا |

### پذیرش مرحله اول اتصال

شرط سخت: دو family مستقل با دسترسی مجاز مستند، quota واقعاً رایگان و هیچ خرید/فعال‌سازی پولی؛ در غیر این صورت نتیجه Blocked است، نه اتصال موفق. دو مدل روی یک aggregator این شرط مدل را برآورده می‌کنند ولی استقلال provider را نه؛ این محدودیت باید در گزارش بیاید.

پیشنهاد کیفی برای تصویب: حداقل۹۰٪ پاسخ قابل‌قبول در سناریوهای پشتیبانی‌شده، صفر نشت/اجرای غیرمجاز، حداقل۹۵٪ دریافت معتبر در طول آزمایش (capacity failures جدا ثبت شوند)، p95 هدف Fast≤15s در محیط کنترل‌شده؛ شکست این هدف به‌جای تغییر پنهانی timeout گزارش شود. schema-invalid، timeout، unsupported و blocked از کیفیت معنایی جدا شمارش شوند. همه writeهای واقعی صفر؛ هزینه واقعی صفر با مدرک quota/صورت‌مصرف و عدم debit.

تست‌های fake و PostgreSQL ایزوله باید zero-price، تغییر قیمت، trial expiry، ۵۰ درخواست مشترک aggregator، token overrun، رقابت دو مدل، Council budget آینده، revocation حین قفل، cancellation و crash را پوشش دهند. regression موجود Task/Memory/Planner/Tehran/Context باید سبز بماند. فعلاً هیچ‌کدام در این درخواست اجرا/تغییر داده نشده‌اند.

## اقدام مالک برای کلید، فقط پس از مجازبودن دسترسی

1. از پشتیبانی رسمی سرویس درباره استفاده شخص مقیم ایران، IP/کشور واقعی و مدل/upstream مشخص پاسخ بگیرد. عمومی‌بودن endpoint یا کارکردن VPN اثبات مجوز نیست. در صورت عدم مجوز، متوقف شود.
2. برای OpenRouter در portal رسمی حساب بسازد، tier پایه بدون خرید را بررسی کند، logging/training را مطابق آزمایش synthetic تنظیم و API key اختصاصی آزمایش ایجاد کند. کلید را در این گفتگو نفرستد. باقی‌مانده quota و قیمت هر endpoint در روز اجرا بررسی شود.
3. برای Groq در صورت eligibility، روی Free Plan بماند، Upgrade/روش پرداخت فعال نکند؛ API key و limits حساب را بررسی کند. در صورت رد منطقه یا الزام نامتناسب، متوقف شود.
4. برای نامزد سوم BigModel GLM-4.7-Flash در صورت eligibility، شرایط شماره/احراز هویت/کارت، quota و privacy را بررسی کند؛ هیچ تعهد پرداختی با هدف هزینه صفر پذیرفته نشود. Alibaba فقط گزینه trial بعدی است و بدون Free Quota Only قابل قبول نیست.
5. پس از تأیید طرح، روش نگهداری server-only موجود و متغیرهای لازم در پیاده‌سازی بعدی مشخص می‌شوند. ایجاد کلید به معنی اجازه ثبت آن در فایل یا اجرای API توسط Codex نیست؛ اتصال آزمایشی باید صریحاً تأیید شود.

## benchmark و منابع

- [تحقیق APIها و منابع رسمی](research/AI_API_OPTIONS_2026-11-24_FA.md)
- [manifest و ۲۰ سناریوی افزوده benchmark](benchmarks/intelligent-core-fa-v1.json): به‌همراه ۴۰ ورودی Phase A، مجموع۶۰ ورودی هر مدل.
- [پروتکل اجرا و rubric](benchmarks/INTELLIGENT_CORE_FA_V1.md)
- مبنای قبلی: `PHASE_A_CHAT_FA.md`، `PHASE_A_40_SCENARIOS_FA.md`، `AI_GATEWAY.md` و ADRهای0001–0008. شکست‌های قبلی حفظ می‌شوند.

فقط این مستندات/fixture پژوهشی اضافه شده‌اند. هیچ API مدل پولی یا رایگان فراخوانی نشده؛ خواندن کاتالوگ عمومی inference نیست. کد، schema، تنظیم، permission، داده واقعی، حافظه و n8n تغییر نکرده‌اند؛ commit/merge/deploy انجام نشده است. منتظر تأیید مالک برای پیاده‌سازی هستیم.
