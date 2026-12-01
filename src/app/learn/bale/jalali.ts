// Jalali (Persian) calendar + Tehran time helpers. Pure functions, used on server and client.
// Iran has had no daylight saving since 2022: Asia/Tehran is always UTC+03:30.

export const TEHRAN_OFFSET_MIN = 210;
export const MONTHS = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"];
// index = JS getUTCDay() (0 = Sunday)
export const WEEKDAYS = ["یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنج‌شنبه", "جمعه", "شنبه"];
// Persian week order starting Saturday, as JS day numbers
export const WEEK_ORDER = [6, 0, 1, 2, 3, 4, 5];

const div = (a: number, b: number) => Math.floor(a / b);

export function g2j(gy: number, gm: number, gd: number): [number, number, number] {
  const gdm = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  const gy2 = gm > 2 ? gy + 1 : gy;
  let days = 355666 + 365 * gy + div(gy2 + 3, 4) - div(gy2 + 99, 100) + div(gy2 + 399, 400) + gd + gdm[gm - 1];
  let jy = -1595 + 33 * div(days, 12053);
  days %= 12053;
  jy += 4 * div(days, 1461);
  days %= 1461;
  if (days > 365) {
    jy += div(days - 1, 365);
    days = (days - 1) % 365;
  }
  const jm = days < 186 ? 1 + div(days, 31) : 7 + div(days - 186, 30);
  const jd = 1 + (days < 186 ? days % 31 : (days - 186) % 30);
  return [jy, jm, jd];
}

export function j2g(jy: number, jm: number, jd: number): [number, number, number] {
  jy += 1595;
  let days = -355668 + 365 * jy + div(jy, 33) * 8 + div((jy % 33) + 3, 4) + jd + (jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186);
  let gy = 400 * div(days, 146097);
  days %= 146097;
  if (days > 36524) {
    gy += 100 * div(--days, 36524);
    days %= 36524;
    if (days >= 365) days++;
  }
  gy += 4 * div(days, 1461);
  days %= 1461;
  if (days > 365) {
    gy += div(days - 1, 365);
    days = (days - 1) % 365;
  }
  let gd = days + 1;
  const leap = (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0;
  const sal = [0, 31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let gm = 0;
  for (gm = 0; gm < 13 && gd > sal[gm]; gm++) gd -= sal[gm];
  return [gy, gm, gd];
}

export function jMonthLength(jy: number, jm: number) {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  // Esfand: 30 days in leap years (when 1 Farvardin of next year is 30 days after 1 Esfand)
  const [a, b, c] = j2g(jy, 12, 1);
  const [d, e, f] = j2g(jy + 1, 1, 1);
  return Math.round((Date.UTC(d, e - 1, f) - Date.UTC(a, b - 1, c)) / 86_400_000);
}

/** Tehran wall-clock parts of an instant. */
export function tehranParts(date: Date) {
  const t = new Date(date.getTime() + TEHRAN_OFFSET_MIN * 60_000);
  const [jy, jm, jd] = g2j(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
  return { jy, jm, jd, h: t.getUTCHours(), mi: t.getUTCMinutes(), weekday: t.getUTCDay(), gy: t.getUTCFullYear(), gm: t.getUTCMonth() + 1, gd: t.getUTCDate() };
}

/** Instant for a Tehran wall-clock Jalali date/time. */
export function fromJalali(jy: number, jm: number, jd: number, h = 0, mi = 0): Date {
  const [gy, gm, gd] = j2g(jy, jm, jd);
  return new Date(Date.UTC(gy, gm - 1, gd, h, mi) - TEHRAN_OFFSET_MIN * 60_000);
}

const pad = (n: number) => String(n).padStart(2, "0");
export const jalaliStr = (jy: number, jm: number, jd: number) => `${jy}/${pad(jm)}/${pad(jd)}`;

export function formatFa(date: Date, withTime = true) {
  const p = tehranParts(date);
  const s = `${WEEKDAYS[p.weekday]} ${p.jd} ${MONTHS[p.jm - 1]} ${p.jy}${withTime ? ` ساعت ${pad(p.h)}:${pad(p.mi)}` : ""}`;
  return s.replace(/\d/g, (c) => "۰۱۲۳۴۵۶۷۸۹"[Number(c)]);
}

export function isoTehran(date: Date) {
  const p = tehranParts(date);
  return `${p.gy}-${pad(p.gm)}-${pad(p.gd)}T${pad(p.h)}:${pad(p.mi)}:00+03:30`;
}

/** The line we inject into every LLM call so it can resolve "tomorrow", "next Saturday", ... */
export function contextLine(now: Date) {
  const p = tehranParts(now);
  return `زمان فعلی (به وقت تهران): ${WEEKDAYS[p.weekday]} ${jalaliStr(p.jy, p.jm, p.jd)} ساعت ${pad(p.h)}:${pad(p.mi)} — معادل میلادی ${isoTehran(now)}`;
}

const FA = "۰۱۲۳۴۵۶۷۸۹";
export const enDigits = (s: string) => s.replace(/[۰-۹٠-٩]/g, (c) => String(FA.indexOf(c) >= 0 ? FA.indexOf(c) : "٠١٢٣٤٥٦٧٨٩".indexOf(c)));
export const faDigits = (s: string | number) => String(s).replace(/\d/g, (c) => FA[Number(c)]);

/** Parses "1405/09/18", "۱۴۰۵-۹-۱۸" → [y, m, d] or null. */
export function parseJalali(s: string | null | undefined): [number, number, number] | null {
  if (!s) return null;
  const m = enDigits(s).match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (mo < 1 || mo > 12 || d < 1 || d > jMonthLength(y, mo)) return null;
  return [y, mo, d];
}

/** Parses "07:30", "۱۰" → [h, m] or null when invalid. */
export function parseTime(s: string | null | undefined): [number, number] | null {
  if (!s) return null;
  const m = enDigits(s).match(/^\s*(\d{1,2})(?::(\d{1,2}))?\s*$/);
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2] ?? 0);
  return h >= 0 && h <= 23 && mi >= 0 && mi <= 59 ? [h, mi] : null;
}

const WEEKDAY_ALIASES: [RegExp, number][] = [
  [/^(شنبه|saturday|sat|6)$/i, 6],
  [/^(یکشنبه|يكشنبه|sunday|sun|0)$/i, 0],
  [/^(دوشنبه|monday|mon|1)$/i, 1],
  [/^(سه\s*شنبه|سه‌شنبه|tuesday|tue|2)$/i, 2],
  [/^(چهارشنبه|wednesday|wed|3)$/i, 3],
  [/^(پنج\s*شنبه|پنج‌شنبه|پنجشنبه|thursday|thu|4)$/i, 4],
  [/^(جمعه|friday|fri|5)$/i, 5],
];
export function weekdayOf(s: string): number | null {
  const t = s.replace(/[‌]/g, "").replace(/ي/g, "ی").trim();
  for (const [re, n] of WEEKDAY_ALIASES) if (re.test(t) || re.test(t.replace(/\s+/g, ""))) return n;
  return null;
}

export type Repeat = { kind: "none" } | { kind: "daily" } | { kind: "weekly"; weekday: number } | { kind: "monthly"; day: number };

export function parseRepeat(s: string | null | undefined): Repeat {
  const t = enDigits(String(s ?? "none")).trim().toLowerCase();
  if (!t || t === "none" || t === "null") return { kind: "none" };
  if (t.startsWith("daily")) return { kind: "daily" };
  const w = t.match(/^weekly\s*:\s*(.+)$/);
  if (w) {
    const d = weekdayOf(w[1]);
    return d === null ? { kind: "none" } : { kind: "weekly", weekday: d };
  }
  const mo = t.match(/^monthly\s*:\s*(\d{1,2})$/);
  if (mo && Number(mo[1]) >= 1 && Number(mo[1]) <= 31) return { kind: "monthly", day: Number(mo[1]) };
  return { kind: "none" };
}

export function repeatLabel(r: Repeat) {
  switch (r.kind) {
    case "daily":
      return "هر روز";
    case "weekly":
      return `هر ${WEEKDAYS[r.weekday]}`;
    case "monthly":
      return `روز ${faDigits(r.day)} هر ماه`;
    default:
      return "یک‌بار";
  }
}

/** Next occurrence after `from` for a repeating reminder (keeps the same Tehran wall-clock time). */
export function nextOccurrence(from: Date, r: Repeat): Date | null {
  const p = tehranParts(from);
  switch (r.kind) {
    case "daily":
      return new Date(from.getTime() + 86_400_000);
    case "weekly":
      return new Date(from.getTime() + 7 * 86_400_000);
    case "monthly": {
      let [y, m] = [p.jy, p.jm + 1];
      if (m > 12) [y, m] = [y + 1, 1];
      return fromJalali(y, m, Math.min(r.day, jMonthLength(y, m)), p.h, p.mi);
    }
    default:
      return null;
  }
}
