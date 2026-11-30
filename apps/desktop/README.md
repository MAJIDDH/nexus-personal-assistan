# NEXUS Desktop Foundation

ظاهر مستقل فعلی با تأیید مالک، **NEXUS Desktop HUD Baseline v1.0** است. هیچ سورس یا دارایی فاقد مجوز JARVIS استفاده نشده است؛ نسخه وب حفظ شده است. [مستند رسمی و تصاویر](../../docs/NEXUS_DESKTOP_HUD_BASELINE_V1.md) و [ADR 0011](../../docs/adr/0011-nexus-desktop-hud-baseline-v1.md) مرجع هستند. طراحی مجدد فعلاً خارج از دامنه است.

## مرز امنیتی

- Tauri 2/WebView2؛ UI ایستا و محلی، CSP محدود، منع navigation خارجی.
- IPC فقط `check_backend`، `window_action`، `hud_open` و `hud_request` در پنجره main؛ بدون plugin مربوط به shell، filesystem، microphone، system control یا autostart.
- Adapter مسیرهای ثابت سلامت، فهرست وظایف، Planner خواندنی و گفتگوی متنی را پشتیبانی می‌کند؛ عملیات نوشتنی HUD ندارد. URL، header، کلید و عملیات دلخواه از renderer پذیرفته نمی‌شود.
- حالت پیش‌فرض disconnected است. فقط launcher آزمایشی، loopback با پورت بالا و کلید تصادفی مصنوعی را در environment فرزند قرار می‌دهد.
- پیش از ارسال Bearer مصنوعی، proof مبتنی بر HMAC و nonce با Backend fixture بررسی می‌شود؛ redirect/proxy خاموش، سقف پاسخ 64 KiB و deadline خواندن وظایف/Planner سه ثانیه و گفتگو ۳۵ ثانیه است.
- این اتصال مخصوص محیط مصنوعی است؛ اتصال به حساب/دیتابیس اصلی عمداً پیاده‌سازی نشده است.

## ساخت و آزمون

پیش‌نیاز: Windows 10، WebView2، MSVC C++ Build Tools، Windows SDK، Rust MSVC، Node و Docker برای آزمون ایزوله. نصب پیش‌نیازهای نیازمند Administrator باید جداگانه تأیید شود.

```powershell
$env:Path="$env:USERPROFILE\.cargo\bin;$env:Path"
cd apps/desktop
npm ci
cargo test --locked --manifest-path adapter/Cargo.toml
cargo build --locked --manifest-path adapter/Cargo.toml --example probe
node scripts/verify-transport.cjs
# ابتدا API همین worktree را با npm ci و npm run build آماده کنید.
node scripts/verify-isolated.cjs
npm run build
node scripts/run-isolated.cjs
```

`run-isolated.cjs` یک PostgreSQL، volume و network مستقل و برچسب‌دار می‌سازد، migrations را فقط آنجا اجرا می‌کند، برای دو مالک مصنوعی وظیفه می‌سازد و NestJS موجود را با مالک مصنوعی اجرا می‌کند. به dotenv اصلی مراجعه نمی‌کند. خروج از برنامه منابع را پس از کنترل مالکیت پاک می‌کند. در crash میزبان، پاک‌سازی خودکار تضمین نیست؛ هیچ منبع بدون بررسی label حذف نشود.

خروجی ساخت بدون installer: `src-tauri/target/release/nexus-desktop.exe`. فایل EXE بدون environment آزمایشی فقط disconnected نشان می‌دهد. Startup خودکار فعال نیست. گزینه‌های Show/Hide/Quit در Tray فقط پنجره همین برنامه را کنترل می‌کنند.

## دامنه تأیید Foundation (سابقه مرحله قبل)

تست transport شامل readiness نامعتبر، proof نادرست، redirect، پاسخ حجیم، JSON خراب و timeout است. آزمون ایزوله از Adapter واقعی Rust و NestJS واقعی استفاده می‌کند و قطع/بازیابی Backend را می‌سنجد. تست‌های موفق Adapter به معنای تأیید تعاملات واقعی Tray، رندر WebView یا عملکرد HUD آینده نیستند. اندازه‌گیری همین پوسته ساده قابل تعمیم به JARVIS نیست.

## اجرای Baseline فعلی

برای HUD مستقل: `node apps/desktop/scripts/run-hud.cjs` از ریشه مخزن. وابستگی‌ها و اجرای ایزوله در مستند Baseline آمده‌اند. بدون فلگ HUD رابط Foundation قبلی باز می‌شود؛ توسعه و آزمون‌های وب دست‌نخورده‌اند.
