import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { AUDIO, attendees, LAB, MEETING, RUNS_PER_STEP, STEPS, STT_MODELS } from "@/lib/meeting-lab";
import { getSection, sectionOpen } from "@/lib/settings";
import { PageHeader } from "@/components/page-header";
import { SectionTimer } from "@/components/section-timer";
import { MeetingLab, type Run } from "./meeting-lab";

export default async function MeetingLabPage() {
  await connection();
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const [section, rows] = await Promise.all([
    getSection("meeting"),
    query<Run & { step: string }>(
      `SELECT id, step, prompt, output, meta FROM lab_runs WHERE participant_id = $1 AND lab = $2 ORDER BY created_at ASC`,
      [user.id, LAB],
    ),
  ]);
  const byStep: Record<string, Run[]> = {};
  for (const r of rows) (byStep[r.step] ??= []).push(r);

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:py-8">
      <PageHeader title="کارگاه: دستیار صورت‌جلسه با هوش مصنوعی" />
      <SectionTimer state={section} />
      <MeetingLab
        open={sectionOpen(section)}
        meeting={{ title: MEETING.title, date: MEETING.date, attendees: attendees() }}
        audio={Object.entries(AUDIO).map(([key, a]) => ({ key, label: a.label, src: `/meeting/${a.file}` }))}
        sttModels={STT_MODELS}
        steps={Object.entries(STEPS).map(([id, s]) => ({ id, title: s.title, template: s.template }))}
        runs={byStep}
        maxRuns={RUNS_PER_STEP}
      />
    </main>
  );
}

export const instant = false;
