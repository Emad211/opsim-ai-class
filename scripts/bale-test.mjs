// End-to-end tests for the Bale reminder-bot workshop (local server, AVALAI_MOCK=1, fresh DB).
// Usage: node scripts/bale-test.mjs <baseUrl> <instructorUser> <instructorPassword>
import { execFileSync } from "node:child_process";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const [BASE, IUSER, IPW] = process.argv.slice(2);
let pass = 0, fail = 0;
const ok = (c, m, x = "") => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"}  ${m}${c ? "" : "  " + (typeof x === "string" ? x : JSON.stringify(x))}`); };
let ipN = 20;
const jar = () => ({ c: {}, ip: `10.7.0.${ipN++}` });
async function req(j, p, { method = "GET", body } = {}) {
  const headers = { "x-forwarded-for": j.ip };
  if (body) headers["content-type"] = "application/json";
  const ck = Object.entries(j.c).map(([k, v]) => `${k}=${v}`).join("; ");
  if (ck) headers.cookie = ck;
  const res = await fetch(BASE + p, { method, headers, body: body ? JSON.stringify(body) : undefined, redirect: "manual" });
  for (const sc of res.headers.getSetCookie()) { const [kv] = sc.split(";"); const [k, v] = kv.split("="); if (v) j.c[k] = v; else delete j.c[k]; }
  const text = await res.text(); let json; try { json = JSON.parse(text); } catch {}
  return { status: res.status, text, json, type: res.headers.get("content-type"), disp: res.headers.get("content-disposition") };
}
const sim = (j, body) => req(j, "/api/learn/bale/sim", { method: "POST", body });
const H = 3_600_000;

// --- auth
const anon = jar();
ok((await req(anon, "/api/learn/bale/bench", { method: "POST", body: { prompt: "x".repeat(40) } })).status === 401, "bench requires login");
ok((await sim(anon, { action: "message", message: "سلام" })).status === 401, "simulator requires login");
ok((await req(anon, "/api/learn/bale/code")).status === 401, "code download requires login");
let r = await req(anon, "/learn/bale");
ok(r.status === 307 || r.text.includes("NEXT_REDIRECT"), "page redirects anonymous users");

const a = jar();
await req(a, "/api/auth/login", { method: "POST", body: { identifier: "09372009756", confirm: true } });
r = await req(a, "/learn/bale");
ok(r.status === 200 && r.text.includes("کارگاه ربات یادآور بله") && r.text.includes("tapi.bale.ai"), "page renders all stations");
ok(r.text.includes("۱۰ آذر ۱۴۰۵"), "bench clock shown in Jalali");

// --- section switch (instructor)
const t = jar();
ok((await req(t, "/api/admin/login", { method: "POST", body: { username: IUSER, password: IPW } })).status === 200, "instructor login");
await req(t, "/api/admin/settings", { method: "POST", body: { action: "section", section: "bale", op: "disable" } });
ok((await req(a, "/api/learn/bale/bench", { method: "POST", body: { prompt: "پرامپت آزمایشی برای ربات یادآور بله" } })).status === 403, "closed workshop rejects bench");
ok((await sim(a, { action: "message", message: "سلام" })).status === 403, "closed workshop rejects simulator");
await req(t, "/api/admin/settings", { method: "POST", body: { action: "section", section: "bale", op: "enable" } });

// --- bench
ok((await req(a, "/api/learn/bale/bench", { method: "POST", body: { prompt: "کوتاه" } })).status === 400, "too-short prompt rejected");
const PROMPT = "تو یک ربات یادآور هستی. پیام کاربر را به JSON تبدیل کن. نسخه آزمایشی کارگاه.";
r = await req(a, "/api/learn/bale/bench", { method: "POST", body: { prompt: PROMPT } });
ok(r.status === 200 && r.json?.results?.length === 11, `bench ran on 11 messages (${r.json?.passed} passed with mock)`, r.text.slice(0, 200));
const byId = Object.fromEntries((r.json?.results ?? []).map((x) => [x.id, x]));
ok(byId.t4?.pass === true && /۱۱:۰۰/.test(byId.t4?.dueFa ?? ""), "relative time resolved by code (t4 → 11:00)", byId.t4);
ok(byId.t2?.pass === true && /شنبه ۱۴ آذر/.test(byId.t2?.dueFa ?? ""), "weekly repeat resolved to next Saturday (t2)", byId.t2);
ok(byId.t6?.pass === true && byId.t9?.pass === true, "ambiguous / invalid messages expect clarification (t6, t9)");
ok(byId.t7?.pass === true && byId.t8?.pass === true, "list and delete intents checked (t7, t8)");
ok(byId.t3?.pass === false && byId.t3?.why, "wrong answers are explained (t3 mock has no 'day before')", byId.t3);
r = await req(a, "/learn/bale");
ok(r.text.includes("نسخه آزمایشی کارگاه"), "saved prompt is shown again after reload");

// --- simulator
await sim(a, { action: "reset" });
const now = Date.now();
r = await sim(a, { action: "message", message: "دو ساعت دیگه زنگ بزنم به مهندس کریمی", now: new Date(now).toISOString() });
ok(r.status === 200 && r.json?.reply?.startsWith("✅") && r.json?.reminders?.length === 1, "create reminder via pipeline", r.text.slice(0, 200));
const due = new Date(r.json?.reminders?.[0]?.due_at).getTime();
ok(Math.abs(due - (now + 2 * H)) < 90_000, "stored due time = now + 2h");
r = await sim(a, { action: "message", message: "هر شنبه ساعت ۷ صبح بازدید نوار ۴", now: new Date(now).toISOString() });
ok(r.json?.reply?.includes("🔁") && r.json?.reminders?.length === 2, "weekly reminder created with repeat");
r = await sim(a, { action: "message", message: "یادآوری‌هامو نشون بده", now: new Date(now).toISOString() });
ok(r.json?.reply?.includes("📋") && r.json.reply.includes("مهندس کریمی"), "list intent replies with reminders");
r = await sim(a, { action: "message", message: "ساعت ۳", now: new Date(now).toISOString() });
ok(r.json?.reply?.startsWith("🤔") && r.json?.reminders?.length === 2, "clarification asked, nothing stored");
r = await sim(a, { action: "tick", now: new Date(now + 1 * H).toISOString() });
ok(r.json?.fired?.length === 0, "nothing fires before due time");
r = await sim(a, { action: "tick", now: new Date(now + 3 * H).toISOString() });
ok(r.json?.fired?.length === 1 && r.json.fired[0].title.includes("کریمی"), "time travel fires the due reminder", r.json?.fired);
r = await sim(a, { action: "tick", now: new Date(now + 3 * H).toISOString() });
ok(r.json?.fired?.length === 0, "a reminder fires only once");
r = await sim(a, { action: "tick", now: new Date(now + 8 * 24 * H).toISOString() });
const weekly = r.json?.fired?.find((f) => f.title.includes("بازدید"));
ok(weekly && weekly.next, "weekly reminder fires and schedules its next occurrence", r.json?.fired);
ok(r.json?.reminders?.some((x) => x.title.includes("بازدید") && !x.fired_at), "next weekly occurrence is pending");
r = await sim(a, { action: "message", message: "یادآوری بازدید رو پاک کن", now: new Date(now + 8 * 24 * H).toISOString() });
ok(r.json?.reply?.startsWith("🗑️") && !r.json.reminders.some((x) => x.title.includes("بازدید") && !x.fired_at), "delete intent removes the pending reminder");
const b = jar();
await req(b, "/api/auth/login", { method: "POST", body: { identifier: "09159929975", confirm: true } });
r = await req(b, "/api/learn/bale/sim");
ok(r.json?.reminders?.length === 0, "participants only see their own reminders");

// --- token test (format check only; no real token)
r = await req(a, "/api/learn/bale/token-test", { method: "POST", body: { token: "bad" } });
ok(r.json?.ok === false && /قالب/.test(r.json?.message), "token format validated");

// --- python download
r = await req(a, "/api/learn/bale/code");
ok(r.status === 200 && /x-python/.test(r.type ?? "") && /bale_reminder_bot\.py/.test(r.disp ?? ""), "python file downloads");
ok(r.text.includes("نسخه آزمایشی کارگاه") && r.text.includes("tapi.bale.ai"), "python file embeds the participant prompt");
const dir = mkdtempSync(path.join(tmpdir(), "bale-"));
const file = path.join(dir, "bale_reminder_bot.py");
writeFileSync(file, r.text, "utf8");
let parsed = false;
try {
  execFileSync("python", ["-c", `import ast,sys; ast.parse(open(sys.argv[1], encoding='utf-8').read()); print('ok')`, file], { stdio: "pipe" });
  parsed = true;
} catch (e) {
  console.log(String(e.stderr ?? e));
}
ok(parsed, "generated python parses (ast)");
// The Jalali/time functions in the generated bot must agree with the site
let pyOk = false;
try {
  const out = execFileSync(
    "python",
    [
      "-c",
      [
        "import importlib.util,sys,os",
        "os.environ.setdefault('BALE_TOKEN','1:x'); os.environ.setdefault('LLM_API_KEY','x'); os.environ['DB_PATH']=':memory:'",
        "spec=importlib.util.spec_from_file_location('bot', sys.argv[1]); m=importlib.util.module_from_spec(spec); spec.loader.exec_module(m)",
        "now=m.from_jalali(1405,9,10,9,0)",
        "print(m.j2g(1405,9,10), m.g2j(2026,11,22))",
        "print(m.resolve({'intent':'create','title':'x','date_jalali':'1405/09/18','time':'06:00','relative_minutes':None,'repeat':'none','remind_before_minutes':1440,'needs_clarification':False}, now)[0].isoformat())",
        "print(m.resolve({'intent':'create','title':'x','date_jalali':None,'time':'07:00','relative_minutes':None,'repeat':'weekly:شنبه','remind_before_minutes':0,'needs_clarification':False}, now)[0].isoformat())",
        "print(m.resolve({'intent':'create','title':'x','date_jalali':None,'time':'08:00','relative_minutes':None,'repeat':'monthly:1','remind_before_minutes':0,'needs_clarification':False}, now)[0].isoformat())",
        "print(m.format_fa(now))",
      ].join("\n"),
      file,
    ],
    { stdio: "pipe", env: { ...process.env, PYTHONIOENCODING: "utf-8" } },
  ).toString();
  console.log("   python:", out.trim().replace(/\n/g, " | "));
  pyOk =
    out.includes("(2026, 12, 1)") &&
    out.includes("(1405, 9, 1)") &&
    out.includes("2026-12-08T06:00:00+03:30") &&
    out.includes("2026-12-05T07:00:00+03:30") &&
    out.includes("2026-12-22T08:00:00+03:30") &&
    out.includes("سه‌شنبه ۱۰ آذر ۱۴۰۵");
} catch (e) {
  console.log(String(e.stderr ?? e).slice(0, 600));
}
ok(pyOk, "generated bot's Jalali + resolve logic matches the site (day-before, weekly, monthly)");

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
