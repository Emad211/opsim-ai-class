import "server-only";
import participants from "@/data/participants.json";

type Row = Record<string, unknown>;
type QueryFn = (text: string, params?: unknown[]) => Promise<Row[]>;

const g = globalThis as unknown as { __dbQuery?: Promise<QueryFn>; __dbReady?: Promise<void> };

async function createQuery(): Promise<QueryFn> {
  // USE_PGLITE=1 forces the local embedded DB even if a real DATABASE_URL was pulled into .env.local.
  const url = process.env.USE_PGLITE ? undefined : process.env.DATABASE_URL;
  if (url) {
    const { neon } = await import("@neondatabase/serverless");
    const sql = neon(url);
    return async (text, params = []) => (await sql.query(text, params)) as Row[];
  }
  if (process.env.VERCEL) throw new Error("DATABASE_URL is not set");
  // Local development/testing: embedded Postgres (PGlite) stored on disk.
  const { PGlite } = await import("@electric-sql/pglite");
  const db = new PGlite(process.env.PGLITE_DIR || "./.pglite");
  return async (text, params = []) => (await db.query<Row>(text, params)).rows;
}

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS participants (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    code TEXT,
    title TEXT,
    unit TEXT,
    site TEXT,
    phone TEXT,
    alt_phones TEXT[] NOT NULL DEFAULT '{}',
    venue TEXT,
    is_guest BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    first_login_at TIMESTAMPTZ,
    last_login_at TIMESTAMPTZ
  )`,
  `CREATE INDEX IF NOT EXISTS participants_code_idx ON participants (code)`,
  `CREATE INDEX IF NOT EXISTS participants_phone_idx ON participants (phone)`,
  `CREATE TABLE IF NOT EXISTS seed_marker (id INT PRIMARY KEY)`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    participant_id INT REFERENCES participants(id) ON DELETE CASCADE,
    is_admin BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  // Image prompt challenge: one row per scored prompt.
  `CREATE TABLE IF NOT EXISTS prompt_attempts (
    id SERIAL PRIMARY KEY,
    participant_id INT NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
    image_id INT NOT NULL,
    prompt TEXT NOT NULL,
    english_prompt TEXT,
    score INT NOT NULL,
    breakdown JSONB NOT NULL,
    feedback TEXT,
    generated_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS prompt_attempts_user_idx ON prompt_attempts (participant_id, image_id)`,
  // Document-extraction challenge: one row per run of a participant's prompt.
  `CREATE TABLE IF NOT EXISTS extract_attempts (
    id SERIAL PRIMARY KEY,
    participant_id INT NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
    kind TEXT NOT NULL DEFAULT 'sample',
    prompt TEXT NOT NULL,
    score INT NOT NULL,
    accuracy REAL NOT NULL,
    quality INT NOT NULL,
    detail JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS extract_attempts_user_idx ON extract_attempts (participant_id, kind)`,
  // Questionnaire: instructor-defined questions, one answer per participant per question.
  `CREATE TABLE IF NOT EXISTS survey_questions (
    id SERIAL PRIMARY KEY,
    position INT NOT NULL DEFAULT 0,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    options JSONB NOT NULL DEFAULT '[]',
    required BOOLEAN NOT NULL DEFAULT FALSE,
    active BOOLEAN NOT NULL DEFAULT TRUE
  )`,
  `CREATE TABLE IF NOT EXISTS survey_answers (
    participant_id INT NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
    question_id INT NOT NULL REFERENCES survey_questions(id) ON DELETE CASCADE,
    answer JSONB,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (participant_id, question_id)
  )`,
  // Workshops (meeting assistant, Bale bot): every step a participant runs, so their pipeline is saved.
  `CREATE TABLE IF NOT EXISTS lab_runs (
    id SERIAL PRIMARY KEY,
    participant_id INT NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
    lab TEXT NOT NULL,
    step TEXT NOT NULL,
    prompt TEXT,
    output TEXT,
    meta JSONB NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS lab_runs_user_idx ON lab_runs (participant_id, lab, step)`,
  // Shared cache for expensive deterministic AI results (e.g. transcribing the sample meeting once per model).
  `CREATE TABLE IF NOT EXISTS ai_cache (key TEXT PRIMARY KEY, value JSONB NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now())`,
  // Bale bot simulator: reminders a participant's pipeline created.
  `CREATE TABLE IF NOT EXISTS bale_reminders (
    id SERIAL PRIMARY KEY,
    participant_id INT NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    due_at TIMESTAMPTZ NOT NULL,
    repeat TEXT,
    source TEXT,
    parsed JSONB NOT NULL DEFAULT '{}',
    fired_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  // Every AI call (for the instructor's cost view and per-provider budget caps).
  `CREATE TABLE IF NOT EXISTS ai_usage (
    id SERIAL PRIMARY KEY,
    provider TEXT NOT NULL,
    model TEXT NOT NULL,
    task TEXT NOT NULL,
    prompt_tokens INT NOT NULL DEFAULT 0,
    completion_tokens INT NOT NULL DEFAULT 0,
    cost DOUBLE PRECISION,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  // Instructor replacements for the built-in reference images.
  `CREATE TABLE IF NOT EXISTS challenge_overrides (
    image_id INT PRIMARY KEY,
    title TEXT NOT NULL,
    level TEXT NOT NULL,
    src TEXT NOT NULL,
    prompt TEXT NOT NULL,
    answer_key TEXT NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
];

async function migrate(q: QueryFn) {
  for (const s of SCHEMA) await q(s);
  // Only the instance that claims the marker seeds the roster (safe under concurrent cold starts).
  const claimed = await q(`INSERT INTO seed_marker (id) VALUES (1) ON CONFLICT DO NOTHING RETURNING id`);
  if (!claimed.length) return;
  const rows = (participants as Array<Record<string, string>>).map((p) => ({ ...p, code: p.code || null, phone: p.phone || null }));
  await q(
    `INSERT INTO participants (name, code, title, unit, site, phone, venue)
     SELECT name, code, title, unit, site, phone, venue
     FROM jsonb_to_recordset($1::jsonb) AS x(name text, code text, title text, unit text, site text, phone text, venue text)`,
    [JSON.stringify(rows)],
  );
}

export async function query<T = Row>(text: string, params: unknown[] = []): Promise<T[]> {
  g.__dbQuery ??= createQuery();
  const q = await g.__dbQuery;
  g.__dbReady ??= migrate(q).catch((e) => {
    g.__dbReady = undefined;
    throw e;
  });
  await g.__dbReady;
  return (await q(text, params)) as T[];
}
