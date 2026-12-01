import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { getSection, sectionOpen } from "@/lib/settings";
import { BENCH_NOW, DEFAULT_PROMPT, describeNow, listReminders, TESTS } from "@/lib/bale-lab";
import { PageHeader } from "@/components/page-header";
import { SectionTimer } from "@/components/section-timer";
import { Station } from "./station";
import { Architecture } from "./architecture";
import { BotSetup } from "./bot-setup";
import { PromptBench, type BenchRow } from "./prompt-bench";
import { Workbench } from "./workbench";
import { BuildReal } from "./build-real";

export default async function BaleLabPage() {
  await connection();
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const [section, last, reminders, sims] = await Promise.all([
    getSection("bale"),
    query<{ prompt: string; meta: { results?: BenchRow[] } }>(
      `SELECT prompt, meta FROM lab_runs WHERE participant_id = $1 AND lab = 'bale' AND step = 'prompt' ORDER BY created_at DESC LIMIT 1`,
      [user.id],
    ),
    listReminders(user.id),
    query<{ n: number }>(`SELECT count(*)::int AS n FROM lab_runs WHERE participant_id = $1 AND lab = 'bale' AND step = 'sim'`, [user.id]),
  ]);
  const open = sectionOpen(section);
  const saved = last[0];
  const passed = saved?.meta?.results?.filter((r) => r.pass).length ?? 0;

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:py-8">
      <PageHeader title="کارگاه ربات یادآور بله" />
      <SectionTimer state={section} />
      <p className="mb-8 max-w-3xl text-sm leading-8 text-muted">
        در این کارگاه قدم‌به‌قدم یک دستیار شخصی در پیام‌رسان بله می‌سازید که کارها را با زبان محاوره و تاریخ شمسی می‌فهمد و سر وقت یادآوری می‌کند. هر
        مرحله یک تکه از کار ربات است؛ در آخر، برنامه کامل ربات را با دستور (پرامپت) خودتان دانلود می‌کنید.
      </p>

      <div className="grid min-w-0 gap-12">
        <Station n={0} title="نقشه کلی: ربات از چه قطعه‌هایی ساخته می‌شود؟" done>
          <Architecture />
        </Station>

        <Station n={1} title="ساخت ربات در بله" lead="ربات شما یک حساب مخصوص در بله است که با یک «توکن» (رمز مخصوص ربات) کنترل می‌شود.">
          <BotSetup />
        </Station>

        <Station
          n={2}
          title="فهم پیام: دستورالعمل ربات (پرامپت)"
          done={saved !== undefined && passed === TESTS.length}
          lead={
            <>
              مهم‌ترین قطعه: دستوری (پرامپت) که جمله خودمانی را به اطلاعات مرتب (موضوع، تاریخ، ساعت، تکرار) تبدیل می‌کند. الگوی اولیه را بخوانید، روی {TESTS.length.toLocaleString("fa-IR")}{" "}
              پیام سخت آزمایش کنید و آن‌قدر بهترش کنید تا همه ✓ شوند. زمان آزمایش‌ها ثابت است: <b>{describeNow(BENCH_NOW).fa}</b>.
            </>
          }
        >
          <PromptBench
            initialPrompt={saved?.prompt ?? DEFAULT_PROMPT}
            defaultPrompt={DEFAULT_PROMPT}
            tests={TESTS.map(({ id, text, explain }) => ({ id, text, explain }))}
            context={describeNow(BENCH_NOW).context}
            initialResults={saved?.meta?.results ?? null}
            open={open}
          />
        </Station>

        <Workbench initialReminders={reminders} open={open} />

        <Station n={5} title="ساخت ربات واقعی" done={sims[0].n > 0 && passed > 0} lead="همان چیزی که در شبیه‌ساز دیدید، به‌صورت یک برنامه آماده که همکار فناوری اطلاعات (یا خودتان) می‌تواند اجرا کند.">
          <BuildReal hasPrompt={saved !== undefined} />
        </Station>
      </div>
    </main>
  );
}

export const instant = false;
