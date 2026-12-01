import Image from "next/image";
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";

export function Shell({ children }: { children: ReactNode }) {
  return <main className="mx-auto w-full max-w-md flex-1 px-4 py-8 sm:py-14">{children}</main>;
}

export function Logo({ size = 64 }: { size?: number }) {
  return (
    <span
      className="inline-grid shrink-0 place-items-center rounded-2xl bg-white shadow-lg shadow-black/30"
      style={{ width: size, height: size }}
    >
      <Image src="/opsim-logo.png" alt="اپال پارسیان سنگان" width={133} height={191} style={{ height: size * 0.78, width: "auto" }} priority />
    </span>
  );
}

export function Brand() {
  return (
    <div className="mb-8 text-center">
      <div className="mb-4 flex justify-center">
        <Logo size={76} />
      </div>
      <p className="text-sm text-muted">شرکت اپال پارسیان سنگان</p>
      <h1 className="mt-1 text-xl font-bold leading-relaxed sm:text-2xl">دوره کاربرد هوش مصنوعی در سازمان</h1>
    </div>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-2xl border border-border bg-surface/90 p-5 shadow-xl shadow-black/30 sm:p-6 ${className}`}>
      {children}
    </div>
  );
}

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" }) {
  const base =
    "inline-flex h-12 w-full items-center justify-center rounded-xl px-4 text-base font-semibold transition active:scale-[.98] disabled:opacity-50 disabled:pointer-events-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";
  const look =
    variant === "primary"
      ? "bg-accent text-white hover:bg-accent-strong"
      : "border border-border bg-surface-2 text-foreground hover:border-accent/60";
  return <button className={`${base} ${look} ${className}`} {...props} />;
}

export function Field({
  label,
  hint,
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      <input
        className={`h-12 w-full rounded-xl border border-border bg-surface-2 px-4 text-base text-foreground placeholder:text-muted/60 outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/30 ${className}`}
        {...props}
      />
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export function Alert({ children, tone = "danger" }: { children: ReactNode; tone?: "danger" | "info" }) {
  const c = tone === "danger" ? "border-danger/40 bg-danger/10 text-danger" : "border-border bg-surface-2 text-foreground";
  return (
    <div role="alert" className={`rounded-xl border px-4 py-3 text-sm leading-7 ${c}`}>
      {children}
    </div>
  );
}
