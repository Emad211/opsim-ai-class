"use client";

import { useEffect, useState } from "react";
import { Alert, Button, Card } from "@/components/ui";

type Col = { key: string; label: string; hint: string };
type DocResult = { id: string; raw: string; format: string; row: Record<string, string>; correct: Record<string, boolean>; hits: number; error?: string };
type Quality = { score: number; parts: Record<string, number>; notes: string[]; tip: string } | null;
export type Attempt = {
  id: number;
  kind: string;
  prompt: string;
  score: number;
  accuracy: number;
  quality: number;
  createdAt: string;
  detail: { cols: string[]; results: DocResult[]; perColumn: Record<string, number>; quality: Quality; weight: number };
};

type Props = {
  open: boolean;
  columns: Col[];
  samples: string[];
  totalDocs: number;
  allDocs: string[];
  maxAttempts: number;
  maxFull: number;
  promptWeight: number;
  initialAttempts: Attempt[];
};

const fa = (n: number) => n.toLocaleString("fa-IR");
const pct = (x: number) => `${fa(Math.round(x * 100))}٪`;
const tone = (s: number) => (s >= 75 ? "text-ok" : s >= 50 ? "text-amber-300" : "text-accent-text");
const QUALITY_LABELS: Record<string, string> = { clarity: "وضوح", fields: "معرفی ستون‌ها", format: "قالب خروجی", edge_cases: "حالت‌های خاص" };

const TIPS = [
  ["نقش و هدف", "بگویید سند چیست (پروانه بهره‌برداری معدن) و دقیقاً چه می‌خواهید."],
  ["ستون‌ها و جایشان در سند", "هر ستون را نام ببرید و بگویید در کدام بخش سند نوشته شده (مثلاً جدول «مشخصات مواد معدنی»)."],
  ["شکل دقیق جواب", "بخواهید جواب فقط یک جدول با همین ستون‌ها باشد، بدون توضیح اضافه. (یا JSON: یک قالب استاندارد داده که برنامه‌ها راحت می‌خوانند.)"],
  ["یکدست نوشتن اعداد", "اعداد با رقم انگلیسی، بدون ویرگول هزارگان، عیار فقط عدد (بدون ٪)، تلفن با صفر اول."],
  ["حالت‌های خاص", "اگر چند ماده معدنی بود کدام را بردارد؟ اگر مقداری نبود چه بنویسد؟"],
];

export function ExtractLab(p: Props) {
  const [attempts, setAttempts] = useState(p.initialAttempts);
  const [prompt, setPrompt] = useState(p.initialAttempts.find((a) => a.kind === "sample")?.prompt ?? "");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [zoom, setZoom] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const samples = attempts.filter((a) => a.kind === "sample");
  const fulls = attempts.filter((a) => a.kind === "full");
  const left = Math.max(0, p.maxAttempts - samples.length);
  const fullLeft = Math.max(0, p.maxFull - fulls.length);
  const best = samples.reduce((m, a) => Math.max(m, a.score), 0);

  async function run(body: Record<string, unknown>, tag: string) {
    setBusy(tag);
    setError("");
    try {
      const res = await fetch("/api/extract/run", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await res.json();
      if (!res.ok) setError(data.message);
      else setAttempts((a) => [data, ...a]);
    } catch {
      setError("ارتباط برقرار نشد؛ دوباره بزنید.");
    }
    setBusy(null);
  }

  return (
    <div className="grid min-w-0 grid-cols-1 gap-5 [&>*]:min-w-0">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl text-sm leading-7">
            <p className="text-base font-semibold">ماموریت: {fa(p.totalDocs)} پروانه بهره‌برداری معدن را به اکسل تبدیل کنید</p>
            <p className="mt-2 text-muted">
              دستوری (پرامپت) بنویسید که هوش مصنوعی با دیدن عکس هر سند، ستون‌های زیر را دقیق از آن بخواند. پرامپت شما دقیقاً همان‌طور
              که نوشته‌اید روی {fa(p.samples.length)} سند نمونه اجرا می‌شود. نمره = {fa(100 - p.promptWeight)}٪ دقت داده‌های
              استخراج‌شده + {fa(p.promptWeight)}٪ کیفیت پرامپت.
            </p>
          </div>
          <div className="text-left">
            <p className="text-sm text-muted">بهترین نمره</p>
            <p className={`text-3xl font-bold tabular-nums ${tone(best)}`}>{fa(best)}</p>
            <p className="text-xs text-muted">
              فرصت: {fa(left)} از {fa(p.maxAttempts)}
            </p>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-xs">
            <thead>
              <tr>
                {p.columns.map((c) => (
                  <th key={c.key} className="border border-border bg-accent/90 px-2 py-2 font-semibold text-white">
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                {p.columns.map((c) => (
                  <td key={c.key} className="border border-border px-2 py-2 text-center text-muted">
                    {c.hint}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
          <p className="mt-1 text-xs text-muted">ستون‌های اکسل خروجی (سرستون‌ها را می‌توانید فارسی یا انگلیسی بنویسید).</p>
        </div>
      </Card>

      <Card>
        <div className="mb-3 flex items-center justify-between">
          <p className="font-semibold">اسناد نمونه</p>
          <button className="text-sm text-muted hover:text-foreground" onClick={() => setShowAll((s) => !s)}>
            {showAll ? "فقط نمونه‌ها" : `دیدن همه ${fa(p.totalDocs)} سند`}
          </button>
        </div>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-8">
          {(showAll ? p.allDocs : p.samples).map((id) => (
            <button key={id} onClick={() => setZoom(id)} className="overflow-hidden rounded-lg border border-border bg-white">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/extract/doc/${id}`} alt={`سند ${id}`} loading="lazy" className="aspect-[1/1.41] w-full object-cover object-top" />
              <span className="block bg-surface-2 py-1 text-center text-[11px] text-muted">{id}</span>
            </button>
          ))}
        </div>
      </Card>

      <details className="group rounded-2xl border border-border bg-surface/90 p-4 sm:p-5">
        <summary className="cursor-pointer list-none font-semibold">
          <span className="ml-2 inline-block transition group-open:rotate-90">‹</span>
          نکته‌های خواندن سند با هوش مصنوعی
        </summary>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {TIPS.map(([t, d]) => (
            <li key={t} className="rounded-xl bg-surface-2 p-3 text-sm leading-6">
              <span className="font-semibold">{t}:</span> <span className="text-muted">{d}</span>
            </li>
          ))}
        </ul>
      </details>

      <Card>
        {left > 0 && p.open ? (
          <form
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              run({ prompt }, "sample");
            }}
          >
            <label htmlFor="xprompt" className="text-sm font-medium">
              دستور (پرامپت) استخراج شما
            </label>
            <textarea
              id="xprompt"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={9}
              maxLength={4000}
              dir="auto"
              placeholder="مثلاً: تو یک متخصص استخراج داده از اسناد معدنی هستی. از تصویر این پروانه بهره‌برداری فیلدهای زیر را…"
              className="w-full resize-y rounded-xl border border-border bg-surface-2 p-3 text-base leading-7 text-foreground placeholder:text-muted/60 outline-none focus:border-accent focus:ring-2 focus:ring-accent/30"
            />
            {error && <Alert>{error}</Alert>}
            <Button type="submit" disabled={busy !== null || prompt.trim().length < 15}>
              {busy === "sample" ? "در حال اجرا روی اسناد…" : `اجرا روی ${fa(p.samples.length)} سند نمونه و نمره‌گیری (فرصت ${fa(p.maxAttempts - left + 1)})`}
            </Button>
          </form>
        ) : (
          <div className="grid gap-2 text-sm text-muted">
            {error && <Alert>{error}</Alert>}
            <p>{!p.open ? "این مسابقه فعلاً بسته است." : "فرصت‌های پرامپت شما تمام شد؛ بهترین نمره ثبت شده است."}</p>
          </div>
        )}
      </Card>

      {busy && <RunProgress docs={busy === "full" ? p.totalDocs : p.samples.length} />}

      {fulls.length > 0 && (
        <Card>
          <p className="mb-2 font-semibold">خروجی کامل ({fa(p.totalDocs)} سند)</p>
          {fulls.map((f) => (
            <div key={f.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-border py-2 text-sm first:border-t-0">
              <span>
                دقت روی همه اسناد: <b className={tone(f.accuracy * 100)}>{pct(f.accuracy)}</b>
              </span>
              <a href={`/api/extract/excel/${f.id}`} className="rounded-xl border border-ok/50 bg-ok/10 px-3 py-1.5 text-ok">
                ⬇ دانلود اکسل کامل
              </a>
            </div>
          ))}
        </Card>
      )}

      {samples.map((a, i) => (
        <AttemptCard
          key={a.id}
          a={a}
          index={samples.length - i}
          columns={p.columns}
          latest={i === 0}
          fullLeft={fullLeft}
          totalDocs={p.totalDocs}
          busy={busy !== null}
          open={p.open}
          onFull={() => run({ kind: "full", attemptId: a.id }, "full")}
          onZoom={setZoom}
        />
      ))}

      {zoom && (
        <button type="button" onClick={() => setZoom(null)} className="fixed inset-0 z-50 overflow-auto bg-black/90 p-3" aria-label="بستن">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/api/extract/doc/${zoom}`} alt="" className="mx-auto max-w-full rounded-lg bg-white" />
        </button>
      )}
    </div>
  );
}

function RunProgress({ docs }: { docs: number }) {
  const [sec, setSec] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, []);
  const est = docs > 10 ? 60 : 25;
  return (
    <Card>
      <div className="flex items-center justify-between text-sm">
        <span>پرامپت شما روی {fa(docs)} سند اجرا می‌شود و خروجی‌ها با جواب درست مقایسه می‌شوند…</span>
        <span className="tabular-nums text-muted">{fa(sec)} ثانیه</span>
      </div>
      <span className="mt-3 block h-1.5 overflow-hidden rounded-full bg-surface-2">
        <span className="block h-full rounded-full bg-accent transition-all duration-1000" style={{ width: `${Math.min(95, (sec / est) * 100)}%` }} />
      </span>
    </Card>
  );
}

function AttemptCard(props: {
  a: Attempt;
  index: number;
  columns: Col[];
  latest: boolean;
  fullLeft: number;
  totalDocs: number;
  busy: boolean;
  open: boolean;
  onFull: () => void;
  onZoom: (id: string) => void;
}) {
  const { a, columns } = props;
  const cols = columns.filter((c) => a.detail.cols.includes(c.key));
  const q = a.detail.quality;
  const noTable = a.detail.results.filter((r) => r.format === "none").length;
  return (
    <Card className={props.latest ? "" : "opacity-90"}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs text-muted">{props.latest ? "آخرین تلاش" : `تلاش ${fa(props.index)}`}</p>
          <p className={`text-4xl font-bold tabular-nums ${tone(a.score)}`}>
            {fa(a.score)}
            <span className="text-base font-normal text-muted"> / ۱۰۰</span>
          </p>
          <p className="mt-1 text-sm text-muted">
            دقت داده: <b className={tone(a.accuracy * 100)}>{pct(a.accuracy)}</b> · کیفیت پرامپت: <b className={tone(a.quality)}>{fa(a.quality)}</b>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`/api/extract/excel/${a.id}`} className="rounded-xl border border-border bg-surface-2 px-3 py-2 text-sm hover:border-accent/60">
            ⬇ اکسل نمونه‌ها
          </a>
          {props.open && props.fullLeft > 0 && (
            <button
              disabled={props.busy}
              onClick={props.onFull}
              className="rounded-xl border border-ok/50 bg-ok/10 px-3 py-2 text-sm text-ok disabled:opacity-50"
            >
              اجرای کامل روی {fa(props.totalDocs)} سند و اکسل ({fa(props.fullLeft)} بار)
            </button>
          )}
        </div>
      </div>

      {noTable > 0 && (
        <p className="mt-3 rounded-xl bg-accent/10 px-3 py-2 text-sm">
          در {fa(noTable)} سند جواب هوش مصنوعی جدول مرتبی نبود؛ در دستورتان بگویید جواب فقط یک جدول با ستون‌های مشخص باشد.
        </p>
      )}

      <p className="mt-4 text-sm font-semibold">دقت هر ستون</p>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {cols.map((c) => {
          const v = a.detail.perColumn[c.key] ?? 0;
          return (
            <div key={c.key} className="grid grid-cols-[8rem_1fr_3rem] items-center gap-2 text-xs">
              <span className="text-muted">{c.label}</span>
              <span className="h-2 overflow-hidden rounded-full bg-surface-2">
                <span className={`block h-full rounded-full ${v >= 0.75 ? "bg-ok" : v >= 0.5 ? "bg-amber-400" : "bg-accent"}`} style={{ width: `${v * 100}%` }} />
              </span>
              <span className="text-left tabular-nums">{pct(v)}</span>
            </div>
          );
        })}
      </div>

      {q && (
        <div className="mt-4 rounded-xl bg-surface-2/60 p-3 text-sm leading-7">
          <p className="font-semibold">
            کیفیت پرامپت: {fa(q.score)} از ۱۰۰{" "}
            <span className="text-xs font-normal text-muted">
              ({Object.entries(q.parts).map(([k, v]) => `${QUALITY_LABELS[k] ?? k} ${fa(v)}/۱۰`).join(" · ")})
            </span>
          </p>
          {q.notes.map((n, i) => (
            <p key={i} className="text-muted">
              • {n}
            </p>
          ))}
          {q.tip && <p className="mt-1">💡 {q.tip}</p>}
        </div>
      )}

      <details className="mt-4">
        <summary className="cursor-pointer text-sm text-muted">جدول خروجی شما (✓ درست / ✗ غلط)</summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-xs">
            <thead>
              <tr>
                <th className="border border-border bg-surface-2 p-2">سند</th>
                {cols.map((c) => (
                  <th key={c.key} className="border border-border bg-surface-2 p-2">
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {a.detail.results.map((r) => (
                <tr key={r.id}>
                  <td className="border border-border p-2">
                    <button className="underline" onClick={() => props.onZoom(r.id)}>
                      {r.id}
                    </button>
                  </td>
                  {cols.map((c) => (
                    <td key={c.key} className={`border border-border p-2 ${r.correct[c.key] ? "bg-ok/10" : "bg-accent/10"}`}>
                      <span className={r.correct[c.key] ? "text-ok" : "text-accent-text"}>{r.correct[c.key] ? "✓" : "✗"}</span>{" "}
                      <span dir="auto">{r.row[c.key] ?? "—"}</span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <details className="mt-2">
        <summary className="cursor-pointer text-sm text-muted">جواب کامل هوش مصنوعی و دستور شما</summary>
        <p dir="auto" className="mt-2 whitespace-pre-wrap rounded-xl bg-surface-2 p-3 text-xs leading-6">
          {a.prompt}
        </p>
        {a.detail.results.map((r) => (
          <div key={r.id} className="mt-2">
            <p className="text-xs text-muted">
              سند {r.id} · شکل جواب: {({ json: "JSON", table: "جدول", "key-value": "فهرست", none: "نامرتب" } as Record<string, string>)[r.format] ?? r.format}
              {r.error ? ` · خطا: ${r.error}` : ""}
            </p>
            <pre dir="auto" className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap rounded-xl bg-surface-2 p-2 text-[11px] leading-5">
              {r.raw || "—"}
            </pre>
          </div>
        ))}
      </details>
    </Card>
  );
}
