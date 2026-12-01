import "server-only";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import script from "@/data/meeting-script.json";
import { chatText, transcribe } from "./ai";
import { query } from "./db";

export const LAB = "meeting";
export const RUNS_PER_STEP = 12;
export const MEETING = script as unknown as {
  title: string;
  date: string;
  speakers: Record<string, { name: string; role: string; voice: string }>;
  lines: [string, string][];
  answerKey: { decisions: string[]; actions: { task: string; owner: string; due: string }[]; numbers: string[]; incident: string };
};
export const AUDIO = {
  clip: { file: "meeting-clip.mp3", label: "بخش اول جلسه (۲ دقیقه)", minutes: 2 },
  full: { file: "meeting-full.mp3", label: "کل جلسه (۷ دقیقه)", minutes: 7.3 },
} as const;
export type AudioKey = keyof typeof AUDIO;
export const STT_MODELS = [
  { id: "gpt-4o-mini-transcribe", label: "GPT-4o mini Transcribe (ارزان)" },
  { id: "gpt-4o-transcribe", label: "GPT-4o Transcribe (دقیق‌تر)" },
  { id: "gpt-4o-transcribe-diarize", label: "Transcribe + تشخیص گوینده" },
];

export const attendees = () => Object.values(MEETING.speakers).map((s) => `${s.name} — ${s.role}`);

// ---------- step definitions (prompt templates participants start from) ----------
export type StepId = "clean" | "minutes" | "actions";
export const STEPS: Record<StepId, { title: string; needs: "raw" | "clean"; template: string }> = {
  clean: {
    title: "پاک‌سازی متن و تشخیص گوینده",
    needs: "raw",
    template: `تو ویرایشگر حرفه‌ای متن جلسات صنعتی هستی.
متن زیر خروجی خام تبدیل گفتار به متن از یک جلسه در کارخانه گندله‌سازی است و خطا دارد.

کارها:
۱. خطاهای املایی و کلمات اشتباه‌شنیده را بر اساس واژه‌نامه اصلاح کن.
۲. هر جمله را به گوینده‌اش نسبت بده (از فهرست حاضرین، بر اساس محتوا و نقش افراد).
۳. اعداد و تاریخ‌ها را دقیق و یکدست بنویس (مثل ۶۵٫۴٪ و ۱۲ آذر).
۴. چیزی اضافه یا حذف نکن؛ فقط اصلاح و مرتب کن.

واژه‌نامه: توده B، گریت‌بار، ماشین پخت، قفل و برچسب‌گذاری، شبه‌حادثه، نگهداری پیش‌بینانه، استحکام فشاری

خروجی: هر خط به شکل «نام گوینده: متن».`,
  },
  minutes: {
    title: "نوشتن صورت‌جلسه رسمی",
    needs: "clean",
    template: `تو منشی حرفه‌ای جلسات یک شرکت معدنی هستی. از متن جلسه زیر یک صورت‌جلسه رسمی و دقیق بنویس.

ساختار (Markdown):
# عنوان جلسه
- تاریخ، حاضرین (نام و سمت)
## دستور جلسه
## خلاصه بحث هر موضوع (کوتاه و دقیق، با اعداد)
## مصوبات (فهرست شماره‌دار)
## اقدامات (جدول: اقدام | مسئول | مهلت)
## تاریخ جلسه بعد

قواعد: فقط از اطلاعات خود جلسه استفاده کن؛ حرف‌های خارج از موضوع را نیاور؛ اگر مسئول یا مهلتی گفته نشده، «تعیین نشده» بنویس.`,
  },
  actions: {
    title: "استخراج فهرست اقدامات",
    needs: "clean",
    template: `از متن جلسه زیر همه اقدامات (کارهایی که باید انجام شود) را استخراج کن.
فقط یک آرایه JSON برگردان، بدون هیچ توضیح اضافه، با این کلیدها:
[{"task": "شرح کوتاه کار", "owner": "مسئول", "due": "مهلت (مثل ۱۲ آذر) یا null", "priority": "بالا|متوسط|پایین"}]
اقدام یعنی کاری که کسی متعهد شده یا رئیس جلسه به کسی سپرده؛ نظرها و پیشنهادهای تأییدنشده اقدام نیستند.`,
  },
};

/** Context we prepend for the model (attendees + meeting info); participants see it in the UI. */
export function meetingContext() {
  return `اطلاعات جلسه:\nعنوان: ${MEETING.title}\nتاریخ: ${MEETING.date}\nحاضرین:\n${attendees().map((a) => `- ${a}`).join("\n")}`;
}

// ---------- audio + transcription (shared cache: each model transcribes each file once) ----------
const AUDIO_DIR = path.join(process.cwd(), "public", "meeting");

export async function getTranscript(which: AudioKey, model: string, hint?: string) {
  const key = `stt:${which}:${model}:${createHash("sha1").update(hint ?? "").digest("hex").slice(0, 10)}`;
  const [hit] = await query<{ value: { text: string; segments: { speaker?: string; text: string }[] } }>(
    `SELECT value FROM ai_cache WHERE key = $1`,
    [key],
  );
  if (hit) return { ...hit.value, cached: true };
  const bytes = await readFile(path.join(AUDIO_DIR, AUDIO[which].file));
  const out = await transcribe({ bytes, filename: AUDIO[which].file, model, language: "fa", prompt: hint || undefined });
  await query(`INSERT INTO ai_cache (key, value) VALUES ($1, $2) ON CONFLICT (key) DO NOTHING`, [key, JSON.stringify(out)]);
  return { ...out, cached: false };
}

/** Raw transcript of the full meeting with the default cheap model: the shared input of step 2. */
export const fullRaw = () => getTranscript("full", STT_MODELS[0].id);

/** Clean reference text (from the script) used when a participant skips the cleaning step. */
export function referenceClean() {
  return MEETING.lines.map(([who, text]) => `${MEETING.speakers[who].name}: ${text}`).join("\n");
}

// ---------- running steps ----------
export async function latestOutput(participantId: number, step: string) {
  const [r] = await query<{ output: string }>(
    `SELECT output FROM lab_runs WHERE participant_id = $1 AND lab = $2 AND step = $3 AND output IS NOT NULL ORDER BY created_at DESC LIMIT 1`,
    [participantId, LAB, step],
  );
  return r?.output ?? null;
}

export async function runsUsed(participantId: number, step: string) {
  const [r] = await query<{ n: number }>(`SELECT count(*)::int AS n FROM lab_runs WHERE participant_id = $1 AND lab = $2 AND step = $3`, [
    participantId,
    LAB,
    step,
  ]);
  return r.n;
}

export async function runStep(participantId: number, step: StepId, prompt: string, source: "mine" | "reference") {
  let input: string;
  if (STEPS[step].needs === "raw") input = (await fullRaw()).text;
  else input = (source === "mine" && (await latestOutput(participantId, "clean"))) || referenceClean();
  const output = await chatText({
    task: "lab",
    system: prompt,
    user: `${meetingContext()}\n\n---\nمتن جلسه:\n${input}`,
    maxTokens: 6000,
    timeoutMs: 180_000,
  });
  const [row] = await query<{ id: number }>(
    `INSERT INTO lab_runs (participant_id, lab, step, prompt, output, meta) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
    [participantId, LAB, step, prompt, output, JSON.stringify({ source })],
  );
  return { id: row.id, output, input };
}

// ---------- action items: parse + self-check against the answer key ----------
export type Action = { task: string; owner: string | null; due: string | null; priority?: string | null };

export function parseActions(text: string): Action[] {
  const m = text.match(/\[[\s\S]*\]/);
  if (!m) return [];
  try {
    const arr = JSON.parse(m[0]);
    return Array.isArray(arr)
      ? arr
          .filter((x) => x && typeof x === "object" && x.task)
          .map((x) => ({ task: String(x.task), owner: x.owner ? String(x.owner) : null, due: x.due ? String(x.due) : null, priority: x.priority ?? null }))
      : [];
  } catch {
    return [];
  }
}

/** Asks a cheap model which answer-key actions the participant's list covers (self-check feedback, not a score). */
export async function checkActions(actions: Action[]) {
  const key = MEETING.answerKey.actions.map((a, i) => `${i + 1}. ${a.task} — مسئول: ${a.owner} — مهلت: ${a.due}`).join("\n");
  const mine = actions.map((a, i) => `${i + 1}. ${a.task} — مسئول: ${a.owner ?? "?"} — مهلت: ${a.due ?? "?"}`).join("\n");
  const raw = await chatText({
    task: "lab",
    system:
      'You compare two lists of meeting action items (Persian). For each item of the REFERENCE list decide if the PARTICIPANT list contains it (same task, even if worded differently), and whether owner and due date also match. Reply ONLY JSON: {"items":[{"ref":1,"found":true,"owner_ok":true,"due_ok":false}], "extra": [participant item numbers that are not real action items]}',
    user: `REFERENCE:\n${key}\n\nPARTICIPANT:\n${mine || "(empty)"}`,
    maxTokens: 1500,
  });
  try {
    const j = JSON.parse(raw.match(/\{[\s\S]*\}/)?.[0] ?? "{}") as { items?: { ref: number; found: boolean; owner_ok: boolean; due_ok: boolean }[]; extra?: number[] };
    const items = MEETING.answerKey.actions.map((a, i) => {
      const r = j.items?.find((x) => Number(x.ref) === i + 1);
      return { ...a, found: Boolean(r?.found), ownerOk: Boolean(r?.found && r.owner_ok), dueOk: Boolean(r?.found && r.due_ok) };
    });
    return { items, extra: Array.isArray(j.extra) ? j.extra.length : 0 };
  } catch {
    return null;
  }
}
