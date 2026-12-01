import Link from "next/link";
import type { ReactNode } from "react";

export function PageHeader({ title, back = "/", backLabel = "خانه", children }: { title: string; back?: string; backLabel?: string; children?: ReactNode }) {
  return (
    <header className="mb-6 flex items-center justify-between gap-3">
      <div className="min-w-0">
        <Link href={back} className="inline-flex items-center gap-1 text-sm text-muted transition hover:text-foreground">
          <span aria-hidden>→</span> {backLabel}
        </Link>
        <h1 className="mt-1 text-xl font-bold leading-snug sm:text-2xl">{title}</h1>
      </div>
      {children}
    </header>
  );
}

export const faNum = (n: number) => n.toLocaleString("fa-IR");

export function scoreTone(score: number) {
  if (score >= 75) return "text-ok";
  if (score >= 50) return "text-amber-300";
  return "text-accent-text";
}
