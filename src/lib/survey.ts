import "server-only";
import { query } from "./db";

export type QKind = "text" | "long" | "single" | "multi" | "scale";
export const KIND_LABELS: Record<QKind, string> = {
  text: "پاسخ کوتاه",
  long: "پاسخ تشریحی",
  single: "تک‌گزینه‌ای",
  multi: "چندگزینه‌ای",
  scale: "مقیاس ۱ تا ۵",
};
export type Question = { id: number; position: number; kind: QKind; title: string; options: string[]; required: boolean; active: boolean };
export type Answer = string | string[] | number | null;

const DEFAULTS: Omit<Question, "id" | "active">[] = [
  { position: 1, kind: "scale", title: "قبل از این دوره، آشنایی شما با ابزارهای هوش مصنوعی چقدر بود؟", options: ["خیلی کم", "خیلی زیاد"], required: true },
  { position: 2, kind: "multi", title: "از کدام ابزارها تا حالا استفاده کرده‌اید؟", options: ["ChatGPT", "Gemini", "Claude", "DeepSeek", "ابزارهای تولید تصویر", "هیچ‌کدام"], required: false },
  { position: 3, kind: "single", title: "بیشترین کاربرد هوش مصنوعی در کار شما کجاست؟", options: ["گزارش‌نویسی و مکاتبات", "تحلیل داده و اکسل", "نگهداری و تعمیرات", "ایمنی و HSE", "برنامه‌ریزی تولید", "سایر"], required: true },
  { position: 4, kind: "long", title: "یک کار تکراری در واحدتان را بنویسید که دوست دارید هوش مصنوعی انجامش دهد.", options: [], required: false },
  { position: 5, kind: "scale", title: "این دوره چقدر برای کار روزانه‌تان مفید بود؟", options: ["اصلاً", "خیلی زیاد"], required: true },
  { position: 6, kind: "long", title: "پیشنهاد یا نظر شما برای دوره‌های بعدی:", options: [], required: false },
];

/** Seeds example questions once (the instructor can edit or delete them). */
async function ensureSeed() {
  const claimed = await query(`INSERT INTO settings (key, value) VALUES ('survey_seeded', '1') ON CONFLICT DO NOTHING RETURNING key`);
  if (!claimed.length) return;
  for (const q of DEFAULTS)
    await query(`INSERT INTO survey_questions (position, kind, title, options, required) VALUES ($1,$2,$3,$4,$5)`, [
      q.position,
      q.kind,
      q.title,
      JSON.stringify(q.options),
      q.required,
    ]);
}

export async function listQuestions(includeInactive = false): Promise<Question[]> {
  await ensureSeed();
  return query<Question>(
    `SELECT id, position, kind, title, options, required, active FROM survey_questions
     ${includeInactive ? "" : "WHERE active"} ORDER BY position, id`,
  );
}

export async function myAnswers(participantId: number): Promise<Record<number, Answer>> {
  const rows = await query<{ question_id: number; answer: Answer }>(`SELECT question_id, answer FROM survey_answers WHERE participant_id = $1`, [
    participantId,
  ]);
  return Object.fromEntries(rows.map((r) => [r.question_id, r.answer]));
}

/** Validates one answer against its question; returns the cleaned value or an error message. */
export function cleanAnswer(q: Question, raw: unknown): { value: Answer } | { error: string } {
  const empty = raw === null || raw === undefined || raw === "" || (Array.isArray(raw) && raw.length === 0);
  if (empty) return q.required ? { error: `به سؤال «${q.title}» پاسخ دهید.` } : { value: null };
  switch (q.kind) {
    case "text":
    case "long": {
      const v = String(raw).trim().slice(0, q.kind === "text" ? 300 : 3000);
      return v || !q.required ? { value: v || null } : { error: `به سؤال «${q.title}» پاسخ دهید.` };
    }
    case "single":
      return q.options.includes(String(raw)) ? { value: String(raw) } : { error: "گزینه نامعتبر" };
    case "multi": {
      const arr = (Array.isArray(raw) ? raw : [raw]).map(String).filter((x) => q.options.includes(x));
      return arr.length || !q.required ? { value: arr } : { error: `به سؤال «${q.title}» پاسخ دهید.` };
    }
    case "scale": {
      const n = Math.round(Number(raw));
      return n >= 1 && n <= 5 ? { value: n } : { error: "عدد ۱ تا ۵" };
    }
  }
}

export async function responses() {
  const [questions, rows] = await Promise.all([
    listQuestions(true),
    query<{ participant_id: number; name: string; unit: string | null; question_id: number; answer: Answer; updated_at: string }>(
      `SELECT a.participant_id, p.name, p.unit, a.question_id, a.answer, a.updated_at
       FROM survey_answers a JOIN participants p ON p.id = a.participant_id
       ORDER BY a.updated_at DESC`,
    ),
  ]);
  const people = new Map<number, { id: number; name: string; unit: string | null; answers: Record<number, Answer>; at: string }>();
  for (const r of rows) {
    const e = people.get(r.participant_id) ?? { id: r.participant_id, name: r.name, unit: r.unit, answers: {}, at: r.updated_at };
    e.answers[r.question_id] = r.answer;
    people.set(r.participant_id, e);
  }
  return { questions, people: [...people.values()] };
}

export const formatAnswer = (a: Answer) => (a === null || a === undefined ? "" : Array.isArray(a) ? a.join("، ") : String(a));
