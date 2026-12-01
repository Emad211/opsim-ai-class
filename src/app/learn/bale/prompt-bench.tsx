"use client";

import { useState } from "react";
import { Alert, Button } from "@/components/ui";
import { Code } from "./station";

export type BenchRow = {
  id: string;
  text: string;
  parsed: Record<string, unknown> | null;
  dueFa: string | null;
  pass: boolean;
  why: string;
  explain: string;
  error?: string;
};
type Test = { id: string; text: string; explain: string };

const fa = (n: number) => n.toLocaleString("fa-IR");

export function PromptBench(props: { initialPrompt: string; defaultPrompt: string; tests: Test[]; context: string; initialResults: BenchRow[] | null; open: boolean; onSaved?: () => void }) {
  const [prompt, setPrompt] = useState(props.initialPrompt);
  const [results, setResults] = useState<BenchRow[] | null>(props.initialResults);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const passed = results?.filter((r) => r.pass).length ?? 0;

  async function run() {
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/learn/bale/bench", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt }) });
      const data = await r.json();
      if (!r.ok) setError(data.message);
      else {
        setResults(data.results);
        props.onSaved?.();
      }
    } catch {
      setError("ارتباط برقرار نشد.");
    }
    setBusy(false);
  }

  return (
    <div className="grid min-w-0 gap-4">
      <div className="grid gap-2 text-sm leading-7 sm:grid-cols-3">
        {[
          ["جواب مرتب", "به‌جای جمله، جواب را در قالب JSON بخواهید (یک قالب استاندارد داده با بخش‌های ثابت) تا برنامه ربات بتواند آن را بخواند."],
          ["دادن اطلاعات پس‌زمینه", "ساعت و تاریخ الان همراه هر پیام فرستاده می‌شود؛ دستور شما باید بگوید «فردا» و «پس‌فردا» را از روی آن حساب کند."],
          ["سؤال به‌جای حدس", "وقتی پیام ناقص است (مثل «ساعت ۳»)، ربات خوب سؤال می‌پرسد، نه اینکه حدس بزند."],
        ].map(([t, d]) => (
          <div key={t} className="rounded-xl bg-surface-2/60 p-3">
            <p className="font-semibold">{t}</p>
            <p className="mt-1 text-xs leading-6 text-muted">{d}</p>
          </div>
        ))}
      </div>

      <Code label="هر پیام این‌طور به هوش مصنوعی می‌رسد (همراه با دستور شما)">{`${props.context}\nپیام کاربر: پس‌فردا ساعت ۱۰ جلسه HSE رو یادم بنداز`}</Code>

      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <label htmlFor="bale-prompt" className="text-sm font-semibold">
            دستورالعمل ربات شما (پرامپت)
          </label>
          <button type="button" className="text-xs text-muted underline-offset-4 hover:text-foreground hover:underline" onClick={() => setPrompt(props.defaultPrompt)}>
            برگشت به دستور اولیه
          </button>
        </div>
        <textarea
          id="bale-prompt"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          rows={14}
          dir="auto"
          className="w-full resize-y rounded-xl border border-border bg-surface-2 p-3 text-sm leading-7 text-foreground outline-none focus:border-accent focus:ring-2 focus:ring-accent/30"
        />
      </div>
      {error && <Alert>{error}</Alert>}
      <Button onClick={run} disabled={busy || !props.open || prompt.trim().length < 20}>
        {busy ? `در حال اجرای ${fa(props.tests.length)} پیام آزمایشی…` : `ذخیره و اجرا روی ${fa(props.tests.length)} پیام آزمایشی`}
      </Button>
      {!props.open && <p className="text-center text-xs text-muted">کارگاه فعلاً بسته است.</p>}

      {results && (
        <div className="grid min-w-0 gap-2">
          <div className="flex items-center justify-between rounded-xl bg-surface-2/70 px-4 py-3">
            <span className="text-sm">خودآزمایی (نمره رقابتی نیست)</span>
            <span className={`text-xl font-bold tabular-nums ${passed === results.length ? "text-ok" : passed >= results.length * 0.7 ? "text-amber-300" : "text-accent-text"}`}>
              {fa(passed)} از {fa(results.length)}
            </span>
          </div>
          {results.map((r) => (
            <details key={r.id} className={`min-w-0 rounded-xl border p-3 ${r.pass ? "border-ok/40" : "border-accent/50"}`}>
              <summary className="flex cursor-pointer list-none items-start gap-2 text-sm">
                <span className={r.pass ? "text-ok" : "text-accent-text"}>{r.pass ? "✓" : "✗"}</span>
                <span className="min-w-0 flex-1">
                  <span className="font-medium">«{r.text}»</span>
                  <span className="mt-0.5 block text-xs leading-6 text-muted">
                    {r.why}
                    {r.dueFa ? ` · زمان: ${r.dueFa}` : ""}
                  </span>
                </span>
              </summary>
              <p className="mt-2 text-xs leading-6">
                <b>انتظار:</b> {r.explain}
              </p>
              {r.parsed && (
                <pre dir="ltr" className="mt-2 overflow-x-auto rounded-lg bg-surface-2 p-2 text-left text-[11px] leading-5">
                  {JSON.stringify(r.parsed, null, 1)}
                </pre>
              )}
              {r.error && <p className="mt-2 text-xs text-danger">{r.error}</p>}
            </details>
          ))}
        </div>
      )}
    </div>
  );
}
