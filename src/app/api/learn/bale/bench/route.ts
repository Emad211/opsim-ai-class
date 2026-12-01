import { budgetMessage } from "@/lib/ai";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { isSectionOpen } from "@/lib/settings";
import { rateLimited } from "@/lib/rate-limit";
import { runBench } from "@/lib/bale-lab";

export const maxDuration = 120;
const err = (message: string, status: number) => Response.json({ message }, { status });
const inFlight = new Set<number>();

/** Saves the participant's system prompt and runs it on the whole test bench. */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return err("ابتدا وارد شوید.", 401);
  if (!(await isSectionOpen("bale"))) return err("این کارگاه فعلاً بسته است.", 403);
  if (rateLimited(req, `bale-bench:${user.id}`, 6)) return err("کمی صبر کنید.", 429);
  const { prompt } = (await req.json().catch(() => ({}))) as { prompt?: string };
  const p = String(prompt ?? "").trim().slice(0, 6000);
  if (p.length < 20) return err("پرامپت خیلی کوتاه است.", 400);
  if (inFlight.has(user.id)) return err("اجرای قبلی هنوز تمام نشده است.", 429);
  inFlight.add(user.id);
  try {
    const results = await runBench(p);
    if (results.every((r) => r.error)) return err(budgetMessage(results[0].error) ?? "مدل پاسخ نداد؛ دوباره بزنید.", 502);
    const passed = results.filter((r) => r.pass).length;
    await query(`INSERT INTO lab_runs (participant_id, lab, step, prompt, output, meta) VALUES ($1,'bale','prompt',$2,$3,$4)`, [
      user.id,
      p,
      `${passed}/${results.length}`,
      JSON.stringify({ results }),
    ]);
    return Response.json({ results, passed, total: results.length });
  } finally {
    inFlight.delete(user.id);
  }
}
