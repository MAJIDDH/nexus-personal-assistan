See [owner-approved NEXUS Desktop HUD Baseline v1.0](NEXUS_DESKTOP_HUD_BASELINE_V1.md) for the official appearance decision and final publication verification. This document preserves implementation history.

# NEXUS Desktop HUD — local development

This is an independently implemented, replaceable NEXUS renderer. JARVIS is a visual reference only. No JARVIS source, assets, backend, fonts or audio are copied or loaded. Its repository has no applicable license in the inspected checkout; permission request remains pending. Original assets must not be added, renamed, stripped of notices, bundled or distributed until permission and asset provenance are verified.

## Architecture and boundaries

`ui/hud` → version-1 IPC (`hud_open`, `hud_request`) → native allowlisted HUD host → existing NestJS API. The renderer has no bearer key, direct HTTP, filesystem, shell, microphone, remote navigation or model execution authority. The synthetic fixture is the only configured backend: HMAC identity proof precedes authorization. Requests bind immutable fixture owner, presentation session and request ID. Completed/unknown results are cached without automatic retries. Reset invalidates pending presentation responses and reuses a single backend Context Manager session with `new_topic`; no long-term memory is saved.

Allowed operations: `task.list` → GET `/api/tasks`; `planner.today` → deterministic POST `/api/agent/route`; `chat.send` → POST `/api/chat`. There is deliberately no write operation, approval replacement or arbitrary URL/IPC dispatch. Existing Task/Memory/Agent security remains on the server. Task data and model output use textContent, never executable HTML. Chat uses at most 2000 UTF-16 units, no remote model, and mock/timeout/fallback are explicitly not represented as real AI answers.

Memory management, business modules and full agent execution remain available in the existing web UI; these are truthfully labeled unconnected in this HUD. The seven agent definitions are displayed, not claimed to be running. Research, browser and voice are disabled. No audio-reactive signal is fabricated.

## Rendering

Own Canvas 2D reactor: cached ring textures, max 30 animation frames/second, DPR capped at 1.25, hidden-window drawing suspended, reduced-motion produces static frames. The movement control pauses animation. Frameless window supports dragging, minimize, tray hide/show/quit and fullscreen. The default window fits the tested Windows display; contextual panels scroll independently. All dates explicitly use Asia/Tehran.

## Run and return

From this worktree: `node apps/desktop/scripts/run-hud.cjs`. Requires already-installed Docker/PostgreSQL image, Node dependencies and compiled EXE. It creates an independently named network, volume, credentials, synthetic two-owner database and Nest API. It never reads the main .env or connects to the main database. It selects existing local qwen3:1.7b if available, otherwise clearly labeled mock. No model is downloaded. Quit from the tray to clean up the owned test resources; hiding the window deliberately keeps the fixture alive.

The separate desktop shortcut starts this launcher. The legacy foundation shortcut and web frontend are preserved. Without `NEXUS_DESKTOP_HUD=1`, the same executable opens the prior foundation UI. The HUD also links back to that UI. Public bundling remains disabled. `check-hud-boundary.cjs` is run by the Rust build and rejects unexpected frontend files, symlinks or a different distribution root. Future licensed HUD integration must be a separately reviewed renderer implementing this contract, not a change to the core API or database.

## Verification commands

- `cargo test --manifest-path apps/desktop/adapter/Cargo.toml`
- `node --test apps/desktop/test/*.test.mjs`
- `cargo build --manifest-path apps/desktop/adapter/Cargo.toml --example hud_probe`
- `node apps/desktop/scripts/verify-hud-api.cjs` (synthetic mock + six context resets)
- `node apps/desktop/scripts/verify-hud-api.cjs --local` (actual local Ollama; timeout is a failure, not a mocked pass)
- `node apps/desktop/scripts/verify-hud-window.cjs` (actual native UI and screenshots)
- `node apps/desktop/scripts/measure-hud.cjs` (native + WebView process-tree samples; excludes synthetic server/database)
- `npm --prefix apps/desktop run build` (existing Rust/MSVC/WebView2 prerequisites)

No real-data tests, external inference, Git publication, database migration on the main instance, n8n changes, system autostart or OS setting changes are included.

## نتیجه بررسی محلی — ۲۰۲۶/۱۱/۳۰

- پیاده‌سازی مستقل رابط حلقه‌ای NEXUS با Canvas/CSS؛ استفاده مستقیم از دارایی‌های JARVIS تا دریافت مجوز مسدود است.
- ۹ آزمون Rust، ۶ آزمون JavaScript، ۷ حالت امنیت ارتباط، ۹ بررسی API واقعی با مدل mock و شش بار گفتگوی تازه، و ۵ بررسی regression با PostgreSQL مصنوعی موفق شدند.
- smoke test واقعی Ollama محلی: پاسخ فارسی با provider=local و status=ok دریافت شد. یک تلاش قبلی زیر بار ساخت timeout شد؛ این آزمایش ارزیابی جامع کیفیت مدل نیست.
- regression رابط Foundation برای حالت متصل و قطع ارتباط موفق شد. نسخه وب دست‌نخورده است.
- بازبینی مستقل سه نقص طول پیام، پرشدن نشست‌ها و از دست‌رفتن reset هنگام قطع ارتباط را پیدا کرد؛ با RED/GREEN اصلاح شدند. متن پیش‌نویس در خطا حفظ می‌شود. آزمون واقعی UI نیز این رفتار را کنترل می‌کند.
- تصویر پنجره فشرده تداخل تاریخچه با عامل‌ها را آشکار کرد؛ آزمون تداخل مستطیل کنترل‌ها افزوده شد و جای تاریخچه در عرض کم تغییر کرد.
- نمونه‌برداری حدود ۷٫۳۶ ثانیه از برنامه و فرزندان WebView: Working Set مجموع تا ۳۳۶٫۰۵ MiB، Private تا ۱۵۹٫۵۲ MiB، CPU میانگین کل دستگاه ۳٫۴٪، بیشینه شمارنده engine گرافیکی ۳٪. ظاهرشدن اولین پنجره ۷۶۶ میلی‌ثانیه؛ این زمان DOM-ready نیست. API، PostgreSQL و Ollama در این مقادیر نیستند.
- هش ۵۵۸ فایل قبلی مخزن اصلی بدون تغییر است؛ تعداد ورودی‌های محلی اصلی همچنان ۱۲۸ است. تغییرات این مرحله فقط در worktree دسکتاپ و بدون commit/push باقی مانده‌اند.
- محدودیت‌ها: اتصال پنل حافظه/کسب‌وکار و اجرای کامل عامل‌ها در HUD هنوز انجام نشده؛ مدیریت عملیاتی موجود در وب حفظ شده است. voice، Research و Browser غیرفعال و صریحاً برچسب‌گذاری شده‌اند. نوشتن وظایف از HUD مجاز نشده و مسیرهای تأیید سرور دست‌نخورده‌اند.
- مسیر اجرا: میانبر `NEXUS HUD (isolated test)` روی Desktop؛ Docker باید فعال باشد. خروج کامل از منوی Tray منابع آزمون متعلق به همین اجرا را پاک می‌کند؛ دکمه × فقط پنجره را پنهان می‌کند. هیچ Startup خودکار ویندوز فعال نشده است.

## فایل‌های این مرحله

- `apps/desktop/.gitignore`
- `apps/desktop/adapter/Cargo.toml`
- `apps/desktop/adapter/examples/hud_probe.rs`
- `apps/desktop/adapter/src/hud_tests.rs`
- `apps/desktop/adapter/src/hud.rs`
- `apps/desktop/adapter/src/lib.rs`
- `apps/desktop/scripts/check-hud-boundary.cjs`
- `apps/desktop/scripts/fixture.cjs`
- `apps/desktop/scripts/measure-hud.cjs`
- `apps/desktop/scripts/run-hud.cjs`
- `apps/desktop/scripts/verify-hud-api.cjs`
- `apps/desktop/scripts/verify-hud-window.cjs`
- `apps/desktop/scripts/verify-hud-window.ps1`
- `apps/desktop/src-tauri/build.rs`
- `apps/desktop/src-tauri/capabilities/main.json`
- `apps/desktop/src-tauri/permissions/autogenerated/hud_open.toml`
- `apps/desktop/src-tauri/permissions/autogenerated/hud_request.toml`
- `apps/desktop/src-tauri/src/main.rs`
- `apps/desktop/test/boundary.test.mjs`
- `apps/desktop/test/hud.test.mjs`
- `apps/desktop/ui/hud/app.mjs`
- `apps/desktop/ui/hud/bridge.mjs`
- `apps/desktop/ui/hud/hud.css`
- `apps/desktop/ui/hud/index.html`
- `apps/desktop/ui/hud/reactor.mjs`
- `docs/NEXUS_DESKTOP_HUD_LOCAL.md`

### تأیید نهایی اجرا

ساخت release نهایی موفق شد (EXE برابر ۱۲٬۲۶۱٬۳۷۶ بایت). هشت گروه آزمون پنجره واقعی، همراه با کنترل عدم تداخل تاریخچه/عامل‌ها در اندازه فشرده، موفق شدند. تصاویر home، tasks، planner، memory، agents، conversation، compact و fullscreen از پنجره واقعی گرفته شدند.

گفتگوی واقعی Ollama در HUD: تلاش نخست timeout، تکرار کنترل‌شده موفق؛ فایل hud-local-ollama.png پاسخ واقعی را ثبت می‌کند. کیفیت زبانی/پایداری Qwen3 1.7B تضمین نشده و محدودیت باقی است. هیچ پاسخ mock پاسخ هوشمند معرفی نشد. برنامه نهایی باز گذاشته شده و فقط یک PostgreSQL مصنوعی متعلق به همین اجرا فعال است؛ خروج از Tray آن را پاک‌سازی می‌کند. هیچ دیتابیس اصلی یا سرویس واقعی برای این آزمایش استفاده نشده است.
