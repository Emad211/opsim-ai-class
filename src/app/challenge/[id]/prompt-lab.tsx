"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Alert, Button, Card } from "@/components/ui";
import { CRITERIA, type CriterionKey } from "@/data/image-challenge";

export type Attempt = {
  id: number;
  prompt: string;
  score: number;
  breakdown: Record<CriterionKey, number>;
  notes: Partial<Record<CriterionKey, string>>;
  strengths: string[];
  missing: string[];
  tip: string;
  generatedUrl: string | null;
};

type Props = {
  image: { id: number; title: string; src: string; level: string };
  initialAttempts: Attempt[];
  initialLeft: number;
  initialGenLeft: number;
  open: boolean;
  referencePrompt: string | null;
  nextId: number;
  maxAttempts: number;
};

const fa = (n: number) => n.toLocaleString("fa-IR");

const STAGES = [
  "داور تصویر مرجع را نگاه می‌کند…",
  "سوژه و عناصر اصلی را بررسی می‌کند…",
  "ترکیب‌بندی و زاویه دوربین را می‌سنجد…",
  "نور، رنگ و سبک را مقایسه می‌کند…",
  "ریز نمرات و بازخورد را می‌نویسد…",
];

/** Judging takes ~10-20s; show progress so nobody thinks it is stuck. */
function JudgingProgress() {
  const [sec, setSec] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, []);
  const stage = STAGES[Math.min(STAGES.length - 1, Math.floor(sec / 3.5))];
  const pct = Math.min(95, (sec / 18) * 100);
  return (
    <Card>
      <div className="flex items-center justify-between text-sm">
        <span>{stage}</span>
        <span className="tabular-nums text-muted">{fa(sec)} ثانیه</span>
      </div>
      <span className="mt-3 block h-1.5 overflow-hidden rounded-full bg-surface-2">
        <span className="block h-full rounded-full bg-accent transition-all duration-1000" style={{ width: `${pct}%` }} />
      </span>
      <p className="mt-2 text-xs text-muted">معمولاً ۱۰ تا ۲۰ ثانیه طول می‌کشد؛ صفحه را نبندید.</p>
    </Card>
  );
}
const tone = (s: number) => (s >= 75 ? "text-ok" : s >= 50 ? "text-amber-300" : "text-accent-text");
const bar = (r: number) => (r >= 0.75 ? "bg-ok" : r >= 0.5 ? "bg-amber-400" : "bg-accent");

export function PromptLab({ image, initialAttempts, initialLeft, initialGenLeft, open, referencePrompt: initialRef, nextId, maxAttempts: MAX_ATTEMPTS }: Props) {
  const [attempts, setAttempts] = useState(initialAttempts);
  const [left, setLeft] = useState(initialLeft);
  const [genLeft, setGenLeft] = useState(initialGenLeft);
  const [refPrompt, setRefPrompt] = useState(initialRef);
  const [prompt, setPrompt] = useState(initialAttempts[0]?.prompt ?? "");
  const [busy, setBusy] = useState(false);
  const [genBusy, setGenBusy] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [zoom, setZoom] = useState<string | null>(null);

  const best = attempts.reduce((m, a) => Math.max(m, a.score), 0);
  const latest = attempts[0];

  async function submit() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/challenge/score", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageId: image.id, prompt }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message);
      } else {
        setAttempts((a) => [{ id: data.attemptId, prompt: prompt.trim(), generatedUrl: null, ...data }, ...a]);
        setLeft(data.attemptsLeft);
        if (data.referencePrompt) setRefPrompt(data.referencePrompt);
      }
    } catch {
      setError("ارتباط برقرار نشد؛ دوباره بزنید.");
    }
    setBusy(false);
  }

  async function generate(attemptId: number) {
    setGenBusy(attemptId);
    setError("");
    try {
      const res = await fetch("/api/challenge/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attemptId }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.message);
      else {
        setAttempts((list) => list.map((a) => (a.id === attemptId ? { ...a, generatedUrl: data.url } : a)));
        if (typeof data.left === "number") setGenLeft(data.left);
      }
    } catch {
      setError("ارتباط برقرار نشد؛ دوباره امتحان کنید.");
    }
    setGenBusy(null);
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[1.1fr_1fr]">
      {/* Reference image + generated comparison */}
      <div className="lg:sticky lg:top-4 lg:self-start">
        <button
          type="button"
          onClick={() => setZoom(image.src)}
          className="relative block aspect-[4/3] w-full overflow-hidden rounded-2xl border border-border bg-surface-2"
          aria-label="بزرگ‌نمایی تصویر مرجع"
        >
          <Image src={image.src} alt={image.title} fill priority sizes="(max-width: 1024px) 100vw, 55vw" className="object-cover" />
          <span className="absolute bottom-2 right-2 rounded-full bg-black/60 px-2.5 py-1 text-xs text-white backdrop-blur">
            تصویر مرجع · {image.level} · برای بزرگ‌نمایی بزنید
          </span>
        </button>
        {latest?.generatedUrl && (
          <div className="mt-3">
            <p className="mb-2 text-sm text-muted">تصویری که آخرین پرامپت شما ساخت:</p>
            <button
              type="button"
              onClick={() => setZoom(latest.generatedUrl)}
              className="block w-full overflow-hidden rounded-2xl border border-border"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={latest.generatedUrl} alt="تصویر ساخته‌شده با پرامپت شما" className="aspect-[4/3] w-full object-cover" />
            </button>
          </div>
        )}
      </div>

      <div className="grid content-start gap-4">
        <Card>
          <div className="mb-3 flex items-center justify-between text-sm">
            <span className="text-muted">
              بهترین نمره: <b className={`tabular-nums ${tone(best)}`}>{fa(best)}</b> از ۱۰۰
            </span>
            <span className="text-muted">
              فرصت باقی‌مانده: <b className="text-foreground tabular-nums">{fa(left)}</b> از {fa(MAX_ATTEMPTS)}
            </span>
          </div>

          {left > 0 && open ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submit();
              }}
              className="grid gap-3"
            >
              <label htmlFor="prompt" className="text-sm font-medium">
                دستور شما (پرامپت) برای ساختن همین تصویر
              </label>
              <textarea
                id="prompt"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                rows={6}
                maxLength={1500}
                dir="auto"
                placeholder="مثلاً: عکس هوایی از یک معدن روباز سنگ‌آهن در بیابان، هنگام غروب… (فارسی یا انگلیسی)"
                className="w-full resize-y rounded-xl border border-border bg-surface-2 p-3 text-base leading-7 text-foreground placeholder:text-muted/60 outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/30"
              />
              <div className="flex items-center justify-between text-xs text-muted">
                <span>داور هوش مصنوعی در چند ثانیه نمره می‌دهد.</span>
                <span className="tabular-nums">{fa(prompt.length)}/۱۵۰۰</span>
              </div>
              {error && <Alert>{error}</Alert>}
              <Button type="submit" disabled={busy || prompt.trim().length < 10}>
                {busy ? "داور در حال بررسی…" : `ثبت و نمره‌گیری (فرصت ${fa(MAX_ATTEMPTS - left + 1)})`}
              </Button>
            </form>
          ) : (
            <div className="grid gap-3">
              {error && <Alert>{error}</Alert>}
              <p className="text-sm leading-7 text-muted">
                {!open ? "مسابقه فعلاً بسته است." : "فرصت‌های این تصویر تمام شد. بهترین نمره‌تان ثبت شده است."}
              </p>
              <Link href={`/challenge/${nextId}`}>
                <Button variant="ghost" type="button">
                  تصویر بعدی ←
                </Button>
              </Link>
            </div>
          )}
        </Card>

        {busy && <JudgingProgress />}

        {refPrompt && (
          <Card>
            <p className="mb-2 text-sm font-semibold">پرامپتی که این تصویر با آن ساخته شد</p>
            <p dir="ltr" className="text-left text-sm leading-7 text-muted">
              {refPrompt}
            </p>
          </Card>
        )}

        {attempts.map((a, i) => (
          <Card key={a.id} className={i === 0 ? "" : "opacity-90"}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-muted">{i === 0 ? "آخرین تلاش" : `تلاش ${fa(attempts.length - i)}`}</p>
                <p className={`text-4xl font-bold tabular-nums ${tone(a.score)}`}>
                  {fa(a.score)}
                  <span className="text-base font-normal text-muted"> / ۱۰۰</span>
                </p>
              </div>
              {a.generatedUrl ? (
                <button type="button" onClick={() => setZoom(a.generatedUrl)} className="shrink-0 overflow-hidden rounded-lg border border-border">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={a.generatedUrl} alt="تصویر ساخته‌شده" className="h-16 w-20 object-cover" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={genBusy !== null || genLeft <= 0}
                  onClick={() => generate(a.id)}
                  className="shrink-0 rounded-xl border border-border bg-surface-2 px-3 py-2 text-xs leading-5 transition hover:border-accent/60 disabled:opacity-50"
                >
                  {genBusy === a.id ? "در حال ساخت… (تا ۲۰ ثانیه)" : "🎨 ببین چی می‌سازه"}
                  <span className="block text-muted">{fa(genLeft)} بار باقی‌مانده</span>
                </button>
              )}
            </div>

            <p className="mt-4 text-sm font-semibold">ریز نمرات</p>
            <ul className="mt-2 grid gap-3">
              {CRITERIA.map((c) => {
                const v = a.breakdown?.[c.key] ?? 0;
                const lost = c.max - v;
                const note = a.notes?.[c.key];
                return (
                  <li key={c.key} className="rounded-xl bg-surface-2/60 p-3">
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="font-medium">{c.label}</span>
                      <span className="shrink-0 tabular-nums">
                        <b className={tone((v / c.max) * 100)}>{fa(v)}</b>
                        <span className="text-muted"> از {fa(c.max)}</span>
                        {lost > 0 && <span className="mr-2 text-xs text-accent-text">({fa(lost)}− امتیاز)</span>}
                      </span>
                    </div>
                    <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-surface">
                      <span className={`block h-full rounded-full ${bar(v / c.max)}`} style={{ width: `${(v / c.max) * 100}%` }} />
                    </span>
                    {note && <p className="mt-2 text-xs leading-6 text-muted">{note}</p>}
                  </li>
                );
              })}
            </ul>

            {(a.strengths.length > 0 || a.missing.length > 0 || a.tip) && (
              <div className="mt-4 grid gap-2 text-sm leading-7">
                {a.strengths.map((s, k) => (
                  <p key={`s${k}`}>
                    <span className="text-ok">✓</span> {s}
                  </p>
                ))}
                {a.missing.map((s, k) => (
                  <p key={`m${k}`}>
                    <span className="text-accent-text">✗</span> {s}
                  </p>
                ))}
                {a.tip && <p className="rounded-xl bg-surface-2 px-3 py-2">💡 {a.tip}</p>}
              </div>
            )}

            <details className="mt-3 text-sm">
              <summary className="cursor-pointer text-muted">پرامپت این تلاش</summary>
              <p dir="auto" className="mt-2 whitespace-pre-wrap leading-7">
                {a.prompt}
              </p>
            </details>
          </Card>
        ))}
      </div>

      {zoom && (
        <button
          type="button"
          onClick={() => setZoom(null)}
          className="fixed inset-0 z-50 grid place-items-center bg-black/90 p-3"
          aria-label="بستن"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={zoom} alt="" className="max-h-full max-w-full rounded-xl object-contain" />
        </button>
      )}
    </div>
  );
}
