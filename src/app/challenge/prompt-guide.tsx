const PARTS = [
  ["سوژه", "چه چیزی، چند تا، در حال چه کاری؟", "three yellow haul trucks driving up a ramp"],
  ["محیط", "کجا؟ پس‌زمینه و جزئیات صحنه", "arid desert, distant mountains"],
  ["ترکیب‌بندی", "زاویه و فاصله دوربین", "aerial view, 45° top-down, wide shot"],
  ["نور و رنگ", "منبع و جهت نور، زمان روز، پالت رنگ", "golden hour, warm orange highlights"],
  ["سبک", "عکس، رندر سه‌بعدی، آبرنگ، کارتون…", "documentary photography, 24mm lens"],
] as const;

export function PromptGuide() {
  return (
    <details className="group rounded-2xl border border-border bg-surface/90 p-4 sm:p-5">
      <summary className="cursor-pointer list-none font-semibold">
        <span className="ml-2 inline-block transition group-open:rotate-90">‹</span>
        یک پرامپت حرفه‌ای از چه چیزهایی ساخته می‌شود؟
      </summary>
      <p className="mt-3 text-sm leading-7 text-muted">
        به تصویر نگاه کنید و پرامپتی بنویسید که اگر به هوش مصنوعیِ تصویرساز بدهید، همان تصویر را بسازد. داور هوش مصنوعی این ۵
        بخش را بررسی می‌کند (فارسی یا انگلیسی فرقی ندارد):
      </p>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {PARTS.map(([t, d, ex]) => (
          <li key={t} className="rounded-xl bg-surface-2 p-3 text-sm leading-6">
            <span className="font-semibold">{t}:</span> <span className="text-muted">{d}</span>
            <span dir="ltr" className="mt-1 block text-left text-xs text-muted/80">
              {ex}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-sm leading-7 text-muted">
        کلمه‌های کلی مثل «8k, masterpiece» امتیاز ندارند؛ دقیق و مشخص بنویسید و چیزی را که در تصویر نیست اضافه نکنید.
      </p>
    </details>
  );
}
