"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Alert } from "@/components/ui";
import { Station } from "./station";
import {
  MONTHS,
  WEEK_ORDER,
  faDigits,
  formatFa,
  fromJalali,
  jMonthLength,
  parseRepeat,
  repeatLabel,
  tehranParts,
} from "./jalali";

type Reminder = { id: number; title: string; due_at: string; repeat: string | null; source: string | null; fired_at: string | null };
type Msg = { from: "me" | "bot"; text: string; at: number; json?: unknown };

const SHORT_DAYS = ["ش", "ی", "د", "س", "چ", "پ", "ج"]; // Saturday → Friday

export function Workbench({ initialReminders, open }: { initialReminders: Reminder[]; open: boolean }) {
  const [reminders, setReminders] = useState(initialReminders);
  const [offset, setOffset] = useState(0); // simulated clock = real time + offset
  const [tickNow, setTickNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setTickNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const simNow = new Date(tickNow + offset);

  return (
    <>
      <Station
        n={3}
        title="تاریخ شمسی و منطقه زمانی"
        lead={
          <>
            ربات باید «۱۸ آذر ساعت ۶ صبح» را به یک لحظه دقیق تبدیل کند. کامپیوترها معمولاً با «ساعت جهانی» کار می‌کنند و ساعت تهران همیشه ۳ ساعت و ۳۰ دقیقه جلوتر
            است. این تبدیل را برنامه انجام می‌دهد؛ اینجا امتحانش کنید.
          </>
        }
      >
        <Converter />
        <div className="mt-4">
          <MonthView reminders={reminders} now={simNow} />
        </div>
      </Station>

      <Station
        n={4}
        title="شبیه‌ساز ربات"
        lead={
          <>
            حالا همه قطعه‌ها کنار هم: پیام شما با <b>دستوری که در مرحله ۲ ذخیره کردید</b> فهمیده می‌شود، زمانش را برنامه حساب می‌کند و در فهرست یادآوری‌ها ذخیره می‌شود. با
            «جلو بردن زمان» ببینید ربات سر وقت یادآوری را می‌فرستد.
          </>
        }
      >
        <Simulator open={open} offset={offset} setOffset={setOffset} simNow={simNow} reminders={reminders} setReminders={setReminders} />
      </Station>
    </>
  );
}

function Converter() {
  const now = tehranParts(new Date());
  const [j, setJ] = useState({ y: now.jy, m: now.jm, d: now.jd, h: 9, mi: 0 });
  const valid = j.m >= 1 && j.m <= 12 && j.d >= 1 && j.d <= jMonthLength(j.y, j.m) && j.h >= 0 && j.h <= 23 && j.mi >= 0 && j.mi <= 59;
  const at = valid ? fromJalali(j.y, j.m, j.d, j.h, j.mi) : null;
  const num = "h-10 w-full min-w-0 rounded-xl border border-border bg-surface-2 px-2 text-center text-sm tabular-nums";
  const field = (k: keyof typeof j, label: string, max: number) => (
    <label className="grid min-w-0 gap-1 text-xs text-muted">
      {label}
      <input type="number" min={0} max={max} value={j[k]} onChange={(e) => setJ((s) => ({ ...s, [k]: Number(e.target.value) }))} className={num} />
    </label>
  );
  return (
    <div className="grid min-w-0 gap-3 rounded-2xl border border-border bg-surface/90 p-4">
      <p className="text-sm font-semibold">مبدل تاریخ</p>
      <div className="grid grid-cols-5 gap-2">
        {field("y", "سال", 1500)}
        {field("m", "ماه", 12)}
        {field("d", "روز", 31)}
        {field("h", "ساعت", 23)}
        {field("mi", "دقیقه", 59)}
      </div>
      {at ? (
        <div className="grid gap-1 text-sm leading-7">
          <p>
            <span className="text-muted">به فارسی: </span>
            <b>{formatFa(at)}</b>
          </p>
          <p dir="ltr" className="text-left font-mono text-xs">
            Tehran: {at.toLocaleString("sv-SE", { timeZone: "Asia/Tehran" }).replace(" ", "T")}+03:30
          </p>
          <p dir="ltr" className="text-left font-mono text-xs">
            UTC:&nbsp;&nbsp;&nbsp; {at.toISOString().replace(".000", "")}
          </p>
          <p dir="ltr" className="text-left font-mono text-xs text-muted">
            Unix: {Math.floor(at.getTime() / 1000)}
          </p>
        </div>
      ) : (
        <p className="text-sm text-danger">این تاریخ یا ساعت معتبر نیست (مثلاً آذر ۳۰ روز دارد و ساعت تا ۲۳ است).</p>
      )}
    </div>
  );
}

function MonthView({ reminders, now }: { reminders: Reminder[]; now: Date }) {
  const today = tehranParts(now);
  const [ym, setYm] = useState<[number, number]>([today.jy, today.jm]);
  const [y, m] = ym;
  const first = fromJalali(y, m, 1, 12, 0);
  const startCol = WEEK_ORDER.indexOf(tehranParts(first).weekday);
  const len = jMonthLength(y, m);
  const byDay = useMemo(() => {
    const map = new Map<number, Reminder[]>();
    for (const r of reminders) {
      const p = tehranParts(new Date(r.due_at));
      if (p.jy === y && p.jm === m) map.set(p.jd, [...(map.get(p.jd) ?? []), r]);
    }
    return map;
  }, [reminders, y, m]);
  const move = (d: number) => setYm(([a, b]) => (b + d > 12 ? [a + 1, 1] : b + d < 1 ? [a - 1, 12] : [a, b + d]));
  const cells = [...Array(startCol).fill(null), ...Array.from({ length: len }, (_, i) => i + 1)];
  return (
    <div className="min-w-0 rounded-2xl border border-border bg-surface/90 p-4">
      <div className="mb-3 flex items-center justify-between">
        <button className="rounded-lg px-2 py-1 text-muted hover:text-foreground" onClick={() => move(-1)} aria-label="ماه قبل">
          →
        </button>
        <p className="font-semibold">
          {MONTHS[m - 1]} {faDigits(y)}
        </p>
        <button className="rounded-lg px-2 py-1 text-muted hover:text-foreground" onClick={() => move(1)} aria-label="ماه بعد">
          ←
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-muted">
        {SHORT_DAYS.map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {cells.map((d, i) => {
          if (d === null) return <span key={`e${i}`} />;
          const list = byDay.get(d) ?? [];
          const isToday = y === today.jy && m === today.jm && d === today.jd;
          const fri = WEEK_ORDER[(startCol + d - 1) % 7] === 5;
          return (
            <div
              key={d}
              title={list.map((r) => r.title).join("، ")}
              className={`flex aspect-square min-w-0 flex-col items-center justify-center rounded-lg text-xs tabular-nums ${isToday ? "bg-accent text-white" : list.length ? "bg-surface-2" : ""} ${fri && !isToday ? "text-accent-text" : ""}`}
            >
              {faDigits(d)}
              {list.length > 0 && (
                <span className="mt-0.5 flex gap-0.5">
                  {list.slice(0, 3).map((r) => (
                    <span key={r.id} className={`h-1.5 w-1.5 rounded-full ${r.fired_at ? "bg-muted" : isToday ? "bg-white" : "bg-ok"}`} />
                  ))}
                </span>
              )}
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-[11px] text-muted">
        نقطه سبز = یادآوری فعال، نقطه خاکستری = ارسال‌شده. امروز (در شبیه‌ساز): {formatFa(now, false)}
      </p>
    </div>
  );
}

function Simulator(props: {
  open: boolean;
  offset: number;
  setOffset: (f: (o: number) => number) => void;
  simNow: Date;
  reminders: Reminder[];
  setReminders: (r: Reminder[]) => void;
}) {
  const [msgs, setMsgs] = useState<Msg[]>([
    { from: "bot", text: "سلام! من ربات یادآور شما هستم 🙂\nمثلاً بنویسید: «پس‌فردا ساعت ۱۰ جلسه HSE رو یادم بنداز»", at: Date.now() },
  ]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showJson, setShowJson] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.scrollTo({ top: box.current.scrollHeight, behavior: "smooth" });
  }, [msgs]);

  const post = async (body: Record<string, unknown>) => {
    const r = await fetch("/api/learn/bale/sim", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, now: new Date(Date.now() + props.offset).toISOString() }),
    });
    const data = await r.json();
    if (!r.ok) throw new Error(data.message);
    return data;
  };

  // The scheduler: whenever the simulated clock moves (or every 15s), fire due reminders.
  const tick = async () => {
    try {
      const data = await post({ action: "tick" });
      props.setReminders(data.reminders);
      if (data.fired.length)
        setMsgs((m) => [
          ...m,
          ...data.fired.map((f: { title: string; atFa: string; next: string | null }) => ({
            from: "bot" as const,
            text: `⏰ یادآوری: ${f.title}\n(${f.atFa})${f.next ? `\n🔁 دفعه بعد: ${f.next}` : ""}`,
            at: Date.now(),
          })),
        ]);
    } catch {}
  };
  useEffect(() => {
    tick();
    const t = setInterval(tick, 15_000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.offset]);

  const send = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const t = text.trim();
    if (!t) return;
    setText("");
    setError("");
    setMsgs((m) => [...m, { from: "me", text: t, at: Date.now() }]);
    setBusy(true);
    try {
      const data = await post({ action: "message", message: t });
      props.setReminders(data.reminders);
      setMsgs((m) => [...m, { from: "bot", text: data.reply, at: Date.now(), json: data.parsed }]);
    } catch (er) {
      setError(er instanceof Error ? er.message : "خطا");
    }
    setBusy(false);
  };

  const jump = (ms: number) => props.setOffset((o) => o + ms);
  const nextDue = props.reminders.filter((r) => !r.fired_at).map((r) => new Date(r.due_at).getTime()).sort((a, b) => a - b)[0];

  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-[1.2fr_1fr]">
      <div className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-[#17212b]">
        <div className="flex items-center gap-3 bg-[#1f6f5c] px-4 py-3 text-white">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-white/20 text-lg">🤖</span>
          <div className="min-w-0">
            <p className="text-sm font-semibold">ربات یادآور من</p>
            <p className="text-[11px] opacity-80">ساعت شبیه‌ساز: {formatFa(props.simNow)}</p>
          </div>
        </div>
        <div ref={box} className="h-80 min-w-0 space-y-2 overflow-y-auto p-3 sm:h-96">
          {msgs.map((m, i) => (
            <div key={i} className={`flex ${m.from === "me" ? "justify-start" : "justify-end"}`}>
              <div
                className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm leading-7 ${m.from === "me" ? "rounded-br-sm bg-[#2b5278] text-white" : "rounded-bl-sm bg-[#242f3d] text-[#e9eef3]"}`}
              >
                {m.text}
                {showJson && m.json != null && (
                  <pre dir="ltr" className="mt-2 overflow-x-auto rounded-lg bg-black/30 p-2 text-left text-[10px] leading-4 text-[#b9c7d6]">
                    {JSON.stringify(m.json, null, 1)}
                  </pre>
                )}
              </div>
            </div>
          ))}
          {busy && <p className="text-center text-xs text-[#8da2b5]">ربات در حال فکر کردن…</p>}
        </div>
        <form onSubmit={send} className="flex gap-2 border-t border-white/10 bg-[#17212b] p-2">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            disabled={!props.open || busy}
            placeholder={props.open ? "پیام به ربات…" : "کارگاه بسته است"}
            className="h-11 min-w-0 flex-1 rounded-full bg-[#242f3d] px-4 text-sm text-white placeholder:text-[#8da2b5] outline-none"
          />
          <button disabled={!props.open || busy || !text.trim()} className="h-11 rounded-full bg-[#1f6f5c] px-4 text-sm text-white disabled:opacity-50">
            ارسال
          </button>
        </form>
      </div>

      <div className="grid min-w-0 content-start gap-3">
        {error && <Alert>{error}</Alert>}
        <div className="rounded-2xl border border-border bg-surface/90 p-3">
          <p className="text-sm font-semibold">⏩ جلو بردن زمان</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {[
              ["+۱ ساعت", 3_600_000],
              ["+۶ ساعت", 6 * 3_600_000],
              ["+۱ روز", 86_400_000],
              ["+۱ هفته", 7 * 86_400_000],
            ].map(([l, ms]) => (
              <button key={l as string} onClick={() => jump(ms as number)} className="rounded-xl border border-border bg-surface-2 px-3 py-1.5 text-sm hover:border-accent/60">
                {l}
              </button>
            ))}
            <button
              disabled={!nextDue}
              onClick={() => nextDue && props.setOffset(() => nextDue - Date.now() + 1000)}
              className="rounded-xl border border-accent/60 bg-accent/10 px-3 py-1.5 text-sm disabled:opacity-40"
            >
              پرش به یادآوری بعدی
            </button>
            <button onClick={() => props.setOffset(() => 0)} className="rounded-xl px-3 py-1.5 text-sm text-muted hover:text-foreground">
              برگشت به الان
            </button>
          </div>
          <label className="mt-2 flex items-center gap-2 text-xs text-muted">
            <input type="checkbox" checked={showJson} onChange={(e) => setShowJson(e.target.checked)} /> نمایش جواب خام هوش مصنوعی (قالب JSON)
          </label>
        </div>
        <div className="min-w-0 rounded-2xl border border-border bg-surface/90 p-3">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-semibold">فهرست یادآوری‌های ذخیره‌شده</p>
            <button
              onClick={async () => {
                const d = await post({ action: "reset" }).catch(() => null);
                if (d) props.setReminders([]);
              }}
              className="text-xs text-muted hover:text-foreground"
            >
              پاک کردن همه
            </button>
          </div>
          {props.reminders.length === 0 ? (
            <p className="text-xs text-muted">هنوز یادآوری‌ای ثبت نشده است.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[300px] text-xs">
                <thead className="text-muted">
                  <tr>
                    <th className="p-1.5 text-right font-medium">موضوع</th>
                    <th className="p-1.5 text-right font-medium">زمان</th>
                    <th className="p-1.5 text-right font-medium">وضعیت</th>
                  </tr>
                </thead>
                <tbody>
                  {props.reminders.map((r) => (
                    <tr key={r.id} className="border-t border-border">
                      <td className="p-1.5">
                        {r.title}
                        {r.repeat && r.repeat !== "none" && <span className="block text-[10px] text-muted">🔁 {repeatLabel(parseRepeat(r.repeat))}</span>}
                      </td>
                      <td className="p-1.5 leading-5">{formatFa(new Date(r.due_at))}</td>
                      <td className="p-1.5">{r.fired_at ? <span className="text-muted">ارسال شد</span> : <span className="text-ok">منتظر</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <p className="text-xs leading-6 text-muted">
          امتحان کنید: «هر شنبه ساعت ۷ صبح بازدید نوار ۴»، «یادآوری‌هامو نشون بده»، «یادآوری بازدید رو پاک کن»، «ساعت ۳».
        </p>
      </div>
    </div>
  );
}
