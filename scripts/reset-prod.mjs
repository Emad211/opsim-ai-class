// Resets the class database to a clean start: the roster only (fresh from src/data/participants.json),
// no logins, attempts, answers, workshop runs, reminders or AI-usage rows; generated images removed.
// Keeps: survey questions, instructor image overrides, settings, AI cache (transcripts).
// Usage: node --env-file=.env.local scripts/reset-prod.mjs           (dry run: prints counts)
//        node --env-file=.env.local scripts/reset-prod.mjs --apply   (does it)
import fs from "node:fs";
import { neon } from "@neondatabase/serverless";
import { list, del } from "@vercel/blob";

const APPLY = process.argv.includes("--apply");
const sql = neon(process.env.DATABASE_URL);
const TABLES = ["participants", "sessions", "prompt_attempts", "extract_attempts", "survey_answers", "lab_runs", "bale_reminders", "ai_usage", "survey_questions", "challenge_overrides", "ai_cache", "settings"];

async function counts() {
  const out = {};
  for (const t of TABLES) out[t] = Number((await sql.query(`SELECT count(*)::int AS n FROM ${t}`))[0].n);
  const [g] = await sql.query(`SELECT count(*) FILTER (WHERE is_guest)::int AS guests, count(*) FILTER (WHERE cardinality(alt_phones) > 0)::int AS alt, count(*) FILTER (WHERE first_login_at IS NOT NULL)::int AS logged FROM participants`);
  return { ...out, ...g };
}

async function blobs(prefix = "generated/") {
  const all = [];
  let cursor;
  do {
    const r = await list({ prefix, cursor, limit: 1000 });
    all.push(...r.blobs.map((b) => b.url));
    cursor = r.cursor;
  } while (cursor);
  return all;
}

console.log("BEFORE", await counts());
const gen = await blobs();
console.log("generated images in blob store:", gen.length, "| reference images:", (await blobs("references/")).length);
console.log("settings:", (await sql.query(`SELECT key, left(value, 160) AS value FROM settings ORDER BY key`)).map((r) => `${r.key}=${r.value}`).join("\n  "));

if (!APPLY) {
  console.log("\n(dry run — pass --apply to reset)");
  process.exit(0);
}

const roster = JSON.parse(fs.readFileSync(new URL("../src/data/participants.json", import.meta.url), "utf8")).map((p) => ({
  ...p,
  code: p.code || null,
  phone: p.phone || null,
}));
await sql.query(`TRUNCATE participants, sessions, prompt_attempts, extract_attempts, survey_answers, lab_runs, bale_reminders, ai_usage RESTART IDENTITY CASCADE`);
await sql.query(
  `INSERT INTO participants (name, code, title, unit, site, phone, venue)
   SELECT name, code, title, unit, site, phone, venue
   FROM jsonb_to_recordset($1::jsonb) AS x(name text, code text, title text, unit text, site text, phone text, venue text)`,
  [JSON.stringify(roster)],
);
await sql.query(`INSERT INTO seed_marker (id) VALUES (1) ON CONFLICT DO NOTHING`);
for (let i = 0; i < gen.length; i += 500) await del(gen.slice(i, i + 500));
// Reference images the instructor uploaded but that no saved override uses (e.g. from tests).
const used = new Set((await sql.query(`SELECT src FROM challenge_overrides`)).map((r) => r.src));
const stray = (await blobs("references/")).filter((u) => !used.has(u));
if (stray.length) await del(stray);
console.log("unused reference images removed:", stray.length);

console.log("\nAFTER", await counts(), "| roster file:", roster.length, "| generated images left:", (await blobs()).length);
