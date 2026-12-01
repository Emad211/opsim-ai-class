const FA = "۰۱۲۳۴۵۶۷۸۹";
const AR = "٠١٢٣٤٥٦٧٨٩";

export function toEnDigits(s: string): string {
  return s.replace(/[۰-۹٠-٩]/g, (c) => {
    const i = FA.indexOf(c);
    return String(i >= 0 ? i : AR.indexOf(c));
  });
}

/** Returns 09xxxxxxxxx or null. Accepts +98, 0098, 98, 9xxxxxxxxx and Persian digits. */
export function normalizePhone(input: string): string | null {
  let d = toEnDigits(input).replace(/\D/g, "");
  if (d.startsWith("0098")) d = d.slice(4);
  else if (d.startsWith("98") && d.length === 12) d = d.slice(2);
  if (d.startsWith("0")) d = d.slice(1);
  return /^9\d{9}$/.test(d) ? "0" + d : null;
}

export function normalizeCode(input: string): string | null {
  const d = toEnDigits(input).replace(/\D/g, "");
  return d.length >= 4 && d.length <= 10 ? d : null;
}

/** Loose key for matching a typed name to the roster: ignores spaces, ZWNJ, diacritics and Arabic/Persian letter variants. */
export function nameKey(input: string): string {
  return input
    .normalize("NFKC")
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/[ً-ْٰـ]/g, "")
    .replace(/[\s‌‍.\-_]/g, "");
}

export function cleanText(input: unknown, max = 80): string {
  return String(input ?? "")
    .normalize("NFKC")
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}
