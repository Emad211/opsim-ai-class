"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Preset = { id: string; label: string; tier: string; price: string; ids: Record<string, string | undefined> };
type Task = { id: string; label: string; kind: "chat" | "image" | "audio"; desc: string; choice: { provider: string; model: string } };
type Provider = { id: string; name: string; image: string; note: string; baseUrl: string; keySource: string; keyHint: string; spent: number; budget: number };
type UsageRow = { provider: string; model: string; task: string; calls: number; cost: number };
const usd = (n: number) => `$${n.toFixed(n < 1 ? 4 : 2)}`;

const input = "h-10 w-full rounded-xl border border-border bg-surface-2 px-3 text-sm text-foreground outline-none focus:border-accent";
const btn = "rounded-xl border border-border bg-surface-2 px-3 py-2 text-sm transition hover:border-accent/60 disabled:opacity-50";

async function call(body: unknown) {
  const res = await fetch("/api/admin/settings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || "خطا");
  return data;
}

export function AIPanel({
  tasks,
  providers,
  visionPresets,
  imagePresets,
  audioPresets,
  usage,
}: {
  tasks: Task[];
  providers: Provider[];
  visionPresets: Preset[];
  imagePresets: Preset[];
  audioPresets: Preset[];
  usage: UsageRow[];
}) {
  const total = usage.reduce((t, u) => t + u.cost, 0);
  return (
    <div className="grid gap-6">
      <section className="rounded-2xl border border-border bg-surface/90 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold">هزینه تا الان</h2>
          <span className="text-2xl font-bold tabular-nums" dir="ltr">
            {usd(total)}
          </span>
        </div>
        {usage.length > 0 && (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[520px] text-xs">
              <thead className="text-muted">
                <tr>
                  <th className="p-2 text-right font-medium">پروایدر</th>
                  <th className="p-2 text-right font-medium">مدل</th>
                  <th className="p-2 text-right font-medium">کار</th>
                  <th className="p-2 text-right font-medium">تعداد</th>
                  <th className="p-2 text-right font-medium">هزینه</th>
                </tr>
              </thead>
              <tbody>
                {usage.map((u) => (
                  <tr key={`${u.provider}-${u.model}-${u.task}`} className="border-t border-border">
                    <td className="p-2">{u.provider}</td>
                    <td className="p-2" dir="ltr">
                      {u.model}
                    </td>
                    <td className="p-2">{tasks.find((t) => t.id === u.task)?.label ?? u.task}</td>
                    <td className="p-2 tabular-nums">{u.calls.toLocaleString("fa-IR")}</td>
                    <td className="p-2 tabular-nums" dir="ltr">
                      {usd(u.cost)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section>
        <h2 className="mb-1 text-lg font-bold">مدل هر بخش</h2>
        <p className="mb-3 text-sm leading-7 text-muted">
          برای هر کار سایت جدا پروایدر و مدل انتخاب کنید. «ارزان/سریع» برای کلاس شلوغ مناسب‌تر است و «قوی» دقت بیشتری دارد.
          قبل از کلاس دکمه «تست» را بزنید.
        </p>
        <div className="grid gap-3">
          {tasks.map((t) => (
            <TaskRow key={t.id} task={t} providers={providers} presets={t.kind === "image" ? imagePresets : t.kind === "audio" ? audioPresets : visionPresets} />
          ))}
        </div>
      </section>
      <section>
        <h2 className="mb-1 text-lg font-bold">پروایدرها و کلیدها</h2>
        <p className="mb-3 text-sm leading-7 text-muted">
          کلید هر پروایدر را اینجا وارد کنید (فقط ذخیره می‌شود و دوباره نمایش داده نمی‌شود). کلیدی که از قبل در ورسل تنظیم شده
          با برچسب «ورسل» دیده می‌شود.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {providers.map((p) => (
            <ProviderCard key={p.id} p={p} />
          ))}
        </div>
      </section>
    </div>
  );
}

function TaskRow({ task, providers, presets }: { task: Task; providers: Provider[]; presets: Preset[] }) {
  const router = useRouter();
  const [provider, setProvider] = useState(task.choice.provider);
  const [model, setModel] = useState(task.choice.model);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const usable = providers.filter((p) => task.kind === "chat" || p.image !== "none");
  const options = presets.map((p) => ({ ...p, model: p.ids[provider] })).filter((p) => p.model);
  const isPreset = options.some((o) => o.model === model);
  const dirty = provider !== task.choice.provider || model !== task.choice.model;
  const keyMissing = providers.find((p) => p.id === provider)?.keySource === "none";

  const pickProvider = (id: string) => {
    setProvider(id);
    // Keep the same model family when it exists under the new provider.
    const same = presets.find((p) => p.ids[provider] === model)?.ids[id];
    const first = presets.find((p) => p.ids[id])?.ids[id];
    setModel(same || first || model);
    setMsg(null);
  };

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "خطا" });
    }
    setBusy(false);
  };

  return (
    <div className="rounded-2xl border border-border bg-surface/90 p-4">
      <div className="mb-3">
        <p className="font-semibold">
          {task.label} <span className="text-xs font-normal text-muted">({task.kind === "image" ? "ساخت تصویر" : task.kind === "audio" ? "صوت" : "متن/تصویر"})</span>
        </p>
        <p className="mt-1 text-xs text-muted">{task.desc}</p>
      </div>
      <div className="grid gap-2 sm:grid-cols-[1fr_1.4fr]">
        <select value={provider} onChange={(e) => pickProvider(e.target.value)} className={input}>
          {usable.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
              {p.keySource === "none" ? " (بدون کلید)" : ""}
            </option>
          ))}
        </select>
        <select value={isPreset ? model : "__custom"} onChange={(e) => e.target.value !== "__custom" && setModel(e.target.value)} className={input}>
          {options.map((o) => (
            <option key={o.id} value={o.model}>
              {o.label} · {o.tier} · {o.price}
            </option>
          ))}
          <option value="__custom">مدل دلخواه…</option>
        </select>
      </div>
      <input dir="ltr" value={model} onChange={(e) => setModel(e.target.value)} className={`${input} mt-2 text-left`} placeholder="model id" />
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          disabled={busy || !dirty}
          className={`${btn} !border-accent/60`}
          onClick={() =>
            run(async () => {
              await call({ action: "task", task: task.id, provider, model });
              setMsg({ ok: true, text: "ذخیره شد." });
              router.refresh();
            })
          }
        >
          ذخیره
        </button>
        <button
          disabled={busy}
          className={btn}
          onClick={() =>
            run(async () => {
              const r = await call({ action: "test", task: task.id, provider, model });
              setMsg({ ok: r.ok, text: `${r.ok ? "✓" : "✗"} ${r.message}${r.ms ? ` (${(r.ms / 1000).toFixed(1)} ثانیه)` : ""}` });
            })
          }
        >
          {busy ? "…" : "تست"}
        </button>
        {keyMissing && <span className="text-xs text-accent-text">کلید این پروایدر تنظیم نشده است.</span>}
        {msg && <span className={`text-xs ${msg.ok ? "text-ok" : "text-danger"}`}>{msg.text}</span>}
      </div>
    </div>
  );
}

function ProviderCard({ p }: { p: Provider }) {
  const router = useRouter();
  const [key, setKey] = useState("");
  const [base, setBase] = useState(p.baseUrl);
  const [budget, setBudget] = useState(p.budget);
  const [msg, setMsg] = useState("");
  const save = async (body: Record<string, unknown>) => {
    try {
      await call({ action: "provider", provider: p.id, ...body });
      setMsg("ذخیره شد.");
      setKey("");
      router.refresh();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "خطا");
    }
  };
  return (
    <div className="rounded-2xl border border-border bg-surface/90 p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="font-semibold">{p.name}</p>
        <span
          className={`rounded-full px-2 py-0.5 text-xs ${p.keySource === "none" ? "bg-accent/15 text-accent-text" : "bg-ok/15 text-ok"}`}
        >
          {p.keySource === "none" ? "بدون کلید" : `کلید ${p.keySource === "env" ? "ورسل" : "پنل"} ···${p.keyHint}`}
        </span>
      </div>
      <p className="mt-1 text-xs text-muted">
        {p.image === "none" ? "فقط متن/تصویر ورودی" : "متن + ساخت تصویر"} · مصرف: <span dir="ltr">{usd(p.spent)}</span>
        {p.budget > 0 && (
          <>
            {" "}
            از سقف <span dir="ltr">${p.budget}</span>
          </>
        )}
      </p>
      {p.budget > 0 && (
        <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-surface-2">
          <span
            className={`block h-full rounded-full ${p.spent / p.budget > 0.8 ? "bg-accent" : "bg-ok"}`}
            style={{ width: `${Math.min(100, (p.spent / p.budget) * 100)}%` }}
          />
        </span>
      )}
      {p.note && <p className="mt-1 text-xs text-amber-300">{p.note}</p>}
      <input dir="ltr" value={base} onChange={(e) => setBase(e.target.value)} className={`${input} mt-3 text-left`} placeholder="https://…/v1" />
      <input
        dir="ltr"
        type="password"
        autoComplete="off"
        value={key}
        onChange={(e) => setKey(e.target.value)}
        className={`${input} mt-2 text-left`}
        placeholder="API key جدید"
      />
      <label className="mt-2 flex items-center gap-2 text-xs text-muted">
        سقف هزینه ($، ۰ = بدون سقف)
        <input
          type="number"
          min={0}
          step={0.5}
          value={budget}
          onChange={(e) => setBudget(Number(e.target.value))}
          className="h-9 w-24 rounded-xl border border-border bg-surface-2 px-2 text-center text-sm text-foreground"
        />
      </label>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button className={btn} onClick={() => save({ baseUrl: base, budget, ...(key ? { key } : {}) })}>
          ذخیره
        </button>
        {p.keySource === "panel" && (
          <button className={btn} onClick={() => save({ key: "" })}>
            حذف کلید پنل
          </button>
        )}
        {msg && <span className="text-xs text-muted">{msg}</span>}
      </div>
    </div>
  );
}
