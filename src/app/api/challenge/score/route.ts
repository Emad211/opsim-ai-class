import { budgetMessage } from "@/lib/ai";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { attemptsLeft, judgePrompt } from "@/lib/challenge";
import { getLimits, isSectionOpen } from "@/lib/settings";
import { getChallengeImage } from "@/lib/challenge-images";
import { rateLimited } from "@/lib/rate-limit";
import { cleanText } from "@/lib/normalize";

const err = (message: string, status: number) => Response.json({ message }, { status });
const inFlight = new Set<number>();

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return err("ابتدا وارد شوید.", 401);
  if (!(await isSectionOpen("image"))) return err("مسابقه فعلاً بسته است یا زمانش تمام شده.", 403);
  const MAX_ATTEMPTS = (await getLimits()).imageAttempts;
  if (rateLimited(req, `score:${user.id}`, 8)) return err("کمی آهسته‌تر! چند ثانیه صبر کنید.", 429);

  const body = (await req.json().catch(() => ({}))) as { imageId?: number; prompt?: string };
  const image = await getChallengeImage(Number(body.imageId));
  if (!image) return err("تصویر پیدا نشد.", 404);
  const prompt = cleanText(body.prompt, 1500);
  if (prompt.length < 10) return err("پرامپت خیلی کوتاه است؛ کمی بیشتر توضیح دهید.", 400);

  const [{ used }] = await query<{ used: number }>(
    `SELECT count(*)::int AS used FROM prompt_attempts WHERE participant_id = $1 AND image_id = $2`,
    [user.id, image.id],
  );
  if (used >= MAX_ATTEMPTS) return err("فرصت‌های این تصویر تمام شده است.", 409);
  if (inFlight.has(user.id)) return err("پرامپت قبلی‌تان هنوز در حال داوری است.", 429);

  inFlight.add(user.id);
  try {
    const j = await judgePrompt(new URL(req.url).origin, image, prompt);
    const feedback = JSON.stringify({ notes: j.notes, strengths: j.strengths, missing: j.missing, tip: j.tip });
    // Insert only while under the attempt cap (guards against double submits).
    const rows = await query<{ id: number }>(
      `INSERT INTO prompt_attempts (participant_id, image_id, prompt, english_prompt, score, breakdown, feedback)
       SELECT $1, $2, $3, $4, $5, $6, $7
       WHERE (SELECT count(*) FROM prompt_attempts WHERE participant_id = $1 AND image_id = $2) < $8
       RETURNING id`,
      [user.id, image.id, prompt, j.englishPrompt, j.score, JSON.stringify(j.breakdown), feedback, MAX_ATTEMPTS],
    );
    if (!rows.length) return err("فرصت‌های این تصویر تمام شده است.", 409);

    const left = attemptsLeft(used + 1, MAX_ATTEMPTS);
    return Response.json({
      attemptId: rows[0].id,
      score: j.score,
      breakdown: j.breakdown,
      notes: j.notes,
      strengths: j.strengths,
      missing: j.missing,
      tip: j.tip,
      attemptsLeft: left,
      referencePrompt: left === 0 ? image.prompt : null,
    });
  } catch (e) {
    console.error("score failed", e);
    return err(budgetMessage(e) ?? "داور هوش مصنوعی الان پاسخ نداد؛ دوباره بزنید (فرصتی از شما کم نشد).", 502);
  } finally {
    inFlight.delete(user.id);
  }
}
