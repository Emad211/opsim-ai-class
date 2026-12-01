import "server-only";
import { chatJSON } from "./ai";
import { query } from "./db";
import {
  contextLine,
  formatFa,
  fromJalali,
  jalaliStr,
  nextOccurrence,
  parseJalali,
  parseRepeat,
  parseTime,
  repeatLabel,
  tehranParts,
  type Repeat,
} from "@/app/learn/bale/jalali";

// ================= The JSON contract between the LLM and our code =================
export type Parsed = {
  intent: "create" | "list" | "delete" | "unknown";
  title: string | null;
  date_jalali: string | null;
  time: string | null;
  relative_minutes: number | null;
  repeat: string;
  remind_before_minutes: number;
  needs_clarification: boolean;
  question: string | null;
};

export const PARSE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["intent", "title", "date_jalali", "time", "relative_minutes", "repeat", "remind_before_minutes", "needs_clarification", "question"],
  properties: {
    intent: { type: "string", enum: ["create", "list", "delete", "unknown"] },
    title: { type: ["string", "null"] },
    date_jalali: { type: ["string", "null"] },
    time: { type: ["string", "null"] },
    relative_minutes: { type: ["number", "null"] },
    repeat: { type: "string" },
    remind_before_minutes: { type: "number" },
    needs_clarification: { type: "boolean" },
    question: { type: ["string", "null"] },
  },
};

export const DEFAULT_PROMPT = `تو مغز یک ربات یادآور در پیام‌رسان بله هستی. کاربر به فارسی محاوره‌ای می‌نویسد و تو باید پیامش را به یک JSON دقیق تبدیل کنی.

در هر پیام، «زمان فعلی به وقت تهران» به تو داده می‌شود. تاریخ‌های نسبی (فردا، پس‌فردا، شنبه بعد، دو ساعت دیگه) را از روی همین زمان حساب کن.

فیلدها:
- intent: یکی از create (ثبت یادآوری)، list (نمایش یادآوری‌ها)، delete (حذف یادآوری)، unknown
- title: موضوع کوتاه یادآوری، بدون کلمه‌های «یادم بنداز» و زمان (مثلاً «جلسه HSE»)
- date_jalali: تاریخ شمسی به شکل 1405/09/18 یا null
- time: ساعت ۲۴ساعته به شکل HH:MM یا null
- relative_minutes: اگر کاربر گفت «X دقیقه/ساعت دیگه»، تعداد دقیقه؛ وگرنه null
- repeat: none یا daily یا weekly:<روز هفته به فارسی> یا monthly:<روز ماه>
- remind_before_minutes: اگر گفت «یه روز قبلش» یا «نیم ساعت قبل»، چند دقیقه زودتر؛ وگرنه 0
- needs_clarification و question: اگر موضوع یا زمان نامشخص یا نامعتبر بود (مثل «ساعت ۳» بدون موضوع، یا ساعت ۲۵)، true و یک سؤال کوتاه فارسی بپرس.

قواعد: ارقام انگلیسی. «صبح» یعنی قبل از ظهر و «عصر/بعدازظهر» یعنی بعد از ظهر. اگر فقط تاریخ گفت و ساعت نگفت، time را 09:00 بگذار. حدس نزن؛ اگر مطمئن نیستی سؤال بپرس.`;

// ================= Test bench: a fixed "now" so everyone gets the same expected answers =================
export const BENCH_NOW = fromJalali(1405, 9, 10, 9, 0); // سه‌شنبه ۱۰ آذر ۱۴۰۵، ساعت ۰۹:۰۰ تهران

type Expect =
  | { intent: "create"; due: Date[]; repeat?: Repeat["kind"]; alsoOkClarify?: boolean }
  | { intent: "list" }
  | { intent: "delete"; titleHas: string }
  | { clarify: true };

export const TESTS: { id: string; text: string; expect: Expect; explain: string }[] = [
  { id: "t1", text: "پس‌فردا ساعت ۱۰ جلسه HSE رو یادم بنداز", expect: { intent: "create", due: [fromJalali(1405, 9, 12, 10, 0)] }, explain: "پس‌فردا = پنج‌شنبه ۱۲ آذر، ساعت ۱۰:۰۰" },
  { id: "t2", text: "هر شنبه ساعت ۷ صبح بازدید نوار ۴", expect: { intent: "create", due: [fromJalali(1405, 9, 14, 7, 0)], repeat: "weekly" }, explain: "تکرار هفتگی شنبه‌ها؛ اولین بار شنبه ۱۴ آذر ساعت ۰۷:۰۰" },
  { id: "t3", text: "۱۸ آذر ۶ صبح توقف کوره‌ست، یه روز قبلش یادم بنداز", expect: { intent: "create", due: [fromJalali(1405, 9, 17, 6, 0)] }, explain: "رویداد ۱۸ آذر ۰۶:۰۰، یادآوری یک روز قبل: ۱۷ آذر ۰۶:۰۰ (remind_before_minutes = 1440)" },
  { id: "t4", text: "دو ساعت دیگه زنگ بزنم به مهندس کریمی", expect: { intent: "create", due: [fromJalali(1405, 9, 10, 11, 0)] }, explain: "زمان نسبی: relative_minutes = 120 → امروز ساعت ۱۱:۰۰" },
  {
    id: "t5",
    text: "آخر هفته گزارش تولید رو بفرستم",
    expect: { intent: "create", due: [fromJalali(1405, 9, 12, 9, 0), fromJalali(1405, 9, 13, 9, 0)], alsoOkClarify: true },
    explain: "آخر هفته = پنج‌شنبه ۱۲ یا جمعه ۱۳ آذر (ساعت پیش‌فرض ۰۹:۰۰)؛ پرسیدن سؤال هم قابل قبول است",
  },
  { id: "t6", text: "ساعت ۳", expect: { clarify: true }, explain: "نه موضوع دارد نه معلوم است ۳ صبح یا عصر → باید سؤال بپرسد" },
  { id: "t7", text: "یادآوری‌هامو نشون بده", expect: { intent: "list" }, explain: "درخواست فهرست → intent = list" },
  { id: "t8", text: "یادآوری جلسه HSE رو پاک کن", expect: { intent: "delete", titleHas: "hse" }, explain: "حذف → intent = delete و title شامل «HSE»" },
  { id: "t9", text: "ساعت ۲۵ جلسه داریم", expect: { clarify: true }, explain: "ساعت ۲۵ نامعتبر است → نباید یادآوری ثبت شود؛ باید سؤال بپرسد" },
  { id: "t10", text: "فردا صبح زود", expect: { clarify: true }, explain: "موضوع یادآوری گفته نشده → باید بپرسد «چه چیزی را یادآوری کنم؟»" },
  {
    id: "t11",
    text: "روز اول هر ماه ساعت ۸ بازرسی کپسول‌های آتش‌نشانی",
    expect: { intent: "create", due: [fromJalali(1405, 10, 1, 8, 0)], repeat: "monthly" },
    explain: "تکرار ماهانه روز ۱؛ اولین بار ۱ دی ۱۴۰۵ ساعت ۰۸:۰۰",
  },
];

// ================= From JSON to an exact instant (code, not the LLM, does the date math) =================
export type Resolved = { ok: true; due: Date; repeat: Repeat } | { ok: false; reason: string };

export function resolve(p: Parsed, now: Date): Resolved {
  if (p.intent !== "create") return { ok: false, reason: "not-create" };
  if (p.needs_clarification) return { ok: false, reason: "clarify" };
  if (!p.title?.trim()) return { ok: false, reason: "موضوع یادآوری خالی است" };
  const repeat = parseRepeat(p.repeat);
  const before = Math.max(0, Math.min(60 * 24 * 60, Number(p.remind_before_minutes) || 0)) * 60_000;
  let event: Date;
  if (p.relative_minutes !== null && p.relative_minutes !== undefined && Number(p.relative_minutes) > 0) {
    event = new Date(now.getTime() + Number(p.relative_minutes) * 60_000);
  } else {
    const t = p.time ? parseTime(p.time) : [9, 0];
    if (!t) return { ok: false, reason: `ساعت «${p.time}» نامعتبر است` };
    const n = tehranParts(now);
    let d = parseJalali(p.date_jalali);
    if (p.date_jalali && !d) return { ok: false, reason: `تاریخ «${p.date_jalali}» نامعتبر است` };
    if (!d) {
      // No date: weekly → next matching weekday; monthly → next matching day; otherwise today (or tomorrow if passed)
      d = [n.jy, n.jm, n.jd];
      if (repeat.kind === "weekly") {
        for (let i = 0; i < 8; i++) {
          const c = fromJalali(n.jy, n.jm, n.jd, t[0], t[1]);
          const cand = new Date(c.getTime() + i * 86_400_000);
          const cp = tehranParts(cand);
          if (cp.weekday === repeat.weekday && cand > now) {
            d = [cp.jy, cp.jm, cp.jd];
            break;
          }
        }
      } else if (repeat.kind === "monthly") {
        let cand = fromJalali(n.jy, n.jm, Math.min(repeat.day, 29), t[0], t[1]);
        if (cand <= now) cand = nextOccurrence(cand, repeat)!;
        const cp = tehranParts(cand);
        d = [cp.jy, cp.jm, cp.jd];
      } else if (fromJalali(n.jy, n.jm, n.jd, t[0], t[1]) <= now) {
        const tm = tehranParts(new Date(now.getTime() + 86_400_000));
        d = [tm.jy, tm.jm, tm.jd];
      }
    }
    event = fromJalali(d[0], d[1], d[2], t[0], t[1]);
  }
  const due = new Date(event.getTime() - before);
  if (due.getTime() < now.getTime() - 60_000) return { ok: false, reason: `زمان ${formatFa(due)} گذشته است` };
  return { ok: true, due, repeat };
}

// ================= Running a participant's prompt =================
export async function parseMessage(systemPrompt: string, message: string, now: Date): Promise<Parsed> {
  const out = await chatJSON<Parsed>({
    task: "lab",
    system: systemPrompt,
    user: `${contextLine(now)}\nپیام کاربر: ${message}`,
    schemaName: "bale_parse",
    schema: PARSE_SCHEMA,
    timeoutMs: 60_000,
  });
  return {
    intent: ["create", "list", "delete", "unknown"].includes(out.intent) ? out.intent : "unknown",
    title: out.title ?? null,
    date_jalali: out.date_jalali ?? null,
    time: out.time ?? null,
    relative_minutes: typeof out.relative_minutes === "number" ? out.relative_minutes : null,
    repeat: String(out.repeat ?? "none"),
    remind_before_minutes: Number(out.remind_before_minutes) || 0,
    needs_clarification: Boolean(out.needs_clarification),
    question: out.question ?? null,
  };
}

export type BenchResult = { id: string; text: string; parsed: Parsed | null; due: string | null; dueFa: string | null; pass: boolean; why: string; explain: string; error?: string };

function check(t: (typeof TESTS)[number], p: Parsed): { pass: boolean; why: string; due: Date | null } {
  const r = resolve(p, BENCH_NOW);
  const due = r.ok ? r.due : null;
  const e = t.expect;
  if ("clarify" in e) {
    if (p.needs_clarification && p.question) return { pass: true, why: "درست: سؤال پرسید و چیزی ثبت نکرد", due };
    if (!r.ok && p.intent === "create") return { pass: true, why: `ثبت نشد (${r.reason}) ولی بهتر بود سؤال بپرسد`, due };
    return { pass: false, why: due ? `نباید ثبت می‌شد، ولی برای ${formatFa(due)} ثبت شد` : "باید سؤال روشن‌کننده می‌پرسید", due };
  }
  if (e.intent === "list") return { pass: p.intent === "list", why: p.intent === "list" ? "درست" : `intent باید list باشد، شد ${p.intent}`, due };
  if (e.intent === "delete") {
    const ok = p.intent === "delete" && (p.title ?? "").toLowerCase().includes(e.titleHas);
    return { pass: ok, why: ok ? "درست" : p.intent !== "delete" ? `intent باید delete باشد، شد ${p.intent}` : "title باید موضوع یادآوری را داشته باشد", due };
  }
  if (e.alsoOkClarify && p.needs_clarification && p.question) return { pass: true, why: "قابل قبول: سؤال پرسید", due };
  if (p.intent !== "create") return { pass: false, why: `intent باید create باشد، شد ${p.intent}`, due };
  if (!r.ok) return { pass: false, why: r.reason === "clarify" ? "اینجا اطلاعات کافی بود؛ نباید سؤال می‌پرسید" : r.reason, due };
  const hit = e.due.some((d) => Math.abs(d.getTime() - r.due.getTime()) < 60_000);
  if (!hit) return { pass: false, why: `زمان محاسبه‌شده ${formatFa(r.due)} است`, due };
  if (e.repeat && r.repeat.kind !== e.repeat) return { pass: false, why: `زمان درست است ولی تکرار باید ${e.repeat} باشد (شد ${r.repeat.kind})`, due };
  return { pass: true, why: "درست", due };
}

async function pool<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (i < items.length) {
        const k = i++;
        out[k] = await fn(items[k]);
      }
    }),
  );
  return out;
}

export async function runBench(systemPrompt: string): Promise<BenchResult[]> {
  return pool(TESTS, 3, async (t) => {
    try {
      const parsed = await parseMessage(systemPrompt, t.text, BENCH_NOW);
      const c = check(t, parsed);
      return { id: t.id, text: t.text, parsed, due: c.due?.toISOString() ?? null, dueFa: c.due ? formatFa(c.due) : null, pass: c.pass, why: c.why, explain: t.explain };
    } catch (e) {
      return { id: t.id, text: t.text, parsed: null, due: null, dueFa: null, pass: false, why: "مدل پاسخ نداد", explain: t.explain, error: e instanceof Error ? e.message.slice(0, 200) : "error" };
    }
  });
}

// ================= Saved prompt + simulator =================
export async function savedPrompt(participantId: number): Promise<string> {
  const [r] = await query<{ prompt: string }>(
    `SELECT prompt FROM lab_runs WHERE participant_id = $1 AND lab = 'bale' AND step = 'prompt' ORDER BY created_at DESC LIMIT 1`,
    [participantId],
  );
  return r?.prompt || DEFAULT_PROMPT;
}

export type Reminder = { id: number; title: string; due_at: string; repeat: string | null; source: string | null; fired_at: string | null };

export async function listReminders(participantId: number, includeFired = true) {
  return query<Reminder>(
    `SELECT id, title, due_at, repeat, source, fired_at FROM bale_reminders WHERE participant_id = $1 ${includeFired ? "" : "AND fired_at IS NULL"} ORDER BY due_at`,
    [participantId],
  );
}

const norm = (s: string) => s.replace(/[‌\s]+/g, "").replace(/ي/g, "ی").replace(/ك/g, "ک").toLowerCase();

/** One message through the participant's pipeline: prompt → JSON → resolve → DB → bot reply. */
export async function simulate(participantId: number, message: string, now: Date) {
  const prompt = await savedPrompt(participantId);
  const parsed = await parseMessage(prompt, message, now);
  let reply: string;
  let created: Reminder | null = null;
  if (parsed.needs_clarification) {
    reply = `🤔 ${parsed.question || "می‌شه دقیق‌تر بگید چی و چه زمانی یادآوری کنم؟"}`;
  } else if (parsed.intent === "list") {
    const list = await listReminders(participantId, false);
    reply = list.length
      ? `📋 یادآوری‌های فعال شما:\n${list.map((r, i) => `${i + 1}. ${r.title} — ${formatFa(new Date(r.due_at))}${r.repeat && r.repeat !== "none" ? ` (${repeatLabel(parseRepeat(r.repeat))})` : ""}`).join("\n")}`
      : "📭 یادآوری فعالی ندارید.";
  } else if (parsed.intent === "delete") {
    const list = await listReminders(participantId, false);
    const key = norm(parsed.title ?? "");
    const hit = key ? list.find((r) => norm(r.title).includes(key) || key.includes(norm(r.title))) : undefined;
    if (hit) {
      await query(`DELETE FROM bale_reminders WHERE id = $1 AND participant_id = $2`, [hit.id, participantId]);
      reply = `🗑️ یادآوری «${hit.title}» حذف شد.`;
    } else reply = `یادآوری‌ای با موضوع «${parsed.title ?? ""}» پیدا نکردم.`;
  } else if (parsed.intent === "create") {
    const r = resolve(parsed, now);
    if (!r.ok) reply = `⚠️ نتوانستم ثبت کنم: ${r.reason}`;
    else {
      const repeat = r.repeat.kind === "none" ? "none" : parsed.repeat;
      [created] = await query<Reminder>(
        `INSERT INTO bale_reminders (participant_id, title, due_at, repeat, source, parsed) VALUES ($1,$2,$3,$4,$5,$6)
         RETURNING id, title, due_at, repeat, source, fired_at`,
        [participantId, parsed.title!.slice(0, 200), r.due.toISOString(), repeat, message.slice(0, 500), JSON.stringify(parsed)],
      );
      reply = `✅ ثبت شد: «${parsed.title}»\n🗓️ ${formatFa(r.due)}${r.repeat.kind !== "none" ? `\n🔁 ${repeatLabel(r.repeat)}` : ""}`;
    }
  } else {
    reply = "من ربات یادآور هستم 🙂 مثلاً بنویسید: «فردا ساعت ۱۰ جلسه تولید رو یادم بنداز».";
  }
  await query(`INSERT INTO lab_runs (participant_id, lab, step, prompt, output, meta) VALUES ($1,'bale','sim',$2,$3,$4)`, [
    participantId,
    message.slice(0, 500),
    reply,
    JSON.stringify({ parsed, now: now.toISOString() }),
  ]);
  return { parsed, reply, created };
}

/** Scheduler tick: fires every due reminder at the (simulated) time `now`; repeating ones get their next date. */
export async function tick(participantId: number, now: Date) {
  const due = await query<Reminder>(
    `SELECT id, title, due_at, repeat, source, fired_at FROM bale_reminders
     WHERE participant_id = $1 AND fired_at IS NULL AND due_at <= $2 ORDER BY due_at LIMIT 50`,
    [participantId, now.toISOString()],
  );
  const fired: { title: string; at: string; atFa: string; next: string | null }[] = [];
  for (const r of due) {
    await query(`UPDATE bale_reminders SET fired_at = $2 WHERE id = $1`, [r.id, now.toISOString()]);
    const rep = parseRepeat(r.repeat);
    let next = r.repeat ? nextOccurrence(new Date(r.due_at), rep) : null;
    while (next && next <= now) next = nextOccurrence(next, rep); // skip occurrences already passed
    if (next)
      await query(`INSERT INTO bale_reminders (participant_id, title, due_at, repeat, source, parsed) VALUES ($1,$2,$3,$4,$5,'{}')`, [
        participantId,
        r.title,
        next.toISOString(),
        r.repeat,
        r.source,
      ]);
    fired.push({ title: r.title, at: r.due_at, atFa: formatFa(new Date(r.due_at)), next: next ? formatFa(next) : null });
  }
  return fired;
}

export const describeNow = (now: Date) => {
  const p = tehranParts(now);
  return { jalali: jalaliStr(p.jy, p.jm, p.jd), fa: formatFa(now), context: contextLine(now) };
};
