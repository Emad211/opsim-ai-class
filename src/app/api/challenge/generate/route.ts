import { budgetMessage } from "@/lib/ai";
import { put } from "@vercel/blob";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { generateImage } from "@/lib/ai";
import { getLimits, isSectionOpen } from "@/lib/settings";
import { rateLimited } from "@/lib/rate-limit";

const err = (message: string, status: number) => Response.json({ message }, { status });
const inFlight = new Set<number>();

/** Generates an image from one of the user's own scored prompts. For learning only; it does not change the score. */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return err("ابتدا وارد شوید.", 401);
  if (!(await isSectionOpen("image"))) return err("مسابقه فعلاً بسته است یا زمانش تمام شده.", 403);
  const MAX_GENERATIONS = (await getLimits()).imageGenerations;
  if (rateLimited(req, `gen:${user.id}`, 4)) return err("چند ثانیه صبر کنید.", 429);

  const { attemptId } = (await req.json().catch(() => ({}))) as { attemptId?: number };
  const [attempt] = await query<{ id: number; english_prompt: string | null; prompt: string; generated_url: string | null }>(
    `SELECT id, prompt, english_prompt, generated_url FROM prompt_attempts WHERE id = $1 AND participant_id = $2`,
    [Number(attemptId), user.id],
  );
  if (!attempt) return err("این پرامپت پیدا نشد.", 404);
  if (attempt.generated_url) return Response.json({ url: attempt.generated_url, left: null });

  const [{ n }] = await query<{ n: number }>(
    `SELECT count(*)::int AS n FROM prompt_attempts WHERE participant_id = $1 AND generated_url IS NOT NULL`,
    [user.id],
  );
  if (n >= MAX_GENERATIONS) return err(`سقف ${MAX_GENERATIONS.toLocaleString("fa-IR")} تصویر شما پر شده است.`, 409);
  if (inFlight.has(user.id)) return err("تصویر قبلی هنوز در حال ساخت است.", 429);

  inFlight.add(user.id);
  try {
    const img = await generateImage("image", attempt.english_prompt || attempt.prompt);
    const ext = img.contentType.split("/")[1] || "png";
    const blob = await put(`generated/u${user.id}-a${attempt.id}.${ext}`, img.bytes, {
      access: "public",
      contentType: img.contentType,
      addRandomSuffix: true,
    });
    await query(`UPDATE prompt_attempts SET generated_url = $2 WHERE id = $1`, [attempt.id, blob.url]);
    return Response.json({ url: blob.url, left: MAX_GENERATIONS - n - 1 });
  } catch (e) {
    console.error("generate failed", e);
    const blocked = e instanceof Error && /safety|blocked|No image/i.test(e.message);
    return err(
      budgetMessage(e) ?? (blocked ? "مدل این پرامپت را نساخت (فیلتر ایمنی)؛ از سهمیه‌تان کم نشد." : "ساخت تصویر انجام نشد؛ دوباره امتحان کنید (از سهمیه کم نشد)."),
      502,
    );
  } finally {
    inFlight.delete(user.id);
  }
}
