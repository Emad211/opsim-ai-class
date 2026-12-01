// Parsing a participant's free-form extraction output into rows, and scoring cells against the answer key.
// Pure functions (no server deps) so they can be unit-tested.

export type ColumnKey =
  | "license_no"
  | "license_date"
  | "mine_name"
  | "province"
  | "holder_name"
  | "mobile"
  | "landline"
  | "mineral"
  | "annual_extraction"
  | "avg_grade";

type Kind = "id" | "date" | "text" | "province" | "phone" | "landline" | "number" | "mineral";

export const COLUMNS: { key: ColumnKey; label: string; kind: Kind; hint: string; aliases: string[] }[] = [
  { key: "license_no", label: "شماره پروانه", kind: "id", hint: "عدد بالای سند", aliases: ["شماره پروانه", "شماره مجوز", "license no", "license number", "licence no", "license_no", "permit number"] },
  { key: "license_date", label: "تاریخ پروانه", kind: "date", hint: "مثل 1397/05/18", aliases: ["تاریخ پروانه", "تاریخ صدور", "تاریخ", "license date", "date", "issue date", "license_date"] },
  { key: "mine_name", label: "نام معدن", kind: "text", hint: "زیر عنوان سند", aliases: ["نام معدن", "معدن", "mine name", "mine", "mine_name"] },
  { key: "province", label: "استان", kind: "province", hint: "استان صادرکننده", aliases: ["استان", "province", "state"] },
  { key: "holder_name", label: "دارنده پروانه", kind: "text", hint: "شخص یا شرکت", aliases: ["دارنده پروانه", "دارنده", "نام دارنده", "بهره بردار", "بهره‌بردار", "شرکت", "holder", "owner", "holder name", "holder_name", "company"] },
  { key: "mobile", label: "تلفن همراه", kind: "phone", hint: "09xxxxxxxxx", aliases: ["تلفن همراه", "موبایل", "همراه", "شماره همراه", "mobile", "cell", "cell phone", "cell-phone", "cellphone"] },
  { key: "landline", label: "تلفن ثابت", kind: "landline", hint: "با کد شهر", aliases: ["تلفن ثابت", "ثابت", "تلفن", "landline", "tel", "tell-phone", "telephone", "phone"] },
  { key: "mineral", label: "ماده معدنی (آهن)", kind: "mineral", hint: "مگنتیت یا هماتیت", aliases: ["ماده معدنی", "نوع ماده", "کانی", "mineral", "mineral type", "mineral_type", "ماده"] },
  { key: "annual_extraction", label: "استخراج سالیانه (تن)", kind: "number", hint: "عدد بدون جداکننده", aliases: ["استخراج سالیانه", "استخراج سالانه", "استخراج", "annual extraction", "extraction", "annual_extraction", "ظرفیت"] },
  { key: "avg_grade", label: "عیار میانگین (٪)", kind: "number", hint: "فقط عدد", aliases: ["عیار میانگین", "عیار", "grade", "avg grade", "average grade", "avg_grade", "fe"] },
];

// ---------- normalization ----------
const FA = "۰۱۲۳۴۵۶۷۸۹";
const AR = "٠١٢٣٤٥٦٧٨٩";
export function enDigits(s: string) {
  return s.replace(/[۰-۹٠-٩]/g, (c) => String(FA.indexOf(c) >= 0 ? FA.indexOf(c) : AR.indexOf(c)));
}
export function normText(s: string) {
  return enDigits(String(s ?? ""))
    .normalize("NFKC")
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/[ً-ْٰـ]/g, "")
    .replace(/[\s‌‍"'«»().,،:؛\-_/\\]+/g, "")
    .toLowerCase();
}
const digits = (s: string) => enDigits(String(s ?? "")).replace(/\D/g, "");

function num(s: string): number | null {
  const t = enDigits(String(s ?? ""))
    .replace(/[٬,]/g, "")
    .replace(/٫/g, ".")
    .match(/-?\d+(\.\d+)?/);
  return t ? Number(t[0]) : null;
}

function similarity(a: string, b: string) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const m = a.length, n = b.length;
  const dp = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return 1 - dp[n] / Math.max(m, n);
}

const MINERALS: [RegExp, string][] = [
  [/مگنتیت|magnetite|مانیتیت/i, "magnetite"],
  [/هماتیت|hematite|haematite/i, "hematite"],
  [/لیمونیت|limonite/i, "limonite"],
  [/گوتیت|goethite/i, "goethite"],
  [/سنگ ?آهن|iron ?ore|^آهن$|^iron$/i, "iron"],
];
function mineral(s: string) {
  const t = String(s ?? "").trim();
  for (const [re, v] of MINERALS) if (re.test(t)) return v;
  return normText(t);
}

function date(s: string) {
  const parts = enDigits(String(s ?? "")).match(/\d+/g);
  const compact = parts?.length === 1 && /^1[34]\d{6}$/.test(parts[0]) ? parts[0] : null; // 14010428
  if (compact) return `${compact.slice(0, 4)}/${compact.slice(4, 6)}/${compact.slice(6)}`;
  if (!parts || parts.length < 3) return digits(s);
  let [y, m, d] = parts;
  if (y.length !== 4 && parts[2]?.length === 4) [d, m, y] = parts; // 18/05/1397
  return `${y}/${m.padStart(2, "0")}/${d.padStart(2, "0")}`;
}

function phone(s: string) {
  let d = digits(s);
  if (d.startsWith("0098")) d = d.slice(4);
  else if (d.startsWith("98") && d.length === 12) d = d.slice(2);
  return d.replace(/^0+/, "");
}

/** Does a participant's cell match the expected value? */
export function cellMatches(kind: Kind, got: string | null | undefined, expected: string | number | null): boolean {
  const g = String(got ?? "").trim();
  const emptyWords = /^(-+|—|null|none|n\/?a|ندارد|نامشخص|خالی|-)$/i;
  if (expected === null || expected === "") return g === "" || emptyWords.test(g);
  if (!g || emptyWords.test(g)) return false;
  const e = String(expected);
  switch (kind) {
    case "id":
      return digits(g) === digits(e);
    case "date":
      return date(g) === date(e);
    case "phone":
    case "landline": {
      const a = phone(g), b = phone(e);
      return a.length >= 7 && (a === b || (a.length >= 8 && b.endsWith(a)) || (b.length >= 8 && a.endsWith(b)));
    }
    case "number": {
      const a = num(g), b = num(e);
      return a !== null && b !== null && Math.abs(a - b) < 1e-6;
    }
    case "mineral":
      return mineral(g) === mineral(e);
    case "province": {
      const a = normText(g).replace(/^استان/, ""), b = normText(e).replace(/^استان/, "");
      return a === b || similarity(a, b) >= 0.9;
    }
    case "text": {
      const a = normText(g).replace(/^(شرکت|معدن)/, ""), b = normText(e).replace(/^(شرکت|معدن)/, "");
      return a === b || (a.length >= 4 && (b.includes(a) || a.includes(b)) && Math.min(a.length, b.length) / Math.max(a.length, b.length) >= 0.45) || similarity(a, b) >= 0.85;
    }
  }
}

// ---------- parsing free-form model output ----------
export type Row = Partial<Record<ColumnKey, string>>;

function headerToKey(h: string): ColumnKey | null {
  const n = normText(h);
  if (!n) return null;
  let best: { key: ColumnKey; len: number } | null = null;
  for (const c of COLUMNS)
    for (const a of c.aliases) {
      const na = normText(a);
      // exact alias wins; otherwise the longest alias contained in the header
      if (n === na) return c.key;
      if (na.length >= 3 && n.includes(na) && (!best || na.length > best.len)) best = { key: c.key, len: na.length };
    }
  return best?.key ?? null;
}

function rowFromPairs(pairs: [string, unknown][]): Row {
  const row: Row = {};
  for (const [k, v] of pairs) {
    const key = headerToKey(k);
    if (key && row[key] === undefined && v !== undefined && typeof v !== "object") row[key] = v === null ? "" : String(v);
  }
  return row;
}

function fromJSON(text: string): Row[] | null {
  const m = text.match(/```(?:json)?\s*([\s\S]*?)```/) ?? null;
  const candidates = [m?.[1], text.slice(text.indexOf("["), text.lastIndexOf("]") + 1), text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)];
  for (const c of candidates) {
    if (!c || c.length < 2) continue;
    try {
      let v = JSON.parse(c);
      if (v && !Array.isArray(v) && typeof v === "object") {
        const arr = Object.values(v).find((x) => Array.isArray(x));
        v = arr && (arr as unknown[]).every((x) => x && typeof x === "object") ? arr : [v];
      }
      if (Array.isArray(v)) {
        const rows = v.filter((x) => x && typeof x === "object").map((x) => rowFromPairs(Object.entries(x)));
        if (rows.some((r) => Object.keys(r).length)) return rows;
      }
    } catch {}
  }
  return null;
}

function splitLine(line: string, sep: string) {
  let cells = line.split(sep).map((c) => c.trim());
  if (sep === "|") {
    if (cells[0] === "") cells = cells.slice(1);
    if (cells[cells.length - 1] === "") cells = cells.slice(0, -1);
  }
  return cells.map((c) => c.replace(/^["']|["']$/g, "").replace(/\*\*/g, "").trim());
}

function fromDelimited(text: string): Row[] | null {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (const sep of ["|", "\t", ",", "؛", ";"]) {
    const tableLines = lines.filter((l) => l.includes(sep) && !/^\|?\s*:?-{2,}/.test(l.replace(/\s/g, "")));
    if (tableLines.length < 2) continue;
    for (let h = 0; h < Math.min(3, tableLines.length - 1); h++) {
      const header = splitLine(tableLines[h], sep);
      const keys = header.map(headerToKey);
      if (keys.filter(Boolean).length < 2) continue;
      const rows = tableLines.slice(h + 1).map((l) => {
        const cells = splitLine(l, sep);
        const row: Row = {};
        keys.forEach((k, i) => {
          if (k && row[k] === undefined && cells[i] !== undefined) row[k] = cells[i];
        });
        return row;
      });
      const good = rows.filter((r) => Object.keys(r).length >= 2);
      if (good.length) return good;
    }
  }
  return null;
}

function fromKeyValue(text: string): Row[] | null {
  const pairs: [string, string][] = [];
  for (const line of text.split(/\r?\n/)) {
    const m = line.replace(/^[\s*\-•\d.)]+/, "").match(/^(.{2,40}?)\s*[:：]\s*(.*)$/);
    if (m) pairs.push([m[1].replace(/\*\*/g, ""), m[2].replace(/\*\*/g, "").trim()]);
  }
  const row = rowFromPairs(pairs);
  return Object.keys(row).length >= 2 ? [row] : null;
}

/** Turns whatever the model returned (JSON, markdown table, CSV/TSV, "key: value") into rows. */
export function parseOutput(text: string): { rows: Row[]; format: "json" | "table" | "key-value" | "none" } {
  const t = String(text ?? "");
  const j = fromJSON(t);
  if (j) return { rows: j, format: "json" };
  const d = fromDelimited(t);
  if (d) return { rows: d, format: "table" };
  const kv = fromKeyValue(t);
  if (kv) return { rows: kv, format: "key-value" };
  return { rows: [], format: "none" };
}

/** A cell's answer; an array lists every acceptable reading (used where the scan itself is ambiguous, e.g. ۲/۳ in tiny print). */
export type Expected = string | number | null | (string | number)[];
export type DocExpected = Record<ColumnKey, Expected>;

/** Scores one document: picks the parsed row that best matches (models sometimes output one row per mineral). */
export function scoreDoc(rows: Row[], expected: DocExpected, cols: ColumnKey[]) {
  let best = { row: {} as Row, correct: {} as Partial<Record<ColumnKey, boolean>>, hits: 0 };
  // Rows of one document share document-level fields: fill each row's gaps from the other rows.
  const filled = rows.map((r) => {
    const out: Row = { ...r };
    for (const other of rows) for (const k of cols) if ((out[k] === undefined || out[k] === "") && other[k]) out[k] = other[k];
    return out;
  });
  for (const row of filled.length ? filled : [{}]) {
    const correct: Partial<Record<ColumnKey, boolean>> = {};
    let hits = 0;
    for (const k of cols) {
      const kind = COLUMNS.find((c) => c.key === k)!.kind;
      const e = expected[k];
      correct[k] = Array.isArray(e) ? e.some((x) => cellMatches(kind, row[k], x)) : cellMatches(kind, row[k], e);
      if (correct[k]) hits++;
    }
    if (hits > best.hits || best.hits === 0) best = { row, correct, hits };
  }
  return best;
}
