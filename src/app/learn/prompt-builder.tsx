"use client";

import { useMemo, useState } from "react";

type Part = { key: string; label: string; hint: string; example: string; rows?: number };

const PARTS: Part[] = [
  { key: "role", label: "نقش", hint: "مدل در چه نقشی جواب بدهد؟", example: "تو کارشناس ارشد ایمنی (HSE) یک مجتمع گندله‌سازی هستی." },
  { key: "task", label: "کار اصلی", hint: "دقیقاً چه چیزی می‌خواهید؟ با فعل روشن شروع کنید.", example: "گزارش حادثه زیر را بخوان و علت‌های ریشه‌ای را پیدا کن.", rows: 2 },
  { key: "context", label: "زمینه", hint: "مدل چه چیزهایی را درباره شرایط شما نمی‌داند؟", example: "گزارش را سرشیفت نوشته و ممکن است ناقص باشد. مخاطب، مدیر تولید است.", rows: 2 },
  { key: "format", label: "قالب خروجی", hint: "جدول؟ فهرست؟ JSON؟ چند خط؟", example: "یک جدول با ستون‌های: علت | شواهد در متن | اقدام اصلاحی | مسئول پیشنهادی.", rows: 2 },
  { key: "rules", label: "قیدها و ممنوعیت‌ها", hint: "چه کاری نکند؟ با داده ناقص چه کند؟", example: "فقط از اطلاعات خود گزارش استفاده کن؛ اگر چیزی معلوم نیست بنویس «نامشخص». حدس نزن.", rows: 2 },
  { key: "example", label: "نمونه (اختیاری)", hint: "یک نمونه کوچک از خروجی دلخواه، کیفیت را خیلی بالا می‌برد.", example: "| خستگی تسمه | «صدای غیرعادی از ساعت ۳» | تعویض پیشگیرانه | نت مکانیک |", rows: 2 },
];

const CHECKS: { test: (v: Record<string, string>) => boolean; ok: string; bad: string }[] = [
  { test: (v) => v.task.trim().length >= 15, ok: "کار اصلی روشن است", bad: "کار اصلی را دقیق‌تر بنویسید" },
  { test: (v) => v.format.trim().length >= 10, ok: "قالب خروجی مشخص است", bad: "قالب خروجی را مشخص کنید (مثلاً جدول با ستون‌های …)" },
  { test: (v) => /نامشخص|حدس|null|خالی|نبود|ندارد/.test(v.rules), ok: "تکلیف داده ناقص معلوم است", bad: "بگویید وقتی اطلاعاتی نیست چه بنویسد" },
  { test: (v) => v.context.trim().length >= 15, ok: "زمینه کافی داده‌اید", bad: "کمی زمینه بدهید: مخاطب کیست؟ داده از کجا آمده؟" },
  { test: (v) => v.role.trim().length >= 8, ok: "نقش تعیین شده", bad: "یک نقش تخصصی بدهید" },
];

export function PromptBuilder() {
  const [v, setV] = useState<Record<string, string>>(Object.fromEntries(PARTS.map((p) => [p.key, ""])));
  const [copied, setCopied] = useState(false);

  const prompt = useMemo(() => {
    const out: string[] = [];
    if (v.role.trim()) out.push(v.role.trim());
    if (v.task.trim()) out.push(v.task.trim());
    if (v.context.trim()) out.push(`زمینه: ${v.context.trim()}`);
    if (v.format.trim()) out.push(`قالب خروجی: ${v.format.trim()}`);
    if (v.rules.trim()) out.push(`قواعد: ${v.rules.trim()}`);
    if (v.example.trim()) out.push(`نمونه خروجی:\n${v.example.trim()}`);
    return out.join("\n\n");
  }, [v]);

  const passed = CHECKS.filter((c) => c.test(v)).length;

  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked: user can select the text manually */
    }
  }

  return (
    <div className="grid min-w-0 gap-5 lg:grid-cols-2 [&>*]:min-w-0">
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => setV(Object.fromEntries(PARTS.map((p) => [p.key, p.example])))}
          className="rounded-lg border border-border px-3 py-1.5 text-sm text-muted transition hover:border-accent/60 hover:text-foreground"
        >
          پر کردن با یک نمونه
        </button>
        {PARTS.map((p) => (
          <label key={p.key} className="block">
            <span className="text-sm font-semibold">{p.label}</span>
            <span className="mr-2 text-xs text-muted">{p.hint}</span>
            <textarea
              value={v[p.key]}
              onChange={(e) => setV({ ...v, [p.key]: e.target.value })}
              rows={p.rows ?? 2}
              placeholder={p.example}
              className="mt-1.5 w-full resize-y rounded-xl border border-border bg-background/60 px-3 py-2 text-sm leading-7 outline-none transition placeholder:text-muted/50 focus:border-accent/70"
            />
          </label>
        ))}
      </div>
      <div className="space-y-4 lg:sticky lg:top-4 lg:self-start">
        <div className="rounded-xl border border-border bg-background/60 p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-sm font-semibold">پرامپت نهایی</span>
            <button
              type="button"
              onClick={copy}
              disabled={!prompt}
              className="rounded-lg bg-accent px-3 py-1 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-40"
            >
              {copied ? "کپی شد ✓" : "کپی"}
            </button>
          </div>
          <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words text-sm leading-7 text-foreground/90" dir="auto">
            {prompt || "بخش‌ها را پر کنید تا پرامپت این‌جا ساخته شود."}
          </pre>
        </div>
        <div className="rounded-xl border border-border p-4">
          <p className="mb-2 text-sm font-semibold">
            چک‌لیست کیفیت: {passed.toLocaleString("fa-IR")} از {CHECKS.length.toLocaleString("fa-IR")}
          </p>
          <ul className="space-y-1.5 text-sm">
            {CHECKS.map((c) => {
              const ok = c.test(v);
              return (
                <li key={c.ok} className={ok ? "text-ok" : "text-muted"}>
                  {ok ? "✓" : "○"} {ok ? c.ok : c.bad}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
}
