import { budgetMessage } from "@/lib/ai";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { isSectionOpen } from "@/lib/settings";
import { rateLimited } from "@/lib/rate-limit";
import { listReminders, simulate, tick } from "@/lib/bale-lab";

const err = (message: string, status: number) => Response.json({ message }, { status });

/** Simulated clock sent by the browser (real time + the participant's "fast-forward"). Clamped to a sane range. */
function simNow(raw: unknown) {
  const t = new Date(String(raw ?? ""));
  const real = Date.now();
  if (Number.isNaN(t.getTime())) return new Date(real);
  return new Date(Math.min(Math.max(t.getTime(), real - 60_000), real + 400 * 86_400_000));
}

/**
 * action "message": one chat message through the participant's pipeline.
 * action "tick":    the scheduler at the simulated time → fired reminders.
 * action "reset":   clears the participant's simulator reminders.
 */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return err("ابتدا وارد شوید.", 401);
  if (!(await isSectionOpen("bale"))) return err("این کارگاه فعلاً بسته است.", 403);
  const b = (await req.json().catch(() => ({}))) as { action?: string; message?: string; now?: string };
  const now = simNow(b.now);

  if (b.action === "tick") {
    const fired = await tick(user.id, now);
    return Response.json({ fired, reminders: await listReminders(user.id) });
  }
  if (b.action === "reset") {
    await query(`DELETE FROM bale_reminders WHERE participant_id = $1`, [user.id]);
    return Response.json({ reminders: [] });
  }
  if (rateLimited(req, `bale-sim:${user.id}`, 20)) return err("کمی آهسته‌تر 🙂", 429);
  const message = String(b.message ?? "").trim().slice(0, 500);
  if (!message) return err("پیام خالی است.", 400);
  try {
    const out = await simulate(user.id, message, now);
    return Response.json({ ...out, reminders: await listReminders(user.id) });
  } catch (e) {
    console.error("bale sim failed", e);
    return err(budgetMessage(e) ?? "مدل پاسخ نداد؛ دوباره بفرستید.", 502);
  }
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return err("ابتدا وارد شوید.", 401);
  return Response.json({ reminders: await listReminders(user.id) });
}
