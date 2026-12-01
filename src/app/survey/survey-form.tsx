"use client";

import { useState } from "react";
import { Alert, Button, Card } from "@/components/ui";

type Q = { id: number; kind: "text" | "long" | "single" | "multi" | "scale"; title: string; options: string[]; required: boolean };
type A = string | string[] | number | null;

const fa = (n: number) => n.toLocaleString("fa-IR");
const box =
  "w-full rounded-xl border border-border bg-surface-2 px-3 py-2.5 text-base text-foreground outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/30";

export function SurveyForm({ questions, initial, open, answered }: { questions: Q[]; initial: Record<number, A>; open: boolean; answered: boolean }) {
  const [ans, setAns] = useState<Record<number, A>>(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(answered ? { ok: true, text: "پاسخ‌های شما ثبت شده است؛ می‌توانید ویرایش کنید." } : null);
  const [bad, setBad] = useState<number | null>(null);
  const set = (id: number, v: A) => setAns((a) => ({ ...a, [id]: v }));

  if (!questions.length) return <Card>هنوز سؤالی تعریف نشده است.</Card>;

  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setMsg(null);
        setBad(null);
        try {
          const res = await fetch("/api/survey", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ answers: ans }) });
          const data = await res.json();
          if (res.ok) setMsg({ ok: true, text: "ممنون! پاسخ‌های شما ثبت شد." });
          else {
            setMsg({ ok: false, text: data.message });
            if (data.questionId) {
              setBad(data.questionId);
              document.getElementById(`q${data.questionId}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
            }
          }
        } catch {
          setMsg({ ok: false, text: "ارتباط برقرار نشد؛ دوباره بزنید." });
        }
        setBusy(false);
      }}
    >
      {questions.map((q, i) => (
        <Card key={q.id} className={bad === q.id ? "!border-accent" : ""}>
          <fieldset id={`q${q.id}`} disabled={!open} className="grid gap-3">
            <legend className="mb-3 font-semibold leading-7">
              {fa(i + 1)}. {q.title} {q.required && <span className="text-accent-text">*</span>}
            </legend>
            {q.kind === "text" && <input className={box} value={(ans[q.id] as string) ?? ""} onChange={(e) => set(q.id, e.target.value)} maxLength={300} />}
            {q.kind === "long" && (
              <textarea className={box} rows={4} value={(ans[q.id] as string) ?? ""} onChange={(e) => set(q.id, e.target.value)} maxLength={3000} />
            )}
            {q.kind === "single" &&
              q.options.map((o) => (
                <label key={o} className="flex cursor-pointer items-center gap-3 rounded-xl border border-border bg-surface-2 px-3 py-2.5">
                  <input type="radio" name={`q${q.id}`} checked={ans[q.id] === o} onChange={() => set(q.id, o)} className="accent-[var(--accent)]" />
                  {o}
                </label>
              ))}
            {q.kind === "multi" &&
              q.options.map((o) => {
                const cur = (ans[q.id] as string[]) ?? [];
                const on = cur.includes(o);
                return (
                  <label key={o} className="flex cursor-pointer items-center gap-3 rounded-xl border border-border bg-surface-2 px-3 py-2.5">
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={() => set(q.id, on ? cur.filter((x) => x !== o) : [...cur, o])}
                      className="accent-[var(--accent)]"
                    />
                    {o}
                  </label>
                );
              })}
            {q.kind === "scale" && (
              <div>
                <div className="grid grid-cols-5 gap-2">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => set(q.id, n)}
                      className={`h-12 rounded-xl border text-lg font-bold transition ${ans[q.id] === n ? "border-accent bg-accent text-white" : "border-border bg-surface-2"}`}
                    >
                      {fa(n)}
                    </button>
                  ))}
                </div>
                {q.options.length === 2 && (
                  <div className="mt-1 flex justify-between text-xs text-muted">
                    <span>{q.options[0]}</span>
                    <span>{q.options[1]}</span>
                  </div>
                )}
              </div>
            )}
          </fieldset>
        </Card>
      ))}
      {msg && <Alert tone={msg.ok ? "info" : "danger"}>{msg.text}</Alert>}
      {open ? (
        <Button type="submit" disabled={busy}>
          {busy ? "در حال ثبت…" : "ثبت پاسخ‌ها"}
        </Button>
      ) : (
        <p className="text-center text-sm text-muted">پرسشنامه فعلاً بسته است.</p>
      )}
    </form>
  );
}
