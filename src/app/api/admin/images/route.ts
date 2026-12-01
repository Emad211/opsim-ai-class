import { put } from "@vercel/blob";
import { isAdmin } from "@/lib/auth";
import { query } from "@/lib/db";
import { chatJSON, generateImage } from "@/lib/ai";
import { LEVELS } from "@/lib/challenge-images";
import { IMAGES } from "@/data/image-challenge";
import { cleanText } from "@/lib/normalize";

const err = (message: string, status = 400) => Response.json({ message }, { status });
const MAX_UPLOAD = 4 * 1024 * 1024;

const DESCRIBE_SYSTEM = `You prepare reference material for an image prompt-engineering competition.
Look at the image and return:
- answer_key: a precise, factual English description of everything visible, used as the hidden grading key. Cover, in this order: medium/style (photo, 3D render, watercolor, ...), main subject(s) with counts, actions and positions, setting/background, composition and camera angle/distance, lighting (source, direction, time of day), color palette and mood, notable textures/details. Describe only what is really visible. 90-160 words.
- reference_prompt: an expert English text-to-image prompt that would recreate this image as closely as possible (60-120 words).
- title_fa: a short Persian title (2-5 words).`;

const DESCRIBE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["answer_key", "reference_prompt", "title_fa"],
  properties: { answer_key: { type: "string" }, reference_prompt: { type: "string" }, title_fa: { type: "string" } },
};

async function toDataUrl(src: string, origin: string) {
  const res = await fetch(new URL(src, origin), { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`fetch image ${res.status}`);
  return `data:${res.headers.get("content-type") || "image/jpeg"};base64,${Buffer.from(await res.arrayBuffer()).toString("base64")}`;
}

const validId = (id: unknown) => IMAGES.some((i) => i.id === Number(id));
const ext = (type: string) => (type.split("/")[1] || "png").replace("jpeg", "jpg");

export async function POST(req: Request) {
  if (!(await isAdmin())) return err("ابتدا وارد پنل شوید.", 401);
  const origin = new URL(req.url).origin;

  // Upload: multipart form with `file` and `imageId`.
  if ((req.headers.get("content-type") || "").startsWith("multipart/form-data")) {
    const form = await req.formData();
    const file = form.get("file");
    const imageId = Number(form.get("imageId"));
    if (!validId(imageId)) return err("شماره تصویر نامعتبر است.");
    if (!(file instanceof File) || !/^image\/(jpeg|png|webp)$/.test(file.type)) return err("فقط تصویر JPG، PNG یا WebP.");
    if (file.size > MAX_UPLOAD) return err("حجم تصویر حداکثر ۴ مگابایت.");
    const blob = await put(`references/${imageId}.${ext(file.type)}`, file, {
      access: "public",
      contentType: file.type,
      addRandomSuffix: true,
    });
    return Response.json({ src: blob.url });
  }

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const imageId = Number(body.imageId);
  if (!validId(imageId)) return err("شماره تصویر نامعتبر است.");

  try {
    switch (body.action) {
      case "generate": {
        const prompt = cleanText(body.prompt, 2000);
        if (prompt.length < 10) return err("پرامپت ساخت تصویر را بنویسید.");
        const img = await generateImage("refImage", prompt);
        const blob = await put(`references/${imageId}-ai.${ext(img.contentType)}`, img.bytes, {
          access: "public",
          contentType: img.contentType,
          addRandomSuffix: true,
        });
        return Response.json({ src: blob.url });
      }
      case "describe": {
        const src = String(body.src || "");
        if (!src) return err("ابتدا تصویر را انتخاب کنید.");
        const out = await chatJSON<{ answer_key: string; reference_prompt: string; title_fa: string }>({
          task: "describe",
          system: DESCRIBE_SYSTEM,
          schemaName: "reference_description",
          schema: DESCRIBE_SCHEMA,
          user: [{ type: "image_url", image_url: { url: await toDataUrl(src, origin) } }],
        });
        return Response.json(out);
      }
      case "save": {
        const title = cleanText(body.title, 60);
        const level = String(body.level);
        const src = String(body.src || "");
        const prompt = String(body.prompt ?? "").trim().slice(0, 3000);
        const answerKey = String(body.answerKey ?? "").trim().slice(0, 3000);
        if (!title || !src || !LEVELS.includes(level as (typeof LEVELS)[number])) return err("عنوان، سطح و تصویر لازم است.");
        if (answerKey.length < 40) return err("شرح مرجع (کلید داوری) را کامل‌تر بنویسید یا خودکار بسازید.");
        if (!/^(\/challenge\/|https:\/\/[a-z0-9.-]+\.public\.blob\.vercel-storage\.com\/)/.test(src)) return err("آدرس تصویر نامعتبر است.");
        await query(
          `INSERT INTO challenge_overrides (image_id, title, level, src, prompt, answer_key, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6, now())
           ON CONFLICT (image_id) DO UPDATE SET title=$2, level=$3, src=$4, prompt=$5, answer_key=$6, updated_at=now()`,
          [imageId, title, level, src, prompt || answerKey, answerKey],
        );
        let cleared = 0;
        if (body.resetScores) {
          const r = await query(`DELETE FROM prompt_attempts WHERE image_id = $1 RETURNING id`, [imageId]);
          cleared = r.length;
        }
        return Response.json({ ok: true, cleared });
      }
      case "reset": {
        await query(`DELETE FROM challenge_overrides WHERE image_id = $1`, [imageId]);
        let cleared = 0;
        if (body.resetScores) cleared = (await query(`DELETE FROM prompt_attempts WHERE image_id = $1 RETURNING id`, [imageId])).length;
        return Response.json({ ok: true, cleared });
      }
      default:
        return err("عملیات نامعتبر.");
    }
  } catch (e) {
    console.error("admin images failed", e);
    return err("سرویس هوش مصنوعی پاسخ نداد؛ دوباره امتحان کنید.", 502);
  }
}
