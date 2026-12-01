import { budgetMessage } from "@/lib/ai";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { accuracyOf, combine, docIds, getEnabledColumns, judgeQuality, runOnDocs, sampleIds } from "@/lib/extract";
import { getLimits, isSectionOpen } from "@/lib/settings";
import { rateLimited } from "@/lib/rate-limit";

const err = (message: string, status: number) => Response.json({ message }, { status });
const inFlight = new Set<number>();
export const maxDuration = 300;

/**
 * kind "sample": runs the prompt on the shared sample documents and scores it (uses one attempt).
 * kind "full":   runs an earlier prompt on ALL documents to produce the complete Excel (limited, not scored).
 */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return err("ابتدا وارد شوید.", 401);
  if (!(await isSectionOpen("extract"))) return err("این مسابقه فعلاً بسته است یا زمانش تمام شده.", 403);
  if (rateLimited(req, `extract:${user.id}`, 6)) return err("کمی صبر کنید.", 429);

  const body = (await req.json().catch(() => ({}))) as { prompt?: string; kind?: string; attemptId?: number };
  const kind = body.kind === "full" ? "full" : "sample";
  const [limits, cols] = await Promise.all([getLimits(), getEnabledColumns()]);

  let prompt = String(body.prompt ?? "").trim().slice(0, 4000);
  if (kind === "full") {
    if (!Number.isInteger(Number(body.attemptId))) return err("این پرامپت پیدا نشد.", 404);
    const [src] = await query<{ prompt: string }>(`SELECT prompt FROM extract_attempts WHERE id = $1 AND participant_id = $2`, [
      Number(body.attemptId),
      user.id,
    ]);
    if (!src) return err("این پرامپت پیدا نشد.", 404);
    prompt = src.prompt;
  }
  if (prompt.length < 15) return err("پرامپت خیلی کوتاه است.", 400);

  const [{ used }] = await query<{ used: number }>(
    `SELECT count(*)::int AS used FROM extract_attempts WHERE participant_id = $1 AND kind = $2`,
    [user.id, kind],
  );
  const cap = kind === "full" ? limits.extractFullRuns : limits.extractAttempts;
  if (used >= cap) return err(kind === "full" ? "سهمیه استخراج کامل شما تمام شده است." : "فرصت‌های این مسابقه تمام شده است.", 409);
  if (inFlight.has(user.id)) return err("اجرای قبلی هنوز تمام نشده است.", 429);

  inFlight.add(user.id);
  try {
    const ids = kind === "full" ? docIds() : sampleIds(limits.extractSampleDocs);
    const [results, quality] = await Promise.all([
      runOnDocs(prompt, ids, cols, kind === "full" ? 6 : 4),
      kind === "sample" ? judgeQuality(prompt, cols) : Promise.resolve(null),
    ]);
    if (results.every((r) => r.error)) return err(budgetMessage(results[0].error) ?? "مدل هوش مصنوعی پاسخ نداد؛ دوباره بزنید (فرصتی کم نشد).", 502);

    const { accuracy, perColumn } = accuracyOf(results, cols);
    const q = quality?.score ?? 0;
    const score = kind === "sample" ? combine(accuracy, q, limits.extractPromptWeight) : 0;
    const detail = { cols, results, perColumn, quality, weight: limits.extractPromptWeight };
    const [row] = await query<{ id: number }>(
      `INSERT INTO extract_attempts (participant_id, kind, prompt, score, accuracy, quality, detail)
       SELECT $1,$2,$3,$4,$5,$6,$7
       WHERE (SELECT count(*) FROM extract_attempts WHERE participant_id = $1 AND kind = $2) < $8
       RETURNING id`,
      [user.id, kind, prompt, score, accuracy, q, JSON.stringify(detail), cap],
    );
    if (!row) return err("فرصت‌ها تمام شده است.", 409);
    return Response.json({ id: row.id, kind, score, accuracy, quality: q, detail, left: cap - used - 1, createdAt: new Date().toISOString(), prompt });
  } catch (e) {
    console.error("extract failed", e);
    return err(budgetMessage(e) ?? "اجرا انجام نشد؛ دوباره بزنید (فرصتی کم نشد).", 502);
  } finally {
    inFlight.delete(user.id);
  }
}
