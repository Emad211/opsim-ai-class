"use client";

import { useEffect, useRef, useState } from "react";

type Person = { id: number; name: string; unit: string | null; total: number; image: number; extract: number; images: number };
type Tab = "people" | "image" | "extract" | "units";
const TABS: [Tab, string][] = [["people", "کل"], ["image", "پرامپت تصویر"], ["extract", "استخراج سند"], ["units", "واحدها"]];
const METRIC = { people: "total", image: "image", extract: "extract" } as const;
const MAX = { people: 200, image: 1000, extract: 100 } as const;
type Unit = { unit: string; players: number; avg: number; total: number };
type Data = { people: Person[]; units: Unit[] };

const fa = (n: number) => n.toLocaleString("fa-IR");
const medal = (i: number) => ["🥇", "🥈", "🥉"][i] ?? fa(i + 1);

export function Board({ initial, myId }: { initial: Data; myId: number | null }) {
  const [data, setData] = useState(initial);
  const [tab, setTab] = useState<Tab>("people");

  const [changed, setChanged] = useState<Set<number>>(new Set());
  const [ago, setAgo] = useState(0);
  const lastOk = useRef(Date.now());
  const prev = useRef(new Map(initial.people.map((p) => [p.id, p.total])));

  // Live refresh: every 2 s while the page is visible, and at once when it comes back into view.
  // The server answers 304 when nothing changed, so polling stays cheap even with every phone open.
  useEffect(() => {
    let alive = true;
    let busy = false;
    const tick = async () => {
      if (busy || document.visibilityState !== "visible") return;
      busy = true;
      try {
        const res = await fetch("/api/leaderboard", { cache: "no-cache" });
        if (res.ok && alive) {
          const next: Data = await res.json();
          lastOk.current = Date.now();
          const moved = new Set<number>();
          for (const p of next.people) if ((prev.current.get(p.id) ?? 0) !== p.total) moved.add(p.id);
          prev.current = new Map(next.people.map((p) => [p.id, p.total]));
          setData(next);
          if (moved.size) {
            setChanged(moved);
            setTimeout(() => alive && setChanged(new Set()), 2500);
          }
        }
      } catch {}
      busy = false;
    };
    const t = setInterval(tick, 2000);
    const clock = setInterval(() => setAgo(Math.round((Date.now() - lastOk.current) / 1000)), 1000);
    const onShow = () => document.visibilityState === "visible" && tick();
    document.addEventListener("visibilitychange", onShow);
    window.addEventListener("focus", onShow);
    return () => {
      alive = false;
      clearInterval(t);
      clearInterval(clock);
      document.removeEventListener("visibilitychange", onShow);
      window.removeEventListener("focus", onShow);
    };
  }, []);

  const metric = tab === "units" ? "total" : METRIC[tab];
  const people = [...data.people].filter((p) => p[metric] > 0).sort((a, b) => b[metric] - a[metric]);
  const me = myId ? people.findIndex((p) => p.id === myId) : -1;

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="inline-flex flex-wrap rounded-xl border border-border bg-surface-2 p-1 text-sm">
          {TABS.map(([t, label]) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`rounded-lg px-3 py-1.5 transition ${tab === t ? "bg-accent text-white" : "text-muted hover:text-foreground"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="flex items-center gap-2 text-xs text-muted">
          <span className={`h-2 w-2 rounded-full ${ago > 15 ? "bg-amber-400" : "animate-pulse bg-ok"}`} />
          {ago > 15 ? "در حال اتصال دوباره…" : "زنده"}
        </span>
      </div>

      {tab !== "units" && me >= 0 && (
        <p className="mb-3 rounded-xl border border-accent/40 bg-accent/10 px-4 py-2 text-sm">
          رتبه شما: <b>{fa(me + 1)}</b> با <b>{fa(people[me][metric])}</b> از {fa(MAX[tab])} امتیاز
        </p>
      )}

      <div className="overflow-hidden rounded-2xl border border-border">
        {tab !== "units" ? (
          people.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted">هنوز کسی امتیاز نگرفته؛ اولین نفر باشید!</p>
          ) : (
            <ol>
              {people.map((p, i) => (
                <li
                  key={p.id}
                  className={`flex items-center gap-3 border-t border-border px-4 py-3 transition-colors duration-700 first:border-t-0 ${changed.has(p.id) ? "bg-ok/20" : p.id === myId ? "bg-accent/10" : i < 3 ? "bg-surface-2/60" : ""}`}
                >
                  <span className="w-8 shrink-0 text-center text-lg tabular-nums">{medal(i)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{p.name}</span>
                    <span className="block truncate text-xs text-muted">
                      {p.unit || "—"} · تصویر {fa(p.image)} · استخراج {fa(p.extract)}
                    </span>
                  </span>
                  <span className={`text-xl font-bold tabular-nums transition-transform duration-500 ${changed.has(p.id) ? "scale-125 text-ok" : ""}`}>{fa(p[metric])}</span>
                </li>
              ))}
            </ol>
          )
        ) : data.units.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted">هنوز امتیازی ثبت نشده است.</p>
        ) : (
          <ol>
            {data.units.map((u, i) => (
              <li key={u.unit} className={`flex items-center gap-3 border-t border-border px-4 py-3 first:border-t-0 ${i < 3 ? "bg-surface-2/60" : ""}`}>
                <span className="w-8 shrink-0 text-center text-lg">{medal(i)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{u.unit}</span>
                  <span className="block text-xs text-muted">
                    {fa(u.players)} شرکت‌کننده · مجموع {fa(u.total)}
                  </span>
                </span>
                <span className="text-left">
                  <span className="block text-xl font-bold tabular-nums">{fa(u.avg)}</span>
                  <span className="block text-xs text-muted">میانگین</span>
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>
      {tab === "units" && (
        <p className="mt-3 text-xs leading-6 text-muted">
          رتبه واحدها بر اساس میانگین امتیاز شرکت‌کننده‌های هر واحد است تا واحدهای کوچک و بزرگ منصفانه مقایسه شوند.
        </p>
      )}
    </div>
  );
}
