# نتایج P0 و Desktop Foundation — 2026-11-29

## حفاظت از وضعیت قبلی

کار در worktreeهای مستقل انجام شد. شاخه اصلی محلی `feat/n8n-task-report-workflow` و head `0804f31` حفظ شدند. بررسی مجدد SHA-256 همه ۵۵۸ فایل ثبت‌شده در پشتیبان، تغییر صفر نشان داد. فایل‌های محیطی، خروجی‌های اجرایی و کلیدها منتشر نشدند. هیچ migration روی دیتابیس اصلی اجرا نشد؛ PostgreSQL و n8n اصلی دست‌نخورده ماندند.

## P0

- شش سند Desktop در commit `e60b44e` و Draft PR #32 منتشر شدند.
- کنترل مالکیت Content Ideas در سرور و درخواست‌های احرازشده UI، migration افزایشی nullable برای حفظ رکوردهای قبلی، اصلاح manifest مهاجرت‌های CI و dependencyهای آسیب‌پذیر API انجام شدند.
- API: ۴۵۷ تست در ۳۹ suite؛ HTTP/e2e: ۶۱ تست؛ Web: ۸۲ تست؛ TypeScript و build هر دو بخش موفق.
- npm audit کامل و production API: صفر آسیب‌پذیری گزارش‌شده؛ این نتیجه ادعای نبود همه ضعف‌های امنیتی نیست.
- PostgreSQL ایزوله: ۶ گروه P0، ۲۷ گروه Gateway و ۱۹ گروه autonomy موفق؛ داده اصلی استفاده نشد.
- سه CI روی head `d490f3ef46479e7e915eac80da012796c98d332c` موفق: [API](https://github.com/MAJIDDH/nexus-personal-assistan/actions/runs/46239991580)، [Web](https://github.com/MAJIDDH/nexus-personal-assistan/actions/runs/46239991571)، [PostgreSQL](https://github.com/MAJIDDH/nexus-personal-assistan/actions/runs/46239991607).
- [Draft PR #33](https://github.com/MAJIDDH/nexus-personal-assistan/pull/33) به شاخه پژوهشی وابسته است؛ merge نشده است. بازبینی مستقل P0 مورد P0–P2 در دامنه بررسی پیدا نکرد.

## Desktop واقعی

Windows 10 Pro 19045، i5-8365U، هشت پردازنده منطقی، حدود ۸ گیگابایت RAM، Intel UHD 620؛ MSVC/SDK و WebView2 از قبل موجود بودند. Rust 1.100.1 و rustfmt فقط در حساب کاربر نصب شدند؛ PATH دائمی و تنظیمات Administrator تغییر نکردند.

Tauri 2 با WebView2 و Adapter فقط‌خواندنی مستقل از renderer ساخته شد. هیچ کد/Asset متعلق به JARVIS کپی یا اجرا نشد. صفحه فعلی فقط وضعیت آزمایش زیرساخت است و جایگزین طراحی JARVIS نیست. مجوز JARVIS همچنان پیش‌نیاز اتصال HUD است.

آزمون‌های موفق:

- ۳ تست Rust برای allowlist مقصد، رد کلید نامعتبر و اتصال proof به nonce/key؛ ابتدا RED و سپس GREEN.
- ۷ سناریوی transport/security؛ readiness نامعتبر ابتدا بازتولید و سپس قرارداد ready/database به‌طور سخت‌گیرانه بررسی شد؛ redirect، proof نادرست، پاسخ حجیم، JSON خراب و timeout نیز رد شدند.
- ۵ بررسی Adapter واقعی با NestJS و PostgreSQL مصنوعی: disconnected پیش‌فرض، اتصال و شمارش یک وظیفه مجاز با وجود وظیفه مالک دیگر، کلید نادرست، قطع Backend، اتصال مجدد.
- ۴ بررسی UI واقعی با Windows UI Automation: نمایش وضعیت اتصال، refresh، minimize و hide؛ سپس دو انتقال واقعی offline → connected با توقف/شروع همان Backend ایزوله.
- مجموع: ۲۱ بررسی موفق؛ منوی خود Tray جداگانه کلیک نشده است. بازبین مستقل Desktop دو بار با خطای اتصال 404 اجرا نشد؛ بازبینی مستقل Desktop تأییدشده نیست.
- build Release و build مجدد `--locked` موفق؛ EXE برابر 12,117,504 بایت. ساخت اولیه 15m38s، ساخت نهایی 3m10s.

## اندازه‌گیری واقعی پوسته فعلی

| معیار | نتیجه |
|---|---:|
| زمان مشاهده پنجره در اجرای اندازه‌گیری | ۳۲۰۶ ms |
| زمان مشاهده اتصال واقعی UI در اجرای جداگانه | ۳۹۱۸ ms |
| مدت نمونه‌برداری منابع | ۷٫۲۵ s |
| فرایندهای برنامه و WebView فرزند | ۷ |
| بیشینه Working Set جمع‌شده در نمونه‌ها | ۲۷۹٫۱۸ MiB |
| بیشینه Private Memory جمع‌شده در نمونه‌ها | ۱۱۰٫۹۰ MiB |
| CPU نرمال‌شده کل دستگاه در بازه idle | ۰٫۰۰٪ با گردکردن دو رقم؛ مجموعه PIDها در همه نمونه‌ها ثابت بود |
| بیشینه engine مرتبط با PIDها در یک نمونه GPU | ۰٪؛ counter در دسترس بود |

این اعداد فقط یک اجرای کوتاه پوسته ساده، با Codex و Docker فعال، هستند؛ Working Set شامل صفحات مشترک بین فرایندها است. زمان پنجره معادل DOM-ready نیست. اندازه‌گیری peak کل عمر برنامه، بار مکالمه یا HUD متحرک JARVIS انجام نشده و این نتایج قابل تعمیم به آن‌ها نیستند. CPU/GPU صفر به معنای مصرف صفر همیشگی نیست.

## محدودیت‌ها و مرحله بعد

- EXE و میانبر آزمایش ایزوله آماده‌اند؛ اتصال به Backend اصلی، حساب مالک، HUD اصلی، installer و code signing در این مرحله فعال نشده‌اند.
- renderer هیچ ابزار shell/filesystem/microphone/system-control یا startup ندارد؛ فقط وضعیت و کنترل پنجره خود برنامه ارائه می‌شود.
- Show/Hide/Quit منوی Tray باید توسط مالک نیز دستی بررسی شود؛ startup خودکار خاموش است.
- crash میزبان ممکن است fixture باقی بگذارد؛ پاک‌سازی فقط پس از اثبات label منابع انجام شود. در اجراهای آزمون، منابع مصنوعی پاک شدند.
- پیش از اتصال JARVIS: دریافت مجوز صریح استفاده/تغییر/توزیع و تأیید مالک لازم است. نسخه وب حذف نشده است.
