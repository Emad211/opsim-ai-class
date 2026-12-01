import "server-only";
import { query } from "./db";

// ---------- Sections (each competition / part of the site) ----------
export const SECTIONS = {
  image: { title: "مسابقه پرامپت تصویر", href: "/challenge" },
  extract: { title: "مسابقه استخراج از سند", href: "/extract" },
  survey: { title: "پرسشنامه", href: "/survey" },
  meeting: { title: "کارگاه دستیار صورت‌جلسه", href: "/learn/meeting" },
  bale: { title: "کارگاه ربات یادآور بله", href: "/learn/bale" },
} as const;
export type SectionKey = keyof typeof SECTIONS;

/** enabled = instructor switch; endsAt = optional deadline (ISO). Past deadline → closed. */
export type SectionState = { enabled: boolean; endsAt: string | null };

const DEFAULT_SECTION: SectionState = { enabled: true, endsAt: null };

// ---------- Limits the instructor can tune ----------
export type Limits = {
  imageAttempts: number;
  imageGenerations: number;
  extractAttempts: number;
  extractSampleDocs: number;
  extractFullRuns: number;
  extractPromptWeight: number; // % of the extraction score that comes from prompt quality
};
export const DEFAULT_LIMITS: Limits = {
  imageAttempts: 5,
  imageGenerations: 10,
  extractAttempts: 5,
  extractSampleDocs: 4,
  extractFullRuns: 1,
  extractPromptWeight: 30,
};
export const LIMIT_RANGES: Record<keyof Limits, [number, number, string]> = {
  imageAttempts: [1, 20, "فرصت پرامپت برای هر تصویر"],
  imageGenerations: [0, 50, "سقف ساخت تصویر برای هر نفر"],
  extractAttempts: [1, 20, "فرصت پرامپت استخراج"],
  extractSampleDocs: [1, 10, "تعداد سند نمونه در هر اجرا"],
  extractFullRuns: [0, 5, "دفعات استخراج کامل (همه اسناد) برای هر نفر"],
  extractPromptWeight: [0, 100, "سهم کیفیت پرامپت از نمره استخراج (٪)"],
};

async function readAll(): Promise<Map<string, string>> {
  const rows = await query<{ key: string; value: string }>(`SELECT key, value FROM settings`);
  return new Map(rows.map((r) => [r.key, r.value]));
}

export async function writeSetting(key: string, value: unknown) {
  await query(
    `INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
    [key, JSON.stringify(value)],
  );
}

function parse<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return { ...fallback, ...JSON.parse(raw) };
  } catch {
    return fallback;
  }
}

export async function getSection(key: SectionKey): Promise<SectionState> {
  const all = await readAll();
  // Backward compatibility with the first open/closed switch of the image challenge.
  if (key === "image" && !all.has("section:image") && all.get("image_challenge") === "closed") return { enabled: false, endsAt: null };
  return parse(all.get(`section:${key}`), DEFAULT_SECTION);
}

export async function getAllSections(): Promise<Record<SectionKey, SectionState>> {
  const all = await readAll();
  const out = {} as Record<SectionKey, SectionState>;
  for (const k of Object.keys(SECTIONS) as SectionKey[]) {
    out[k] = parse(all.get(`section:${k}`), DEFAULT_SECTION);
    if (k === "image" && !all.has("section:image") && all.get("image_challenge") === "closed") out[k] = { enabled: false, endsAt: null };
  }
  return out;
}

export const setSection = (key: SectionKey, s: SectionState) => writeSetting(`section:${key}`, s);

/** Open = enabled and (no deadline or deadline in the future). */
export function sectionOpen(s: SectionState, now = Date.now()) {
  return s.enabled && (!s.endsAt || new Date(s.endsAt).getTime() > now);
}

export async function isSectionOpen(key: SectionKey) {
  return sectionOpen(await getSection(key));
}

export async function getLimits(): Promise<Limits> {
  return parse((await readAll()).get("limits"), DEFAULT_LIMITS);
}

export async function setLimits(patch: Partial<Limits>) {
  const cur = await getLimits();
  const next = { ...cur };
  for (const [k, [min, max]] of Object.entries(LIMIT_RANGES) as [keyof Limits, [number, number, string]][]) {
    if (patch[k] === undefined) continue;
    const v = Math.round(Number(patch[k]));
    if (Number.isFinite(v)) next[k] = Math.min(max, Math.max(min, v));
  }
  await writeSetting("limits", next);
  return next;
}

export async function getJSONSetting<T>(key: string, fallback: T): Promise<T> {
  return parse((await readAll()).get(key), fallback);
}
