import type { ReactNode } from "react";

/** One numbered step of the pipeline, drawn as a vertical timeline. */
export function Station({ n, title, lead, children, done }: { n: number; title: string; lead?: ReactNode; children: ReactNode; done?: boolean }) {
  return (
    <section className="relative min-w-0 pr-11 sm:pr-14">
      <span
        className={`absolute right-0 top-0 grid h-9 w-9 place-items-center rounded-full border-2 text-sm font-bold sm:h-10 sm:w-10 ${done ? "border-ok bg-ok/15 text-ok" : "border-accent bg-accent/15 text-accent-text"}`}
        aria-hidden
      >
        {done ? "✓" : n.toLocaleString("fa-IR")}
      </span>
      <span className="absolute bottom-[-1.5rem] right-[17px] top-10 w-0.5 bg-border sm:right-[19px] sm:top-11" aria-hidden />
      <h2 className="pt-1 text-lg font-bold sm:text-xl">{title}</h2>
      {lead && <div className="mt-2 text-sm leading-7 text-muted">{lead}</div>}
      <div className="mt-4 min-w-0">{children}</div>
    </section>
  );
}

export function Code({ children, label }: { children: string; label?: string }) {
  return (
    <div className="min-w-0 overflow-hidden rounded-xl border border-border bg-[#0d0c0c]">
      {label && <div className="border-b border-border px-3 py-1.5 text-xs text-muted">{label}</div>}
      <pre dir="ltr" className="overflow-x-auto p-3 text-left text-[12px] leading-6 text-[#e8e2e2]">
        <code>{children}</code>
      </pre>
    </div>
  );
}
