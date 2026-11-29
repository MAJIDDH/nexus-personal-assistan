# بررسی API مدل‌ها برای NEXUS Intelligent Core

تاریخ بررسی: ۲۰۲۶/۱۱/۲۴، Asia/Tehran. وضعیت: تحقیق؛ هیچ حساب، کلید، پرداخت یا inference خارجی ایجاد/فعال/اجرا نشده است. فقط صفحات رسمی و GET کاتالوگ عمومی بدون احراز هویت خوانده شدند.

## معنی وضعیت‌ها

«رایگان» فقط نرخ صفر یا سهمیه رسمی API است؛ چت رایگان وب، وزن باز، cache رایگان و تخفیف با API رایگان برابر نیستند. سهمیه رایگان حساب واقعی، توان پاسخ و مجازبودن استفاده از ایران در این تحقیق آزموده نشده‌اند. نبود نام ایران در صفحه‌ای که فهرست مناطق مجاز نیست، اثبات مجازبودن نیست. برای Providerهای نامشخص، قبل از ثبت‌نام/آزمایش باید پاسخ رسمی درباره اقامت مالک در ایران، محل درخواست و سرویس/مدل دقیق دریافت شود؛ حساب با اطلاعات نادرست یا دورزدن محدودیت پیشنهاد نمی‌شود.

## مقایسه هزینه، سهمیه و ورود

| سرویس | مدل/مسیر نمونه | نوع رایگان با مدرک | محدودیت درخواست/توکن | کارت/اعتبار | ایران و نتیجه |
|---|---|---|---|---|---|
| OpenRouter | `inclusionai/ling-3.2-flash:free`، `nvidia/nemotron-3.5-super-vl:free`؛ ذخیره: `baidu/ernie-5.5-flash-preview:free` | کاتالوگ عمومی نرخ input/output صفر دارد [R1–R4] | بدون خرید اعتبار: ۲۰ RPM و ۵۰ RPD مجموع حساب برای free؛ سقف token/context وابسته به endpoint. خرید حداقل ۱۰ credit، سقف روزانه را بیشتر می‌کند و در هدف هزینه صفر قرار ندارد [R5] | سهمیه پایه خرید اعتبار نمی‌خواهد؛ تحقق ثبت‌نام حساب مالک هنوز بررسی نشده | مجوز ایران از شرایط عمومی بررسی‌شده اثبات نشد؛ upstream هم باید مجاز باشد. نامزد مشروط benchmark |
| BigModel چین، جدا از Z.ai بین‌المللی | `GLM-4.7-Flash`؛ نسخه‌های قدیمی `GLM-4-Flash-250414` و `GLM-Z1-Flash` نیز رایگان فهرست شده‌اند | قیمت رسمی input/output مدل Flash صفر است [R6] | context مدل 4.7 برابر 200K؛ RPM/TPM و concurrency حساب رایگان تثبیت نشد | شرط کارت/شماره/احراز هویت برای مالک نامعلوم؛ قیمت صفر اثبات ورود بدون احراز هویت نیست | دسترسی مجاز ایران و کیفیت فارسی نامعلوم؛ نامزد مشروط با transport مستقل |
| Alibaba Model Studio | مدل‌های Qwen واجد quota در Singapore/International؛ مدل دقیق باید در console تأیید شود | اعتبار شروع، معمولاً ۱M token برای هر مدل و ۹۰ روز؛ دائمی نیست [R7] | سهمیه input+output مشترک برای همان مدل؛ RPM/TPM وابسته حساب/مدل | تکمیل مشخصات حساب لازم؛ الزام دقیق ابزار پرداخت برای این مالک تثبیت نشد. Free Quota Only پیش‌فرض خاموش است؛ بدون آن هزینه پس از انقضا/اتمام خودکار می‌شود | مجوز ایران برای Model Studio اثبات نشد؛ پشتیبانی ایران در محصولات دیگر Alibaba قابل تعمیم نیست. فقط نامزد trial محدود |
| Groq | `qwen/qwen3.8-27b` و `openai/gpt-oss-120b` | Free Plan رسمی [R8] | برای هر یک: ۳۰ RPM، ۱۰۰۰ RPD، ۸K TPM و ۲۰۰K TPD در جدول امروز؛ console مرجع سهمیه حساب است | billing FAQ روش پرداخت را برای ارتقا به Developer لازم می‌داند؛ ورود رایگان مالک هنوز تست نشده [R9] | مجوز ایران در شواهد این بررسی اثبات نشد؛ جایگزین مشروط با transport مستقل |
| SiliconFlow بین‌المللی | خانواده‌های Qwen/DeepSeek/GLM/Kimi و ... | صفحه قیمت فعلی مصرفی است؛ اعتبار شروع یا سهمیه رایگان جاری تأیید نشد؛ اشاره قدیمی نتیجه جستجو به اعتبار، سند شرایط فعلی نیست [R10] | عدد عمومی RPM/TPM به مدل/سطح حساب وابسته است؛ سهمیه رایگان از آن استنتاج نمی‌شود | شرایط اعتبار احتمالی/کارت/انقضا نامعلوم | مجوز ایران نامعلوم؛ برای هدف صفرهزینه فعلاً منتخب نیست |
| Cerebras | `qwen-3.8-27b` و `gpt-oss-120b` | trial پنج‌دلاری، ۳۰ روز؛ tier رایگان تجدیدشونده ندارد [R11] | GPT-OSS: ۵ RPM، ۳۰K uncached TPM و ۱M TPD؛ Qwen: ۳۰۰ RPM و ۱۵۰K uncached TPM طبق جدول امروز | روش پرداخت تأییدشده لازم؛ بدون آن API/Playground غیرفعال می‌ماند | مجوز ایران نامعلوم؛ به‌علت کارت و trial در اولویت صفرهزینه نیست |
| Hugging Face Inference Providers | Qwen/DeepSeek و سایر مدل‌های موجود نزد upstream | **برای Free Users اعتبار ماهانه None است**؛ خرید اعتبار یا PRO لازم است [R12] | سهمیه و token limit وابسته upstream؛ کاتالوگ Hub به معنی inference رایگان نیست | اعتبار خریدنی یا پلن پولی؛ عدد قدیمی ۰٫۱۰ دلار را مبنا قرار ندهید | مجوز HF و upstream باید جدا بررسی شود؛ برای هدف فعلی کنار گذاشته شد |
| Gemini API | مدل‌های دارای Free Tier مانند Flash-Lite در صفحه قیمت همان روز | tier محدود رایگان دارد، نه همه مدل‌ها [R13] | RPM/TPM/RPD پروژه و مدل در AI Studio؛ عدد عمومی ثابت ادعا نمی‌شود [R14] | آزمایش Free Tier از Paid Billing جداست؛ سهمیه حساب باید بررسی شود | ایران در فهرست مناطق پشتیبانی‌شده نیست [R15]؛ برای اقامت/دسترسی فعلی پیشنهاد فعال‌سازی ندارد |
| DeepSeek مستقیم | `deepseek-flash` / `deepseek-v4-pro` طبق صفحه امروز | نرخ مصرفی پولی؛ سهمیه رایگان پایدار در مدرک بررسی‌شده تأیید نشد [R16] | context اعلام‌شده 1M؛ این ظرفیت سهمیه رایگان نیست؛ rate/account limits جداست | موجودی/صورتحساب API جدا از اپ رایگان؛ شرط کارت مالک نامعلوم | مجوز ایران نیازمند بررسی رسمی؛ فعلاً صفرهزینه محسوب نمی‌شود |
| Z.ai بین‌المللی | GLM-5.3 / GLM-5.3-Flash | نرخ input/output پولی است؛ عبارت Limited-time Free در ستون cache storage است [R17] | model/account specific؛ هیچ RPM رایگان عمومی اثبات نشد | شرط پرداخت/حساب باید در portal روشن شود | مجوز ایران نامعلوم؛ ادعای سایت‌های ثالث درباره Flash قدیمی مبنای اتصال نیست |
| Kimi مستقیم | K3/K3.1 Pro | pricing و recharge رسمی؛ رایگان پایدار API اثبات نشد [R18] | context K3=1M؛ tier بر اساس حساب؛ سهمیه رایگان معلوم نیست | روش recharge و اعتبار اولیه مالک بررسی نشده | مجوز ایران نامعلوم؛ K2 برای کاربران جدید دیگر در دسترس نیست و نباید مدل شروع فرض شود |
| MiniMax مستقیم | M3.1-Flash / M3 | صفحه رسمی نرخ توکن پولی دارد؛ سهمیه دائمی رایگان اثبات نشد [R19] | وابسته مدل/حساب؛ سقف عمومی رایگان نامعلوم | بدون ادعای اعتبار اولیه یا کارت؛ console لازم است | مجوز ایران نامعلوم؛ نامزد آینده در registry، نه سرویس رایگان تأییدشده |

GPT، Claude و Grok در مسیر آینده باقی می‌مانند. در این تحقیق سهمیه رایگان مستمر API برای آن‌ها تأیید نشده و عضویت رایگان ChatGPT/Claude/Grok چنین سهمیه‌ای ایجاد نمی‌کند. مستند رسمی API و قیمت باید قبل از انتخاب دوباره بررسی شود؛ هیچ transport جدیدی نصب نشده است.

## قابلیت، حریم خصوصی و پایداری

کیفیت فارسی **هیچ مدل آنلاین در این بررسی اندازه‌گیری نشده**؛ ادعای multilingual یا رتبه عمومی، امتیاز benchmark فارسی NEXUS نیست. همه گزینه‌های آنلاین باید با fixture یکسان آزموده شوند. مدل‌های بزرگ‌تر فقط نامزد بهبود نسبت به baseline محلی‌اند، نه بهبود اثبات‌شده.

| مسیر | Tool Calling / Structured Output | حریم خصوصی | پایداری و ابهام |
|---|---|---|---|
| OpenRouter: Ling | endpoint Ant Digital، metadata شامل `tools`, `tool_choice`, `response_format`, `structured_outputs` [R1,R3]؛ تضمین عملی strict باید probe شود | policy OpenRouter و Ant Digital هر دو مطرح‌اند؛ ZDR/عدم آموزش پیش‌فرض فرض نشود [R20] | یک upstream مشاهده شد؛ نرخ صفر و ظرفیت می‌توانند تغییر کنند؛ SLA رایگان ادعا نمی‌شود |
| OpenRouter: Nemotron | endpoint Nvidia و همان قابلیت‌های metadata [R2,R3] | کارت مدل صریحاً ارسال داده محرمانه/شخصی را منع و logging برای امنیت/بهبود محصول را اعلام می‌کند؛ **فقط synthetic** | خانواده مستقل از Ling، ولی aggregator مشترک؛ SLA/دسترسی همیشگی تضمین نشده |
| OpenRouter: ERNIE preview | endpoint Baidu، همان قابلیت‌های metadata [R4] | policy Baidu و OpenRouter نیازمند پذیرش؛ فعلاً فقط synthetic | preview و تعویض endpoint ریسک بالاتر دارد؛ ذخیره نامزد، نه مدل قطعی |
| Groq Qwen/GPT-OSS | Tool Use و strict Structured Outputs مستندند؛ استفاده هم‌زمان tools/streaming با Structured Outputs طبق صفحه فعلی پشتیبانی نمی‌شود [R21] | عدم retention پیش‌فرض inference؛ استثنای عیب‌یابی/abuse تا ۳۰ روز؛ ZDR قابل فعال‌سازی؛ storage آمریکا [R22] | Free Plan priority/SLA پولی نیست؛ باید 429 و ظرفیت واقعی سنجیده شود |
| BigModel GLM-4.7-Flash | tools و JSON مستندند [R23]؛ انطباق strict schema باید آزمایش شود؛ قیمت صفر مستقل در R6 تأیید شد | سیاست دقیق retention/training برای حساب/سرویس منتخب تثبیت نشد؛ داده خصوصی ممنوع | نیاز به احراز هویت و ظرفیت حساب می‌تواند مانع باشد |
| Alibaba Qwen | capability باید برای model ID انتخابی تأیید و probe شود؛ JSON mode با strict schema برابر فرض نشود | منطقه Singapore از شرط retention/آموزش مستقل است؛ شرایط مدل/حساب باید خوانده شود | trial منقضی می‌شود؛ Free Quota Only و توقف محلی اجباریِ طرح پیشنهادی |
| HF | ابزار و structured output از مدل/upstream؛ transport مشترک تضمین همه قابلیت‌ها نیست | HF می‌گوید body/response را ذخیره نمی‌کند؛ سیاست upstream جداست [R24] | tier رایگان فعلی اعتبار ندارد؛ مناسب این آزمایش صفرهزینه نیست |
| DeepSeek | JSON Output و Tool Calls رسمی مستندند [R16]؛ تضمین schema باید جدا بررسی شود | retention/training/منطقه حساب باید قبل از افشای داده تعیین شود؛ فعلاً synthetic | نرخ پولی، نه سرویس رایگان تأییدشده |
| Gemini | قابلیت tools/JSON نیازمند model-specific probe | Free Tier محتوا را برای بهبود محصولات استفاده می‌کند [R13] | سهمیه/دسترسی منطقه‌ای؛ برای ایران blocker روشن دارد |
| SiliconFlow / Cerebras / Z.ai / Kimi / MiniMax | قابلیت‌ها به مدل/endpoint وابسته‌اند؛ برای انتخاب‌نشده‌ها universal yes ثبت نمی‌شود | privacy/SLA سرویس منتخب هنوز کامل بررسی نشده؛ private data ممنوع | trial/پرداخت یا شرایط حساب مانع انتخاب اولیه است |

## نامزدهای شروع و محدودیت تصمیم

۱. Ling 3.2 Flash + Nemotron 3.5 Super VL از OpenRouter: دو خانواده/آزمایشگاه مستقل، نرخ صفرِ مشاهده‌شده و قابلیت‌های موردنیاز در metadata؛ **مشروط به مجوز ایران و upstream**. استقلال مدل با استقلال زیرساخت برابر نیست. Nemotron فقط برای داده مصنوعی است.

۲. BigModel با GLM-4.7-Flash: گزینه سوم و چینی با transport مستقل و نرخ رسمی صفر؛ مشروط به دسترسی مجاز، امکان ثبت‌نام واقعی مالک و روشن‌شدن privacy و quota. رایگان‌بودن API به معنی کیفیت فارسی یا دسترسی مالک نیست.

۳. Groq با Qwen 3.8 27B جایگزین مشروط transport مستقل است. اگر سرویس‌ها شرایط مالک را نپذیرند، هیچ paid fallback یا حساب با هویت نادرست ایجاد نمی‌شود.

نتیجه فعلی: **نرخ صفر دو مدل اثبات شده؛ دسترسی مجاز دو مدل برای مالک از ایران هنوز اثبات نشده است. هدف اتصال دو مدل در این مرحله محقق نشده و هیچ فراخوانی inference آنلاین انجام نشده است.**

## منابع رسمی، خوانده‌شده در تاریخ بالا

- R1: [Ling free](https://openrouter.ai/inclusionai/ling-3.2-flash:free)
- R2: [Nemotron free و هشدار داده](https://openrouter.ai/nvidia/nemotron-3.5-super-vl:free)
- R3: [کاتالوگ عمومی](https://openrouter.ai/api/v1/models)، [Ling endpoints](https://openrouter.ai/api/v1/models/inclusionai/ling-3.2-flash:free/endpoints)، [Nemotron endpoints](https://openrouter.ai/api/v1/models/nvidia/nemotron-3.5-super-vl:free/endpoints)
- R4: [ERNIE endpoints](https://openrouter.ai/api/v1/models/baidu/ernie-5.5-flash-preview:free/endpoints)
- R5: [Limits با جدول کامل Markdown](https://openrouter.ai/docs/api_reference/limits.md)، [FAQ](https://openrouter.ai/docs/faq)، [Terms](https://openrouter.ai/terms)
- R6: [BigModel pricing](https://docs.bigmodel.cn/cn/guide/start/pricing)
- R7: [Alibaba free quota و Free Quota Only](https://www.alibabacloud.com/help/en/model-studio/new-free-quota)
- R8: [Groq rate limits](https://console.groq.com/docs/rate-limits)
- R9: [Groq billing](https://console.groq.com/docs/billing-faqs)
- R10: [SiliconFlow pricing](https://www.siliconflow.com/pricing)، [محدودیت‌ها](https://docs.siliconflow.com/en/userguide/rate-limits/rate-limit-and-upgradation)
- R11: [Cerebras limits و شرایط trial](https://inference-docs.cerebras.ai/support/rate-limits)
- R12: [HF pricing](https://huggingface.co/docs/inference-providers/en/pricing)
- R13: [Gemini pricing](https://aistudio.google.com/docs/pricing)
- R14: [Gemini limits](https://aistudio.google.com/docs/rate-limits)
- R15: [Gemini regions](https://aistudio.google.com/docs/available-regions)
- R16: [DeepSeek pricing/capabilities](https://api-docs.deepseek.com/quick_start/pricing/)
- R17: [Z.ai pricing](https://docs.z.ai/guides/overview/pricing)
- R18: [Kimi pricing](https://platform.kimi.ai/docs/pricing/chat)، [recharge/limits](https://platform.kimi.ai/docs/pricing/limits)
- R19: [MiniMax pricing](https://platform.minimax.io/docs/pricing/overview)
- R20: [OpenRouter data collection](https://openrouter.ai/docs/guides/privacy/data-collection)
- R21: [Groq structured outputs](https://console.groq.com/docs/structured-outputs)، [tools](https://console.groq.com/docs/tool-use/overview)
- R22: [Groq data controls](https://console.groq.com/docs/your-data)
- R23: [BigModel GLM-4.7-Flash capabilities](https://docs.bigmodel.cn/cn/guide/models/free/glm-4.7-flash)
- R24: [HF security](https://huggingface.co/docs/inference-providers/en/security)

صفحات privacy/rate-limit که fetch نشدند و شروطی که در منابع بالا مشخص نبودند، نامعلوم گزارش شده‌اند. این سند تأیید حقوقی دسترسی یا SLA نیست.
