import { Code } from "./station";

const RUN = `# ۱) نصب پیش‌نیازها (فقط یک بار)
pip install requests tzdata

# ۲) تنظیم کلیدها (ویندوز؛ در لینوکس به‌جای set از export استفاده کنید)
set BALE_TOKEN=توکن_ربات_از_botfather
set LLM_API_KEY=کلید_API_مدل_زبانی
set LLM_BASE_URL=https://api.avalai.ir/v1
set LLM_MODEL=gpt-5.4-mini

# ۳) اجرا
python bale_reminder_bot.py`;

const PARTS = [
  ["parse_message", "پرامپت شما + زمان فعلی تهران را به مدل می‌فرستد و JSON می‌گیرد."],
  ["resolve", "تاریخ شمسی، ساعت، «X ساعت دیگه» و «یه روز قبلش» را به لحظه دقیق تبدیل می‌کند."],
  ["handle", "create / list / delete و سؤال روشن‌کننده را مدیریت می‌کند و جواب را در بله می‌فرستد."],
  ["scheduler", "هر ۳۰ ثانیه یادآوری‌های سررسیده را می‌فرستد و تکرارها را برای دفعه بعد ثبت می‌کند."],
  ["main", "با getUpdates (long polling) پیام‌های تازه را از بله می‌گیرد؛ نیازی به سرور و دامنه نیست."],
];

export function BuildReal({ hasPrompt }: { hasPrompt: boolean }) {
  return (
    <div className="grid min-w-0 gap-4">
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-ok/40 bg-ok/10 p-4">
        <div className="min-w-0 flex-1 text-sm leading-7">
          <p className="font-semibold">برنامه کامل ربات شما آماده است</p>
          <p className="text-muted">
            {hasPrompt ? "دستوری (پرامپت) که در مرحله ۲ نوشتید و آزمایش کردید" : "دستور اولیه (هنوز دستور خودتان را آزمایش نکرده‌اید)"} داخل برنامه قرار گرفته است. برای اجرا، فایل را به همکار فناوری اطلاعات بدهید.
          </p>
        </div>
        <a href="/api/learn/bale/code" className="inline-flex h-11 items-center rounded-xl bg-accent px-4 text-sm font-semibold text-white hover:bg-accent-strong">
          ⬇ دانلود برنامه ربات
        </a>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {PARTS.map(([fn, d]) => (
          <div key={fn} className="min-w-0 rounded-xl bg-surface-2/60 p-3">
            <p dir="ltr" className="text-left font-mono text-xs text-accent-text">
              {fn}()
            </p>
            <p className="mt-1 text-xs leading-6 text-muted">{d}</p>
          </div>
        ))}
      </div>
      <details className="rounded-xl border border-border p-3">
        <summary className="cursor-pointer text-sm font-semibold">برای همکاران فنی: نحوه اجرا</summary>
        <div className="mt-3 grid min-w-0 gap-3">
          <Code label="اجرا روی کامپیوتر یا سرور">{RUN}</Code>
        </div>
      </details>
      <div className="grid gap-2 text-sm leading-7 sm:grid-cols-2">
        <p className="rounded-xl bg-surface-2/60 p-3">
          <b>روشن ماندن ربات:</b> ربات تا وقتی برنامه‌اش روشن است کار می‌کند. برای همیشه روشن ماندن، آن را روی یک کامپیوتر همیشه‌روشن واحد اجرا
          کنید؛ یادآوری‌ها ذخیره می‌شوند و با خاموش و روشن شدن از بین نمی‌روند.
        </p>
        <p className="rounded-xl bg-surface-2/60 p-3">
          <b>بدون برنامه‌نویسی:</b> ابزارهای «اتوماسیون بدون کد» مثل n8n همین ربات را با کشیدن و چیدن قطعه‌ها می‌سازند: گرفتن پیام بله، فرستادن به
          هوش مصنوعی با همین دستور، ذخیره یادآوری و فرستادن پیام سر وقت.
        </p>
      </div>
      <p className="text-xs leading-6 text-muted">
        ایده‌های بعدی: دکمه‌های «انجام شد / ۱۰ دقیقه بعد» زیر پیام، یادآوری گروهی برای کل واحد، خلاصه کارهای هر صبح ساعت ۷، و وصل کردن به تقویم
        واحد.
      </p>
    </div>
  );
}
