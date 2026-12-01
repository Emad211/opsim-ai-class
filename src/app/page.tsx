import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { Card, Logo } from "@/components/ui";
import { LogoutButton } from "@/components/logout-button";

const SECTIONS: { title: string; desc: string; icon: string; href?: string }[] = [
  { title: "مسابقه پرامپت تصویر", desc: "۱۰ تصویر می‌بینید؛ برای هر کدام دستوری (پرامپت) بنویسید که هوش مصنوعی با آن همان تصویر را بسازد. داور هوش مصنوعی نمره می‌دهد.", icon: "🎨", href: "/challenge" },
  { title: "مسابقه استخراج از سند", desc: "دستوری بنویسید که هوش مصنوعی اطلاعات پروانه‌های معدن را از روی عکسشان بخواند و در جدول اکسل بنویسد.", icon: "📄", href: "/extract" },
  { title: "کارگاه دستیار صورت‌جلسه", desc: "از روی صدای ضبط‌شده یک جلسه، قدم‌به‌قدم صورت‌جلسه رسمی و فهرست کارها (چه کسی، تا کی) بسازید.", icon: "🎙️", href: "/learn/meeting" },
  { title: "کارگاه ربات یادآور بله", desc: "یک ربات در پیام‌رسان بله بسازید که کارهایتان را با زبان خودمانی و تاریخ شمسی بفهمد و سر وقت یادآوری کند.", icon: "🤖", href: "/learn/bale" },
  { title: "پرسشنامه", desc: "چند سؤال کوتاه درباره کار شما و این دوره", icon: "📋", href: "/survey" },
  { title: "جدول امتیازات", desc: "رتبه زنده شرکت‌کننده‌ها و واحدها", icon: "🏆", href: "/leaderboard" },
  { title: "آموزش‌ها", desc: "راهنمای ساده: پرامپت چیست و چطور خوب بنویسیم، پرامپت‌ساز، و حفظ امنیت اطلاعات", icon: "📚", href: "/learn" },
];

export default async function Home() {
  await connection();
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:py-10">
      <header className="mb-8 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Logo size={52} />
          <div className="min-w-0">
            <p className="text-sm text-muted">کاربرد هوش مصنوعی در سازمان</p>
            <h1 className="mt-1 truncate text-xl font-bold sm:text-2xl">
              سلام {user.name} 👋
            </h1>
            {user.unit && (
              <p className="mt-1 truncate text-sm text-muted">{user.unit}</p>
            )}
          </div>
        </div>
        <LogoutButton />
      </header>

      <p className="mb-5 rounded-2xl border border-accent/30 bg-accent/5 p-4 text-sm leading-7">
        💡 <b>پرامپت</b> یعنی همان دستور یا سؤالی که برای هوش مصنوعی می‌نویسید. در این دوره یاد می‌گیریم چطور دستور خوب بنویسیم تا جواب دقیق و
        به‌دردبخور بگیریم.
      </p>

      <div className="grid gap-4 sm:grid-cols-3">
        {SECTIONS.map((s, i) => {
          const wide = i === SECTIONS.length - 1 && SECTIONS.length % 3 === 1 ? "sm:col-span-3" : "";
          const body = (
            <Card className={`relative h-full transition ${s.href ? "hover:border-accent/60" : "opacity-70"}`}>
              <span
                className={`absolute left-4 top-4 rounded-full px-2.5 py-0.5 text-xs ${s.href ? "bg-ok/15 text-ok" : "bg-accent/15 text-accent-text"}`}
              >
                {s.href ? "فعال" : "به‌زودی"}
              </span>
              <h2 className="flex items-center gap-2 pl-14 text-lg font-bold sm:block sm:pl-0">
                <span className="text-2xl sm:block" aria-hidden>
                  {s.icon}
                </span>
                <span className="sm:mt-2 sm:block">{s.title}</span>
              </h2>
              <p className="mt-2 text-sm leading-7 text-muted">{s.desc}</p>
            </Card>
          );
          return s.href ? (
            <Link key={s.title} href={s.href} className={`block ${wide}`}>
              {body}
            </Link>
          ) : (
            <div key={s.title} className={wide}>{body}</div>
          );
        })}
      </div>
    </main>
  );
}

// Per-user page: render on every request.
export const instant = false;
