import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { cleanAnswer, listQuestions } from "@/lib/survey";
import { isSectionOpen } from "@/lib/settings";

/** Saves the participant's answers (they can edit them while the questionnaire is open). */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ message: "ابتدا وارد شوید." }, { status: 401 });
  if (!(await isSectionOpen("survey"))) return Response.json({ message: "پرسشنامه فعلاً بسته است." }, { status: 403 });
  const { answers } = (await req.json().catch(() => ({}))) as { answers?: Record<string, unknown> };
  const questions = await listQuestions();
  const clean: [number, unknown][] = [];
  for (const q of questions) {
    const r = cleanAnswer(q, answers?.[q.id]);
    if ("error" in r) return Response.json({ message: r.error, questionId: q.id }, { status: 400 });
    clean.push([q.id, r.value]);
  }
  for (const [qid, value] of clean)
    await query(
      `INSERT INTO survey_answers (participant_id, question_id, answer, updated_at) VALUES ($1,$2,$3, now())
       ON CONFLICT (participant_id, question_id) DO UPDATE SET answer = EXCLUDED.answer, updated_at = now()`,
      [user.id, qid, JSON.stringify(value)],
    );
  return Response.json({ ok: true, saved: clean.length });
}
