"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

type State = { enabled: boolean; endsAt: string | null };
type Limits = Record<string, number>;

const fa = (n: number) => n.toLocaleString("fa-IR");

async function call(body: unknown) {
  const res = await fetch("/api/admin/settings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || "خطا");
  return data;
}

function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

const btn = "rounded-xl border border-border bg-surface-2 px-3 py-2 text-sm transition hover:border-accent/60 disabled:opacity-50";

export function SectionControl({ id, title, state, attempts, unit }: { id: string; title: string; state: State; attempts: number; unit: string }) {
  const router = useRouter();
  const now = useNow();
  const [minutes, setMinutes] = useState(30);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const end = state.endsAt ? new Date(state.endsAt).getTime() : null;
  const left = end ? Math.max(0, Math.floor((end - now) / 1000)) : null;
  const open = state.enabled && (left === null || left > 0);

  const act = async (op: string, extra: Record<string, unknown> = {}) => {
    setBusy(true);
    setError("");
    try {
      await call({ action: "section", section: id, op, ...extra });
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا");
    }
    setBusy(false);
  };

  return (
    <div className="rounded-2xl border border-border bg-surface/90 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-semibold">{title}</p>
          <p className="mt-1 text-sm text-muted">
            <span className={open ? "text-ok" : "text-accent-text"}>{open ? "● باز" : "● بسته"}</span>
            {left !== null && state.enabled && (
              <span className="mr-2 tabular-nums" dir="ltr">
                {left > 0 ? `⏱ ${String(Math.floor(left / 60)).padStart(2, "0")}:${String(left % 60).padStart(2, "0")}` : "⏰ زمان تمام"}
              </span>
            )}
            <span className="mr-2">· {fa(attempts)} {unit}</span>
          </p>
        </div>
        <button
          disabled={busy}
          onClick={() => act(state.enabled ? "disable" : "enable")}
          className={`rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-50 ${state.enabled ? "border border-border bg-surface-2" : "bg-accent text-white"}`}
        >
          {state.enabled ? "بستن بخش" : "باز کردن (بدون زمان)"}
        </button>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2 text-sm">
          زمان:
          <input
            type="number"
            min={1}
            max={600}
            value={minutes}
            onChange={(e) => setMinutes(Number(e.target.value))}
            className="h-10 w-20 rounded-xl border border-border bg-surface-2 px-2 text-center"
          />
          دقیقه
        </label>
        <button disabled={busy} onClick={() => act("start", { minutes })} className={`${btn} !border-accent/60`}>
          ▶ شروع با زمان
        </button>
        <button disabled={busy || !end} onClick={() => act("add", { minutes: 5 })} className={btn}>
          ۵+ دقیقه
        </button>
        <button disabled={busy || !end} onClick={() => act("add", { minutes: -5 })} className={btn}>
          ۵− دقیقه
        </button>
        <button disabled={busy || !end} onClick={() => act("clearTimer")} className={btn}>
          حذف زمان
        </button>
      </div>
      {error && <p className="mt-2 text-sm text-danger">{error}</p>}
    </div>
  );
}

export function LimitsForm({ limits, labels }: { limits: Limits; labels: Record<string, [number, number, string]> }) {
  const router = useRouter();
  const [vals, setVals] = useState(limits);
  const [msg, setMsg] = useState("");
  return (
    <form
      className="rounded-2xl border border-border bg-surface/90 p-4"
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          await call({ action: "limits", limits: vals });
          setMsg("ذخیره شد.");
          router.refresh();
        } catch (er) {
          setMsg(er instanceof Error ? er.message : "خطا");
        }
      }}
    >
      <p className="mb-3 font-semibold">محدودیت‌ها و قوانین</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {Object.entries(labels).map(([k, [min, max, label]]) => (
          <label key={k} className="flex items-center justify-between gap-3 text-sm">
            <span className="text-muted">{label}</span>
            <input
              type="number"
              min={min}
              max={max}
              value={vals[k]}
              onChange={(e) => setVals((v) => ({ ...v, [k]: Number(e.target.value) }))}
              className="h-10 w-20 shrink-0 rounded-xl border border-border bg-surface-2 px-2 text-center"
            />
          </label>
        ))}
      </div>
      <div className="mt-3 flex items-center gap-3">
        <button className={`${btn} !border-accent/60`}>ذخیره</button>
        {msg && <span className="text-sm text-muted">{msg}</span>}
      </div>
    </form>
  );
}

export function ColumnsForm({ all, enabled }: { all: { key: string; label: string }[]; enabled: string[] }) {
  const router = useRouter();
  const [sel, setSel] = useState(enabled);
  const [msg, setMsg] = useState("");
  return (
    <div className="rounded-2xl border border-border bg-surface/90 p-4">
      <p className="font-semibold">ستون‌های نمره‌دار مسابقه استخراج</p>
      <p className="mt-1 text-xs text-muted">ستون‌هایی که از سند خواسته می‌شود و دقتشان نمره می‌گیرد.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {all.map((c) => {
          const on = sel.includes(c.key);
          return (
            <button
              key={c.key}
              type="button"
              onClick={() => setSel((s) => (on ? s.filter((k) => k !== c.key) : [...s, c.key]))}
              className={`rounded-full border px-3 py-1.5 text-sm ${on ? "border-accent bg-accent/15" : "border-border text-muted"}`}
            >
              {on ? "✓ " : ""}
              {c.label}
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex items-center gap-3">
        <button
          className={`${btn} !border-accent/60`}
          onClick={async () => {
            try {
              await call({ action: "columns", columns: sel });
              setMsg("ذخیره شد.");
              router.refresh();
            } catch (e) {
              setMsg(e instanceof Error ? e.message : "خطا");
            }
          }}
        >
          ذخیره
        </button>
        {msg && <span className="text-sm text-muted">{msg}</span>}
      </div>
    </div>
  );
}
