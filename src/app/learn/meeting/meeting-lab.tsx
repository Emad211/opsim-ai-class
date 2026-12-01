"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Alert, Button, Card } from "@/components/ui";
import { Markdown } from "@/components/markdown";

export type Run = { id: number; prompt: string | null; output: string | null; meta: Record<string, unknown> };
type Step = { id: string; title: string; template: string };
type Check = { items: { task: string; owner: string; due: string; found: boolean; ownerOk: boolean; dueOk: boolean }[]; extra: number } | null;
type Action = { task: string; owner: string | null; due: string | null; priority?: string | null };

type Props = {
  open: boolean;
  meeting: { title: string; date: string; attendees: string[] };
  audio: { key: string; label: string; src: string }[];
  sttModels: { id: string; label: string }[];
  steps: Step[];
  runs: Record<string, Run[]>;
  maxRuns: number;
};

const fa = (n: number) => n.toLocaleString("fa-IR");
const box =
  "w-full rounded-xl border border-border bg-surface-2 p-3 text-sm leading-7 text-foreground outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/30";

const PIPE = [
  ["🎙️", "صدای جلسه", "فایل صوتی"],
  ["📝", "متن خام", "گفتار به متن"],
  ["🧹", "متن تمیز", "اصلاح + گوینده‌ها"],
  ["📄", "صورت‌جلسه", "قالب رسمی"],
  ["✅", "اقدامات", "جدول + اکسل"],
  ["⚙️", "خودکارسازی", "برنامه آماده"],
];

async function post(body: unknown) {
  const res = await fetch("/api/learn/meeting", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || "خطا");
  return data;
}

function Station({ n, title, done, children, tips }: { n: number; title: string; done: boolean; children: ReactNode; tips?: string[] }) {
  return (
    <section className="relative">
      <div className="mb-3 flex items-center gap-3">
        <span
          className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm font-bold ${done ? "bg-ok text-black" : "bg-accent text-white"}`}
        >
          {done ? "✓" : fa(n)}
        </span>
        <h2 className="text-lg font-bold">{title}</h2>
      </div>
      <Card className="grid gap-4">
        {children}
        {tips && (
          <details className="rounded-xl bg-surface-2/60 p-3 text-sm">
            <summary className="cursor-pointer font-semibold">💡 نکته‌های حرفه‌ای این مرحله</summary>
            <ul className="mt-2 grid list-disc gap-1 pr-5 leading-7 text-muted">
              {tips.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </details>
        )}
      </Card>
    </section>
  );
}

function Timer() {
  const [s, setS] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setS((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, []);
  return <span className="tabular-nums">{fa(s)} ثانیه</span>;
}

export function MeetingLab(p: Props) {
  const last = (step: string) => p.runs[step]?.[p.runs[step].length - 1];
  const [sttText, setSttText] = useState<string>(last("stt")?.output ?? "");
  const [outputs, setOutputs] = useState<Record<string, string>>(
    Object.fromEntries(p.steps.map((s) => [s.id, last(s.id)?.output ?? ""])),
  );
  const [prompts, setPrompts] = useState<Record<string, string>>(
    Object.fromEntries(p.steps.map((s) => [s.id, last(s.id)?.prompt ?? s.template])),
  );
  const [counts, setCounts] = useState<Record<string, number>>(Object.fromEntries(["stt", ...p.steps.map((s) => s.id)].map((k) => [k, p.runs[k]?.length ?? 0])));
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<{ step: string; text: string } | null>(null);
  const [which, setWhich] = useState("clip");
  const [model, setModel] = useState(p.sttModels[0].id);
  const [hint, setHint] = useState("");
  const [cached, setCached] = useState(false);
  const [source, setSource] = useState<"mine" | "reference">("mine");
  const lastActions = last("actions");
  const [actions, setActions] = useState<Action[]>(() => {
    try {
      const m = (lastActions?.output ?? "").match(/\[[\s\S]*\]/);
      return m ? JSON.parse(m[0]) : [];
    } catch {
      return [];
    }
  });
  const [check, setCheck] = useState<Check>((lastActions?.meta?.check as Check) ?? null);

  const done = {
    stt: !!sttText,
    clean: !!outputs.clean,
    minutes: !!outputs.minutes,
    actions: actions.length > 0,
  };
  const progress = [true, done.stt, done.clean, done.minutes, done.actions, done.actions].filter(Boolean).length;

  async function run(step: string, body: Record<string, unknown>) {
    setBusy(step);
    setError(null);
    try {
      const data = await post({ step, ...body });
      setCounts((c) => ({ ...c, [step]: (c[step] ?? 0) + 1 }));
      if (step === "stt") {
        setSttText(data.text);
        setCached(data.cached);
      } else {
        setOutputs((o) => ({ ...o, [step]: data.output }));
        if (step === "actions") {
          setActions(data.actions ?? []);
          setCheck(data.check ?? null);
        }
      }
    } catch (e) {
      setError({ step, text: e instanceof Error ? e.message : "خطا" });
    }
    setBusy(null);
  }

  const left = (step: string) => Math.max(0, p.maxRuns - (counts[step] ?? 0));
  const runButton = (step: string, label: string, onClick: () => void) => (
    <div className="grid gap-2">
      {error?.step === step && <Alert>{error.text}</Alert>}
      <Button onClick={onClick} disabled={!p.open || busy !== null || left(step) === 0}>
        {busy === step ? (
          <span>
            در حال اجرا… <Timer />
          </span>
        ) : !p.open ? (
          "کارگاه فعلاً بسته است"
        ) : (
          `${label} (${fa(left(step))} اجرای باقی‌مانده)`
        )}
      </Button>
    </div>
  );

  const promptEditor = (id: string) => (
    <div className="grid gap-2">
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium">دستور شما (پرامپت) — دستور اولیه را بهتر کنید</span>
        <button
          className="text-xs text-muted hover:text-foreground"
          onClick={() => setPrompts((x) => ({ ...x, [id]: p.steps.find((s) => s.id === id)!.template }))}
        >
          برگشت به دستور اولیه
        </button>
      </div>
      <textarea className={box} rows={10} dir="auto" value={prompts[id]} onChange={(e) => setPrompts((x) => ({ ...x, [id]: e.target.value }))} />
    </div>
  );

  return (
    <div className="grid min-w-0 grid-cols-1 gap-8 [&>*]:min-w-0">
      <Card>
        <p className="leading-8">
          در این کارگاه قدم‌به‌قدم یک <b>دستیار صورت‌جلسه‌نویس</b> می‌سازید: از فایل صوتی یک جلسه واقعیِ کارخانه، متن، صورت‌جلسه رسمی و
          فهرست کارها (با مسئول و مهلت) بیرون می‌آید و در آخر همه این مراحل را یکجا به‌صورت یک برنامه آماده تحویل می‌گیرید. در هر
          مرحله دستور (پرامپت) خودتان را می‌نویسید و روی همین جلسه واقعی امتحان می‌کنید.
        </p>
        <div className="mt-5 grid grid-cols-3 gap-2 sm:grid-cols-6">
          {PIPE.map(([icon, t, d], i) => (
            <div
              key={t}
              className={`relative rounded-xl border p-3 text-center transition ${i < progress ? "border-ok/60 bg-ok/10" : "border-border bg-surface-2"}`}
            >
              <div className="text-2xl">{icon}</div>
              <div className="mt-1 text-sm font-semibold">{t}</div>
              <div className="text-[11px] text-muted">{d}</div>
              {i < PIPE.length - 1 && <span className="absolute -left-2 top-1/2 hidden -translate-y-1/2 text-muted sm:block">←</span>}
            </div>
          ))}
        </div>
        <div className="mt-4 rounded-xl bg-surface-2/60 p-3 text-sm leading-7">
          <b>{p.meeting.title}</b> — {p.meeting.date}
          <br />
          حاضرین: {p.meeting.attendees.join("، ")}
        </div>
      </Card>

      <Station
        n={1}
        title="گوش دادن: تبدیل صدا به متن"
        done={done.stt}
        tips={[
          "هوش مصنوعیِ تبدیل صدا به متن، واژه‌های تخصصی کارخانه را اشتباه می‌شنود؛ اگر فهرست این واژه‌ها را در «راهنمای واژگان» بدهید، درست‌تر می‌نویسد.",
          "زبان جلسه را مشخص کنید (فارسی)؛ وقتی وسط حرف‌ها واژه انگلیسی زیاد است، تشخیص خودکار زبان گاهی اشتباه می‌کند.",
          "جلسه‌های طولانی را به تکه‌های ۱۰ تا ۲۰ دقیقه‌ای تقسیم کنید و متن‌ها را پشت هم بگذارید.",
          "گزینه «تشخیص گوینده» صداها را از هم جدا می‌کند ولی اسم افراد را نمی‌داند؛ اسم‌گذاری کار مرحله بعد است.",
          "صدای جلسه ممکن است محرمانه باشد: قبل از فرستادن آن به سرویس‌های اینترنتی، با مقررات امنیت اطلاعات شرکت هماهنگ کنید.",
        ]}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {p.audio.map((a) => (
            <div key={a.key} className="rounded-xl border border-border bg-surface-2 p-3">
              <p className="mb-2 text-sm font-semibold">{a.label}</p>
              <audio controls preload="none" src={a.src} className="w-full" />
            </div>
          ))}
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="text-sm">
            <span className="mb-1 block font-medium">فایل</span>
            <select className={box} value={which} onChange={(e) => setWhich(e.target.value)}>
              {p.audio.map((a) => (
                <option key={a.key} value={a.key}>
                  {a.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium">مدل هوش مصنوعی</span>
            <select className={box} value={model} onChange={(e) => setModel(e.target.value)}>
              {p.sttModels.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="text-sm">
          <span className="mb-1 block font-medium">راهنمای واژگان (اختیاری) — امتحان کنید با و بدون آن چه فرقی می‌کند</span>
          <input
            className={box}
            value={hint}
            onChange={(e) => setHint(e.target.value)}
            placeholder="مثلاً: گندله‌سازی، توده B، گریت‌بار، قفل و برچسب‌گذاری، شبه‌حادثه"
          />
        </label>
        {runButton("stt", "تبدیل به متن", () => run("stt", { which, model, hint }))}
        {sttText && (
          <div>
            <p className="mb-1 text-xs text-muted">{cached ? "این نتیجه قبلاً با همین تنظیمات ساخته شده بود (بدون هزینه دوباره)." : "متن خام:"}</p>
            <p dir="auto" className="max-h-64 overflow-auto whitespace-pre-wrap rounded-xl bg-surface-2 p-3 text-sm leading-8">
              {sttText}
            </p>
            <p className="mt-2 text-xs leading-6 text-muted">
              دقت کنید: اسم گوینده‌ها نیست، علائم و اعداد یکدست نیستند و چند واژه تخصصی اشتباه شنیده شده (مثلاً «توده B»). مرحله بعد این‌ها را
              درست می‌کند. برای مراحل بعد متن خام <b>کل جلسه</b> به‌طور خودکار استفاده می‌شود.
            </p>
          </div>
        )}
      </Station>

      <Station
        n={2}
        title="پاک‌سازی متن و تشخیص گوینده"
        done={done.clean}
        tips={[
          "اطلاعات پس‌زمینه بدهید: فهرست حاضرین و سمت هر کدام را بنویسید تا هوش مصنوعی از روی حرف‌ها بفهمد چه کسی صحبت کرده.",
          "فهرست واژه‌های تخصصی واحدتان را در دستور بگذارید؛ هوش مصنوعی اشتباه‌های شنیداری را با آن درست می‌کند.",
          "صریح بگویید «چیزی اضافه یا حذف نکن»؛ وگرنه خلاصه می‌کند و اطلاعات از دست می‌رود.",
          "شکل جواب را ثابت کنید (مثلاً «نام: متن») تا مراحل بعد بتوانند روی آن کار کنند.",
        ]}
      >
        <p className="text-sm leading-7 text-muted">
          ورودی این مرحله: متن خام کل جلسه + اطلاعات جلسه (عنوان، تاریخ و فهرست حاضرین) که خودکار به ابتدای پیام اضافه می‌شود.
        </p>
        {promptEditor("clean")}
        {runButton("clean", "اجرای پاک‌سازی", () => run("clean", { prompt: prompts.clean }))}
        {outputs.clean && <p dir="auto" className="max-h-80 overflow-auto whitespace-pre-wrap rounded-xl bg-surface-2 p-3 text-sm leading-8">{outputs.clean}</p>}
      </Station>

      <Station
        n={3}
        title="نوشتن صورت‌جلسه رسمی"
        done={done.minutes}
        tips={[
          "ساختار دقیق بدهید (عنوان‌ها و ترتیبشان)؛ بدون ساختار، هر بار شکل متفاوتی می‌نویسد.",
          "بگویید اگر چیزی در جلسه گفته نشده بنویسد «تعیین نشده»؛ وگرنه ممکن است از خودش چیزی بسازد.",
          "حرف‌های خارج از موضوع (مثل چای سرد!) نباید وارد صورت‌جلسه شود؛ این را در پرامپت بگویید.",
          "یک نمونه صورت‌جلسه خوب از واحد خودتان را در دستور بگذارید تا لحن و قالب شرکت رعایت شود.",
        ]}
      >
        <div className="flex flex-wrap gap-2 text-sm">
          <span className="text-muted">ورودی:</span>
          {[
            ["mine", "خروجی مرحله ۲ خودم"],
            ["reference", "متن تمیز نمونه"],
          ].map(([k, l]) => (
            <button
              key={k}
              onClick={() => setSource(k as "mine" | "reference")}
              className={`rounded-full border px-3 py-1 ${source === k ? "border-accent bg-accent/15" : "border-border text-muted"}`}
            >
              {l}
            </button>
          ))}
        </div>
        {promptEditor("minutes")}
        {runButton("minutes", "نوشتن صورت‌جلسه", () => run("minutes", { prompt: prompts.minutes, source }))}
        {outputs.minutes && (
          <div className="rounded-xl border border-border bg-white/[0.02] p-4">
            <Markdown text={outputs.minutes} />
            <a href="/api/learn/meeting/export?kind=minutes" className="mt-3 inline-block rounded-xl border border-border bg-surface-2 px-3 py-2 text-sm hover:border-accent/60">
              ⬇ دانلود صورت‌جلسه (فایل متنی)
            </a>
          </div>
        )}
      </Station>

      <Station
        n={4}
        title="فهرست کارها: چه کسی، چه کاری، تا کی"
        done={done.actions}
        tips={[
          "برای اینکه جواب مستقیم وارد اکسل شود، بخواهید فقط با قالب JSON جواب بدهد (یک قالب استاندارد داده که برنامه‌ها راحت می‌خوانند؛ نمونه‌اش در دستور اولیه هست).",
          "تعریف کنید «کار» یعنی چه؛ نظرها و پیشنهادهای تأییدنشده جزو کارها نیستند.",
          "مهلت‌هایی مثل «تا آخر هفته» را بخواهید با توجه به تاریخ جلسه به تاریخ دقیق تبدیل کند.",
          "خروجی این مرحله را می‌توانید به ربات یادآور بله بدهید تا سر مهلت به مسئول یادآوری کند (کارگاه بعدی).",
        ]}
      >
        {promptEditor("actions")}
        {runButton("actions", "استخراج اقدامات", () => run("actions", { prompt: prompts.actions, source }))}
        {outputs.actions && !actions.length && (
          <Alert>جواب هوش مصنوعی قالب درستی نداشت؛ در دستورتان بخواهید فقط فهرست JSON بدهد (مثل نمونه دستور اولیه). جواب دریافتی: {outputs.actions.slice(0, 300)}</Alert>
        )}
        {actions.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] border-collapse text-sm">
              <thead>
                <tr>
                  {["#", "اقدام", "مسئول", "مهلت", "اولویت"].map((h) => (
                    <th key={h} className="border border-border bg-surface-2 p-2 text-right">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {actions.map((a, i) => (
                  <tr key={i}>
                    <td className="border border-border p-2">{fa(i + 1)}</td>
                    <td className="border border-border p-2">{a.task}</td>
                    <td className="border border-border p-2">{a.owner ?? "—"}</td>
                    <td className="border border-border p-2">{a.due ?? "—"}</td>
                    <td className="border border-border p-2">{a.priority ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <a href="/api/learn/meeting/export?kind=actions" className="mt-3 inline-block rounded-xl border border-ok/50 bg-ok/10 px-3 py-2 text-sm text-ok">
              ⬇ دانلود اکسل اقدامات
            </a>
          </div>
        )}
        {check && (
          <div className="rounded-xl bg-surface-2/60 p-3 text-sm leading-7">
            <p className="font-semibold">
              خودارزیابی: {fa(check.items.filter((x) => x.found).length)} از {fa(check.items.length)} اقدامِ اصلی جلسه پیدا شد
              {check.extra > 0 && ` · ${fa(check.extra)} مورد اضافه که اقدام نبود`}
            </p>
            <ul className="mt-2 grid gap-1">
              {check.items.map((x, i) => (
                <li key={i}>
                  <span className={x.found ? "text-ok" : "text-accent-text"}>{x.found ? "✓" : "✗"}</span> {x.task}
                  {x.found && (
                    <span className="text-xs text-muted">
                      {" "}
                      — مسئول {x.ownerOk ? "✓" : "✗"} · مهلت {x.dueOk ? "✓" : "✗"}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Station>

      <Station
        n={5}
        title="خودکارسازی: همه مراحل در یک برنامه"
        done={done.actions}
        tips={[
          "واحد فناوری اطلاعات می‌تواند این برنامه را روی یک پوشه مشترک تنظیم کند تا هر فایل صوتی جدیدی که آنجا گذاشته شود، خودکار پردازش شود.",
          "بدون برنامه‌نویسی هم می‌شود: ابزارهای «اتوماسیون بدون کد» مثل n8n همین زنجیره را با کشیدن و چیدن قطعه‌ها می‌سازند (صدا، متن، صورت‌جلسه، اکسل).",
          "فهرست کارها را به ربات بله بدهید تا سر مهلت به هر مسئول یادآوری کند (کارگاه بعدی).",
          "قبل از فرستادن صورت‌جلسه، همیشه یک نفر آن را بخواند و تأیید کند؛ هوش مصنوعی پیش‌نویس می‌نویسد، امضا با انسان است.",
        ]}
      >
        <p className="text-sm leading-7">
          دستورهایی که در مراحل ۲ تا ۴ نوشتید داخل یک برنامه آماده (به زبان پایتون) قرار می‌گیرند تا همکاران فناوری اطلاعات اجرایش کنند. با سرویس‌های هوش مصنوعی داخلی و خارجی (AvalAI، GapGPT،
          Experiential و…) کار می‌کند: <code className="rounded bg-surface-2 px-1">python meeting_assistant.py meeting.mp3</code> و خروجی:
          متن جلسه، صورت‌جلسه و اکسل اقدامات.
        </p>
        <a
          href="/api/learn/meeting/export?kind=py"
          className="inline-block w-fit rounded-xl border border-accent/60 bg-accent/10 px-4 py-2 text-sm font-semibold"
        >
          ⬇ دانلود برنامه با دستورهای خودم
        </a>
      </Station>
    </div>
  );
}
