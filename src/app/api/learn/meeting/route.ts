import { budgetMessage } from "@/lib/ai";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { isSectionOpen } from "@/lib/settings";
import { rateLimited } from "@/lib/rate-limit";
import { AUDIO, checkActions, getTranscript, LAB, parseActions, runStep, runsUsed, RUNS_PER_STEP, STEPS, STT_MODELS, type AudioKey, type StepId } from "@/lib/meeting-lab";

const err = (message: string, status = 400) => Response.json({ message }, { status });
const inFlight = new Set<number>();
export const maxDuration = 300;

/** Runs one station of the meeting-assistant pipeline for the participant. */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return err("ابتدا وارد شوید.", 401);
  if (!(await isSectionOpen("meeting"))) return err("این کارگاه فعلاً بسته است.", 403);
  if (rateLimited(req, `meeting:${user.id}`, 8)) return err("کمی صبر کنید.", 429);
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const step = String(b.step);
  if (step !== "stt" && !(step in STEPS)) return err("مرحله نامعتبر");
  if ((await runsUsed(user.id, step)) >= RUNS_PER_STEP) return err(`سقف ${RUNS_PER_STEP.toLocaleString("fa-IR")} اجرا برای این مرحله پر شده است.`, 409);
  if (inFlight.has(user.id)) return err("اجرای قبلی هنوز تمام نشده است.", 429);

  inFlight.add(user.id);
  try {
    if (step === "stt") {
      const which = (b.which === "full" ? "full" : "clip") as AudioKey;
      const model = STT_MODELS.some((m) => m.id === b.model) ? String(b.model) : STT_MODELS[0].id;
      const hint = String(b.hint ?? "").trim().slice(0, 500);
      const t = await getTranscript(which, model, hint);
      await query(`INSERT INTO lab_runs (participant_id, lab, step, prompt, output, meta) VALUES ($1,$2,'stt',$3,$4,$5)`, [
        user.id,
        LAB,
        hint,
        t.text,
        JSON.stringify({ which, model, cached: t.cached }),
      ]);
      return Response.json({ text: t.text, segments: t.segments, cached: t.cached, minutes: AUDIO[which].minutes });
    }

    const prompt = String(b.prompt ?? "").trim().slice(0, 6000);
    if (prompt.length < 20) return err("پرامپت خیلی کوتاه است.");
    const source = b.source === "reference" ? "reference" : "mine";
    const r = await runStep(user.id, step as StepId, prompt, source);
    if (step === "actions") {
      const actions = parseActions(r.output);
      const check = actions.length ? await checkActions(actions) : null;
      await query(`UPDATE lab_runs SET meta = meta || $2 WHERE id = $1`, [r.id, JSON.stringify({ check, count: actions.length })]);
      return Response.json({ id: r.id, output: r.output, actions, check });
    }
    return Response.json({ id: r.id, output: r.output });
  } catch (e) {
    console.error("meeting lab failed", e);
    const budget = e instanceof Error && /بودجه/.test(e.message);
    return err(budget ? budgetMessage(e)! : "مدل هوش مصنوعی پاسخ نداد؛ دوباره بزنید.", 502);
  } finally {
    inFlight.delete(user.id);
  }
}
