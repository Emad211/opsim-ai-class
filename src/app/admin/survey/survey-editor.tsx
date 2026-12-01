"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Q = { id: number; kind: string; title: string; options: string[]; required: boolean; active: boolean };
const box = "w-full rounded-xl border border-border bg-surface-2 px-3 py-2 text-sm text-foreground outline-none focus:border-accent";
const btn = "rounded-xl border border-border bg-surface-2 px-3 py-1.5 text-sm transition hover:border-accent/60 disabled:opacity-50";

async function call(body: unknown) {
  const res = await fetch("/api/admin/survey", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || "خطا");
}

export function SurveyEditor({ questions, kinds }: { questions: Q[]; kinds: Record<string, string> }) {
  const [editing, setEditing] = useState<number | "new" | null>(null);
  return (
    <section className="grid gap-2">
      <div className="mb-1 flex items-center justify-between">
        <h2 className="text-lg font-bold">سؤال‌ها</h2>
        <button className={`${btn} !border-accent/60`} onClick={() => setEditing("new")}>
          + سؤال جدید
        </button>
      </div>
      {editing === "new" && <QuestionForm kinds={kinds} onDone={() => setEditing(null)} />}
      {questions.map((q, i) =>
        editing === q.id ? (
          <QuestionForm key={q.id} q={q} kinds={kinds} onDone={() => setEditing(null)} />
        ) : (
          <Row key={q.id} q={q} i={i} last={i === questions.length - 1} kinds={kinds} onEdit={() => setEditing(q.id)} />
        ),
      )}
    </section>
  );
}

function Row({ q, i, last, kinds, onEdit }: { q: Q; i: number; last: boolean; kinds: Record<string, string>; onEdit: () => void }) {
  const router = useRouter();
  const act = async (body: Record<string, unknown>) => {
    await call(body);
    router.refresh();
  };
  return (
    <div className={`flex flex-col gap-2 rounded-xl border border-border bg-surface/90 p-3 sm:flex-row sm:items-center sm:justify-between ${q.active ? "" : "opacity-50"}`}>
      <div className="min-w-0 flex-1 text-sm">
        <span className="text-muted">{(i + 1).toLocaleString("fa-IR")}.</span> {q.title}
        <span className="mr-2 text-xs text-muted">
          ({kinds[q.kind]}
          {q.required ? "، اجباری" : ""}
          {q.active ? "" : "، غیرفعال"})
        </span>
      </div>
      <div className="flex justify-end gap-1">
        <button className={btn} disabled={i === 0} onClick={() => act({ action: "move", id: q.id, dir: "up" })} aria-label="بالا">
          ↑
        </button>
        <button className={btn} disabled={last} onClick={() => act({ action: "move", id: q.id, dir: "down" })} aria-label="پایین">
          ↓
        </button>
        <button className={btn} onClick={onEdit}>
          ویرایش
        </button>
        <button
          className={btn}
          onClick={() => confirm("این سؤال و همه پاسخ‌هایش حذف شود؟") && act({ action: "delete", id: q.id })}
        >
          حذف
        </button>
      </div>
    </div>
  );
}

function QuestionForm({ q, kinds, onDone }: { q?: Q; kinds: Record<string, string>; onDone: () => void }) {
  const router = useRouter();
  const [kind, setKind] = useState(q?.kind ?? "single");
  const [title, setTitle] = useState(q?.title ?? "");
  const [options, setOptions] = useState((q?.options ?? []).join("\n"));
  const [required, setRequired] = useState(q?.required ?? false);
  const [active, setActive] = useState(q?.active ?? true);
  const [error, setError] = useState("");
  const needsOptions = kind === "single" || kind === "multi";
  return (
    <form
      className="grid gap-2 rounded-xl border border-accent/50 bg-surface/90 p-3"
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          await call({ action: "save", id: q?.id, kind, title, options: options.split("\n"), required, active });
          router.refresh();
          onDone();
        } catch (er) {
          setError(er instanceof Error ? er.message : "خطا");
        }
      }}
    >
      <input className={box} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="متن سؤال" required />
      <select className={box} value={kind} onChange={(e) => setKind(e.target.value)}>
        {Object.entries(kinds).map(([k, l]) => (
          <option key={k} value={k}>
            {l}
          </option>
        ))}
      </select>
      {(needsOptions || kind === "scale") && (
        <textarea
          className={box}
          rows={needsOptions ? 5 : 2}
          value={options}
          onChange={(e) => setOptions(e.target.value)}
          placeholder={needsOptions ? "هر گزینه در یک خط" : "برچسب ۱ (مثلاً خیلی کم)\nبرچسب ۵ (مثلاً خیلی زیاد)"}
        />
      )}
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={required} onChange={(e) => setRequired(e.target.checked)} /> اجباری
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> فعال
        </label>
      </div>
      {error && <p className="text-sm text-danger">{error}</p>}
      <div className="flex gap-2">
        <button className={`${btn} !border-accent/60`}>ذخیره</button>
        <button type="button" className={btn} onClick={onDone}>
          انصراف
        </button>
      </div>
    </form>
  );
}
