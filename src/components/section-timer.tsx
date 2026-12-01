"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

type State = { enabled: boolean; endsAt: string | null };

const fa = (n: number) => n.toLocaleString("fa-IR", { minimumIntegerDigits: 2 });

/** Shows whether the section is closed, and a live countdown when the instructor set a time limit. */
export function SectionTimer({ state }: { state: State }) {
  const router = useRouter();
  const end = state.endsAt ? new Date(state.endsAt).getTime() : null;
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    // Pick up instructor changes (start/extend/close) without a manual reload.
    const r = setInterval(() => router.refresh(), 20_000);
    return () => {
      clearInterval(t);
      clearInterval(r);
    };
  }, [router]);

  useEffect(() => {
    if (end && end <= now && end > now - 1500) router.refresh();
  }, [end, now, router]);

  if (!state.enabled)
    return (
      <div className="mb-5 rounded-xl border border-border bg-surface-2 px-4 py-3 text-sm">
        این بخش هنوز شروع نشده یا مدرس آن را بسته است. با اعلام مدرس شروع کنید.
      </div>
    );
  if (!end) return null;
  const left = Math.max(0, Math.floor((end - now) / 1000));
  if (left === 0)
    return (
      <div className="mb-5 rounded-xl border border-accent/50 bg-accent/10 px-4 py-3 text-sm font-semibold">
        ⏰ زمان این بخش تمام شد. نمره‌های ثبت‌شده محفوظ است.
      </div>
    );
  const h = Math.floor(left / 3600);
  const m = Math.floor((left % 3600) / 60);
  const s = left % 60;
  const urgent = left <= 120;
  return (
    <div
      className={`sticky top-2 z-30 mb-5 flex items-center justify-between rounded-xl border px-4 py-3 text-sm backdrop-blur ${urgent ? "border-accent bg-accent/20" : "border-border bg-surface/90"}`}
    >
      <span>⏱️ زمان باقی‌مانده</span>
      <span dir="ltr" className={`text-xl font-bold tabular-nums ${urgent ? "text-accent-text" : ""}`}>
        {h > 0 ? `${fa(h)}:` : ""}
        {fa(m)}:{fa(s)}
      </span>
    </div>
  );
}
