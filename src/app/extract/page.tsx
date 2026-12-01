import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { docIds, getEnabledColumns, sampleIds } from "@/lib/extract";
import { COLUMNS } from "@/lib/extract-scoring";
import { getLimits, getSection, sectionOpen } from "@/lib/settings";
import { PageHeader } from "@/components/page-header";
import { SectionTimer } from "@/components/section-timer";
import { ExtractLab, type Attempt } from "./extract-lab";

export default async function ExtractPage() {
  await connection();
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const [section, limits, cols, rows] = await Promise.all([
    getSection("extract"),
    getLimits(),
    getEnabledColumns(),
    query<Attempt & { created_at: string }>(
      `SELECT id, kind, prompt, score, accuracy, quality, detail, created_at FROM extract_attempts
       WHERE participant_id = $1 ORDER BY created_at DESC`,
      [user.id],
    ),
  ]);
  const attempts = rows.map((r) => ({ ...r, createdAt: r.created_at }));
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:py-8">
      <PageHeader title="مسابقه استخراج از سند" />
      <SectionTimer state={section} />
      <ExtractLab
        open={sectionOpen(section)}
        columns={COLUMNS.filter((c) => cols.includes(c.key)).map(({ key, label, hint }) => ({ key, label, hint }))}
        samples={sampleIds(limits.extractSampleDocs)}
        totalDocs={docIds().length}
        allDocs={docIds()}
        maxAttempts={limits.extractAttempts}
        maxFull={limits.extractFullRuns}
        promptWeight={limits.extractPromptWeight}
        initialAttempts={attempts}
      />
    </main>
  );
}

export const instant = false;
