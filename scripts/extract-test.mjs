// End-to-end tests: extraction challenge, section timers, limits, AI settings (local server, AVALAI_MOCK=1, fresh DB).
// Usage: node scripts/extract-test.mjs <baseUrl> <instructorUser> <instructorPassword>
const [BASE, IUSER, IPW] = process.argv.slice(2);
let pass = 0, fail = 0;
const ok = (c, m, x = "") => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"}  ${m}${c ? "" : "  " + x}`); };
let ipN = 150;
const jar = () => ({ c: {}, ip: `10.4.0.${ipN++}` });
async function req(j, path, { method = "GET", body, raw } = {}) {
  const headers = { "x-forwarded-for": j.ip };
  if (body) headers["content-type"] = "application/json";
  const ck = Object.entries(j.c).map(([k, v]) => `${k}=${v}`).join("; ");
  if (ck) headers.cookie = ck;
  const res = await fetch(BASE + path, { method, headers, body: body ? JSON.stringify(body) : undefined, redirect: "manual" });
  for (const sc of res.headers.getSetCookie()) { const [kv] = sc.split(";"); const [k, v] = kv.split("="); if (v) j.c[k] = v; else delete j.c[k]; }
  if (raw) return { status: res.status, buf: Buffer.from(await res.arrayBuffer()), type: res.headers.get("content-type") };
  const text = await res.text(); let json; try { json = JSON.parse(text); } catch {}
  return { status: res.status, text, json };
}
const settings = (j, body) => req(j, "/api/admin/settings", { method: "POST", body });
const run = (j, body) => req(j, "/api/extract/run", { method: "POST", body });
const GOOD = "از تصویر پروانه بهره‌برداری، شماره پروانه، استان، تلفن همراه، تلفن ثابت، ماده معدنی آهن، استخراج سالیانه و عیار را به صورت جدول markdown با همین سرستون‌ها بده.";

const anon = jar();
ok((await req(anon, "/api/extract/doc/170125")).status === 401, "documents are private (401 without login)");
ok((await req(anon, "/extract")).text.includes("NEXT_REDIRECT") || (await req(anon, "/extract")).status === 307, "extract page needs login");

const t = jar();
ok((await req(t, "/api/admin/login", { method: "POST", body: { username: IUSER, password: IPW } })).status === 200, "instructor login");
ok((await req(t, "/api/extract/doc/170125", { raw: true })).type === "image/jpeg", "instructor can view documents");

const a = jar();
await req(a, "/api/auth/login", { method: "POST", body: { identifier: "09372009756", confirm: true } });
let r = await req(a, "/api/extract/doc/170125", { raw: true });
ok(r.status === 200 && r.type === "image/jpeg" && r.buf.length > 50_000, "participant can view a document image");
ok((await req(a, "/api/extract/doc/..%2F..%2Fpackage")).status === 404, "path traversal blocked");
r = await req(a, "/extract");
ok(r.status === 200 && r.text.includes("مسابقه استخراج از سند") && r.text.includes("شماره پروانه"), "extract page renders with target columns");
ok(!r.text.includes("09382137065"), "answer key not leaked to page");

ok((await run(a, { prompt: "کوتاه" })).status === 400, "too-short prompt rejected");
r = await run(a, { prompt: GOOD });
ok(r.status === 200 && Number.isInteger(r.json?.score) && r.json.detail.results.length >= 1, `sample run scored (${r.json?.score})`, r.text.slice(0, 300));
const first = r.json;
ok(first && first.detail.quality && first.detail.quality.score > 0, "prompt quality judged");
const hit = first?.detail.results.find((x) => x.id === "170125");
ok(!hit || hit.hits >= 5, "the matching document gets correct cells", hit);
ok(first && !JSON.stringify(first).includes("گروه صنعتی پاپک"), "response does not leak expected values");

r = await req(a, `/api/extract/excel/${first?.id}`, { raw: true });
ok(r.status === 200 && r.buf.slice(0, 2).toString() === "PK" && /spreadsheetml/.test(r.type ?? ""), "Excel download is a real .xlsx");
const b = jar();
await req(b, "/api/auth/login", { method: "POST", body: { identifier: "09159929975", confirm: true } });
ok((await req(b, `/api/extract/excel/${first?.id}`)).status === 404, "cannot download someone else's Excel");
ok((await req(t, `/api/extract/excel/${first?.id}`, { raw: true })).status === 200, "instructor can download any Excel");

// full run
r = await run(a, { kind: "full", attemptId: first?.id });
ok(r.status === 200 && r.json?.detail.results.length >= 39 && r.json.score === 0, `full run on all documents (${r.json?.detail?.results?.length})`, r.text.slice(0, 200));
ok((await run(a, { kind: "full", attemptId: first?.id })).status === 409, "full-run quota enforced");
ok((await run(b, { kind: "full", attemptId: first?.id })).status === 404, "cannot full-run someone else's prompt");

// limits
ok((await settings(t, { action: "limits", limits: { extractAttempts: 2, extractSampleDocs: 2 } })).json?.limits?.extractAttempts === 2, "instructor changes limits");
ok((await settings(a, { action: "limits", limits: { extractAttempts: 99 } })).status === 401, "participant cannot change limits");
r = await run(a, { prompt: GOOD + " نسخه ۲" });
ok(r.status === 200 && r.json.detail.results.length === 2, "new sample size applies");
ok((await run(a, { prompt: GOOD + " نسخه ۳" })).status === 409, "new attempt cap applies");
ok((await settings(t, { action: "limits", limits: { extractAttempts: 500 } })).json?.limits?.extractAttempts === 20, "limits are clamped to range");

// columns
ok((await settings(t, { action: "columns", columns: ["mobile", "province", "nope"] })).json?.columns?.length === 2, "instructor picks scored columns");
r = await run(b, { prompt: GOOD });
ok(r.status === 200 && r.json.detail.cols.length === 2, "only chosen columns are scored");
await settings(t, { action: "columns", columns: ["license_no", "license_date", "mine_name", "province", "holder_name", "mobile", "landline", "mineral", "annual_extraction", "avg_grade"] });

// section timers
ok((await settings(t, { action: "section", section: "extract", op: "disable" })).json?.sections?.extract?.enabled === false, "instructor closes extract section");
ok((await run(b, { prompt: GOOD })).status === 403, "closed section rejects runs");
r = await settings(t, { action: "section", section: "extract", op: "start", minutes: 1 });
const end = new Date(r.json?.sections?.extract?.endsAt).getTime();
ok(r.json?.sections?.extract?.enabled && end > Date.now() + 50_000 && end < Date.now() + 70_000, "start with 1-minute timer");
r = await settings(t, { action: "section", section: "extract", op: "add", minutes: 5 });
ok(new Date(r.json?.sections?.extract?.endsAt).getTime() > end + 290_000, "+5 minutes extends deadline");
r = await req(b, "/extract");
ok(r.text.includes("زمان باقی‌مانده") || r.text.includes("endsAt"), "participants see the countdown");
await settings(t, { action: "section", section: "extract", op: "add", minutes: -10 });
ok((await run(b, { prompt: GOOD + " دیر" })).status === 403, "expired timer closes the section");
await settings(t, { action: "section", section: "extract", op: "clearTimer" });
ok((await run(b, { prompt: GOOD + " دوباره" })).status === 200, "clearing the timer reopens it");
ok((await settings(t, { action: "section", section: "image", op: "start", minutes: 0 })).status === 400, "invalid duration rejected");
await settings(t, { action: "section", section: "image", op: "disable" });
ok((await req(a, "/api/challenge/score", { method: "POST", body: { imageId: 1, prompt: "aerial view of an open pit mine" } })).status === 403, "image section obeys the same switch");
await settings(t, { action: "section", section: "image", op: "enable" });

// AI settings
ok((await settings(t, { action: "task", task: "extract", provider: "openrouter", model: "google/gemini-3.6-flash" })).status === 200, "switch a task to OpenRouter");
ok((await settings(t, { action: "task", task: "image", provider: "experiential", model: "x" })).status === 400, "image task rejects text-only provider");
ok((await settings(t, { action: "provider", provider: "liara", baseUrl: "http://insecure" })).status === 400, "base URL must be https");
ok((await settings(t, { action: "provider", provider: "openrouter", key: "sk-or-test-1234" })).status === 200, "save a provider key from the panel");
r = await req(t, "/admin/ai");
ok(r.text.includes("···1234") && !r.text.includes("sk-or-test-1234"), "panel shows only the key's last 4 chars");
r = await settings(t, { action: "test", task: "judge", provider: "avalai", model: "gemini-3.6-flash" });
ok(r.json?.ok === true, "test button works", r.text);
await settings(t, { action: "task", task: "extract", provider: "avalai", model: "gemini-3.6-flash" });
await settings(t, { action: "provider", provider: "openrouter", key: "" });

// leaderboard
r = await req(a, "/api/leaderboard");
const me = r.json?.people?.find((p) => p.name === "غلام مولا بخشی");
ok(me && me.extract === Math.max(first.score, me.extract) && me.total >= me.extract, "leaderboard includes extraction score", me);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
