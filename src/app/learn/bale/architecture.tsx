const STEPS = [
  { icon: "💬", title: "پیام کاربر در بله", note: "«پس‌فردا ساعت ۱۰ جلسه HSE رو یادم بنداز»", tag: "" },
  { icon: "🧠", title: "فهم پیام با هوش مصنوعی", note: "دستور شما + ساعت الان ← اطلاعات مرتب: موضوع، زمان، تکرار", tag: "" },
  { icon: "🗓️", title: "محاسبه زمان دقیق", note: "«پس‌فردا ساعت ۱۰» ← تاریخ و ساعت دقیق (با حساب برنامه، نه حدس هوش مصنوعی)", tag: "" },
  { icon: "🗄️", title: "ذخیره در فهرست یادآوری‌ها", note: "موضوع، زمان، تکرار و اینکه به چه کسی خبر بدهد", tag: "" },
  { icon: "⏱️", title: "ساعت ربات", note: "هر ۳۰ ثانیه نگاه می‌کند: وقت کدام یادآوری رسیده؟", tag: "" },
  { icon: "🔔", title: "ارسال یادآوری در بله", note: "«⏰ یادآوری: جلسه HSE»", tag: "" },
];

/** The whole pipeline at a glance (station 0). */
export function Architecture() {
  return (
    <div className="grid min-w-0 gap-3">
      <ol className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {STEPS.map((s, i) => (
          <li key={s.title} className="relative min-w-0 rounded-2xl border border-border bg-surface/90 p-3">
            <div className="flex items-center gap-2">
              <span className="text-2xl" aria-hidden>
                {s.icon}
              </span>
              <span className="grid h-6 w-6 place-items-center rounded-full bg-accent/15 text-xs text-accent-text">{(i + 1).toLocaleString("fa-IR")}</span>
            </div>
            <p className="mt-2 text-sm font-semibold leading-6">{s.title}</p>
            <p className="mt-1 text-xs leading-6 text-muted">{s.note}</p>
                        {i < STEPS.length - 1 && (
              <span className="absolute -bottom-3 right-1/2 z-10 translate-x-1/2 text-accent-text sm:hidden lg:inline lg:-left-3 lg:bottom-auto lg:right-auto lg:top-1/2 lg:-translate-y-1/2 lg:translate-x-0" aria-hidden>
                <span className="lg:hidden">↓</span>
                <span className="hidden lg:inline">←</span>
              </span>
            )}
          </li>
        ))}
      </ol>
      <div className="grid gap-2 text-sm leading-7 sm:grid-cols-2">
        <p className="rounded-xl bg-surface-2/70 p-3">
          <b>نکته کلیدی ۱:</b> هوش مصنوعی فقط «معنی» پیام را می‌فهمد و مرتب می‌کند. حساب تاریخ و ساعت را به برنامه می‌سپاریم، چون هوش مصنوعی در
          حساب تقویم گاهی اشتباه می‌کند ولی برنامه هیچ‌وقت.
        </p>
        <p className="rounded-xl bg-surface-2/70 p-3">
          <b>نکته کلیدی ۲:</b> هوش مصنوعی نمی‌داند «الان» چه روزی است. همراه هر پیام، تاریخ و ساعت الان را هم برایش می‌فرستیم تا
          «فردا» و «شنبه بعد» را درست بفهمد.
        </p>
      </div>
    </div>
  );
}
