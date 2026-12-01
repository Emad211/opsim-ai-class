import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { summarize, userAttempts } from "@/lib/challenge";
import { getLimits, getSection, sectionOpen } from "@/lib/settings";
import { SectionTimer } from "@/components/section-timer";
import { getChallengeImages } from "@/lib/challenge-images";
import { Card } from "@/components/ui";
import { PageHeader, faNum, scoreTone } from "@/components/page-header";
import { PromptGuide } from "./prompt-guide";

export default async function ChallengePage() {
  await connection();
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const [section, limits, attempts, IMAGES] = await Promise.all([getSection("image"), getLimits(), userAttempts(user.id), getChallengeImages()]);
  const open = sectionOpen(section);
  const MAX_ATTEMPTS = limits.imageAttempts;
  const MAX_GENERATIONS = limits.imageGenerations;
  const { per, total, generations } = summarize(attempts);

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:py-8">
      <PageHeader title="مسابقه پرامپت تصویر">
        <Link
          href="/leaderboard"
          className="shrink-0 rounded-xl border border-border bg-surface-2 px-3 py-2 text-sm transition hover:border-accent/60"
        >
          🏆 جدول امتیازات
        </Link>
      </PageHeader>

      <Card className="mb-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm text-muted">امتیاز شما</p>
            <p className="mt-1 text-3xl font-bold tabular-nums">
              {faNum(total)} <span className="text-base font-normal text-muted">از {faNum(IMAGES.length * 100)}</span>
            </p>
          </div>
          <div className="text-sm leading-7 text-muted">
            <p>برای هر تصویر {faNum(MAX_ATTEMPTS)} فرصت دارید؛ بهترین نمره حساب می‌شود.</p>
            <p>
              ساخت تصویر با پرامپت خودتان: {faNum(Math.max(0, MAX_GENERATIONS - generations))} بار باقی‌مانده
            </p>
          </div>
        </div>
      </Card>

      <SectionTimer state={section} />

      <PromptGuide />

      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {IMAGES.map((img) => {
          const p = per.get(img.id);
          const done = p && p.used >= MAX_ATTEMPTS;
          return (
            <Link
              key={img.id}
              href={`/challenge/${img.id}`}
              className="group overflow-hidden rounded-2xl border border-border bg-surface transition hover:border-accent/60"
            >
              <div className="relative aspect-[4/3] bg-surface-2">
                <Image
                  src={img.src}
                  alt={img.title}
                  fill
                  sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 20vw"
                  className="object-cover transition group-hover:scale-105"
                />
                <span className="absolute right-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-xs text-white backdrop-blur">
                  {faNum(img.id)}
                </span>
                {p && (
                  <span className={`absolute left-2 top-2 rounded-full bg-black/70 px-2 py-0.5 text-sm font-bold tabular-nums ${scoreTone(p.best)}`}>
                    {faNum(p.best)}
                  </span>
                )}
              </div>
              <div className="p-3">
                <p className="line-clamp-2 text-sm font-semibold leading-6">{img.title}</p>
                <p className="mt-1 text-xs text-muted">
                  {img.level} · {done ? "تمام شد" : `${faNum(MAX_ATTEMPTS - (p?.used ?? 0))} فرصت`}
                </p>
              </div>
            </Link>
          );
        })}
      </div>
    </main>
  );
}

export const instant = false;
