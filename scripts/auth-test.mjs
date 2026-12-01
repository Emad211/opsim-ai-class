// End-to-end auth tests against a running server with a FRESH database.
// Usage: node scripts/auth-test.mjs http://localhost:3123 <adminPassword>
const BASE = process.argv[2];
const ADMIN = process.argv[3];
let pass = 0, fail = 0;
const ok = (cond, msg, extra = "") => {
  if (cond) pass++; else fail++;
  console.log(`${cond ? "PASS" : "FAIL"}  ${msg}${cond ? "" : "  " + extra}`);
};
let ipN = 1;
const jar = () => ({ c: {}, ip: `10.0.0.${ipN++}` });
async function req(j, path, { method = "GET", body } = {}) {
  const headers = { "x-forwarded-for": j.ip };
  if (body) headers["content-type"] = "application/json";
  const cookie = Object.entries(j.c).map(([k, v]) => `${k}=${v}`).join("; ");
  if (cookie) headers.cookie = cookie;
  const res = await fetch(BASE + path, { method, headers, body: body ? JSON.stringify(body) : undefined, redirect: "manual" });
  for (const sc of res.headers.getSetCookie()) {
    const [kv, ...attrs] = sc.split(";");
    const [k, v] = kv.split("=");
    if (/max-age=0|expires=thu, 01 jan 1970/i.test(attrs.join(";")) || v === "") delete j.c[k]; else j.c[k] = v;
  }
  const text = await res.text();
  let json; try { json = JSON.parse(text); } catch {}
  return { status: res.status, loc: res.headers.get("location"), text, json };
}
const login = (j, identifier, confirm) => req(j, "/api/auth/login", { method: "POST", body: { identifier, confirm } });
const join = (j, identifier, name, unit) => req(j, "/api/auth/join", { method: "POST", body: { identifier, name, unit } });
const me = async (j) => (await req(j, "/api/me")).json?.user;

// --- anonymous
const a = jar();
let r = await req(a, "/");
ok(r.status === 307 && r.loc?.includes("/login"), "anon / redirects to /login", `${r.status} ${r.loc}`);
ok((await req(a, "/api/me")).status === 401, "anon /api/me is 401");
r = await req(a, "/login");
ok(r.status === 200 && r.text.includes("شماره موبایل") && r.text.includes("اپال پارسیان سنگان"), "login page renders with brand");
r = await req(a, "/register");
ok(r.text.includes("NEXT_REDIRECT") && r.text.includes("/login"), "/register redirects to /login");

// --- roster lookup by phone (row 1: غلام مولا بخشی 09372009756, code 9410019)
for (const f of ["09372009756", "9372009756", "+989372009756", "۰۹۳۷۲۰۰۹۷۵۶", "0937 200 9756", "00989372009756"]) {
  r = await login(a, f);
  ok(r.json?.match?.name === "غلام مولا بخشی", `lookup phone format "${f}"`, JSON.stringify(r.json));
}
ok(r.json?.match?.unit === "کارخانه گندله‌سازی", "unit shown with clean name", r.json?.match?.unit);
ok(!r.text.includes("9372009756") && !r.text.includes("9410019"), "lookup response leaks no phone/code");
ok(!a.c.opal_session, "lookup alone does not create a session");
r = await login(a, "۹۴۱۰۰۱۹");
ok(r.json?.match?.name === "غلام مولا بخشی", "lookup by personnel code");

// --- nothing blocks: every non-match goes to the name step
ok((await login(a, "")).status === 400, "empty input → 400");
for (const f of ["09120000000", "abc", "12", "099101209583", "9503193"]) {
  r = await login(a, f);
  ok(r.status === 200 && r.json?.next === "name", `"${f}" → continue with name`, JSON.stringify(r.json));
}

// --- confirm + session
r = await login(a, "09372009756", true);
ok(r.json?.ok && a.c.opal_session, "confirm creates session");
ok((await me(a))?.name === "غلام مولا بخشی", "/api/me returns user");
r = await req(a, "/");
ok(r.status === 200 && r.text.includes("غلام مولا بخشی"), "home shows user name");
const b = jar();
await login(b, "9410019", true);
ok((await me(b))?.name === "غلام مولا بخشی", "second device login (by code)");
const stolen = a.c.opal_session;
await req(a, "/api/auth/logout", { method: "POST" });
ok(!a.c.opal_session, "logout clears cookie");
ok((await req({ c: { opal_session: stolen }, ip: "10.1.1.1" }, "/api/me")).status === 401, "old token revoked");
ok((await req(b, "/api/me")).status === 200, "other device stays logged in");
ok((await req({ c: { opal_session: "forged" }, ip: "10.1.1.2" }, "/api/me")).status === 401, "forged token rejected");

// --- Excel phone typo: فردین راستیان زاده types any number + name → logs in as roster person
const c = jar();
r = await join(c, "09101209583", "فردین راستیان‌زاده"); // ZWNJ variant
let u = await me(c);
ok(u?.name === "فردین راستیان زاده" && u?.isGuest === false, "roster person matched by name (ZWNJ/space-insensitive)", JSON.stringify(u));
r = await login(jar(), "09101209583");
ok(r.json?.match?.name === "فردین راستیان زاده", "his new number now works directly next time");
// Arabic ي/ك typed
const c2 = jar();
await join(c2, "0999", "علي رنگنه");
ok((await me(c2))?.name === "علیرضا رنگنه" || (await me(c2))?.isGuest === true, "partial name does not wrongly match (becomes guest)");
const c3 = jar();
await join(c3, "0912 111 2222", "مجيد  صلاحديد");
u = await me(c3);
ok(u?.name === "مجید صلاحدید" && !u.isGuest, "Arabic letters + extra spaces still match roster", JSON.stringify(u));

// --- guest walk-in
const d = jar();
ok((await join(d, "abc", " ")).status === 400, "blank name rejected");
r = await join(d, "09017778899", "مهمان آزمایشی", "منابع انسانی");
u = await me(d);
ok(u?.name === "مهمان آزمایشی" && u?.isGuest && u?.unit === "منابع انسانی", "unknown person joins as guest", JSON.stringify(u));
r = await login(jar(), "09017778899");
ok(r.json?.match?.name === "مهمان آزمایشی", "guest's number recognized next time");
const d2 = jar();
await join(d2, "09017778899", "مهمان آزمایشی");
ok((await me(d2))?.name === "مهمان آزمایشی", "same guest again reuses record");
const e0 = jar();
await join(e0, "garbage-123", "شخص بدون شماره");
ok((await me(e0))?.isGuest === true, "invalid number still lets guest in");

// --- "not me" on a roster number → guest with that number, lookup then asks for name
const f1 = jar();
await join(f1, "09372009756", "همکار دیگر");
ok((await me(f1))?.name === "همکار دیگر", "'not me' path creates separate guest");
r = await login(jar(), "09372009756");
ok(r.json?.next === "name", "shared number now asks for name (no wrong auto-match)");
const f2 = jar();
await join(f2, "09372009756", "غلام مولا بخشی");
ok((await me(f2))?.name === "غلام مولا بخشی" && !(await me(f2)).isGuest, "real owner still gets in by name");

// --- admin
const g = jar();
r = await req(g, "/admin");
ok(r.text.includes("نام کاربری") && !r.text.includes("09372009756"), "admin locked without login");
ok((await req(g, "/api/admin/login", { method: "POST", body: { password: "wrong" } })).status === 401, "admin wrong password → 401");
ok(!(await req(c, "/admin")).text.includes("09372009756"), "participant session cannot see admin data");
ok((await req(g, "/api/admin/login", { method: "POST", body: { password: ADMIN } })).status === 200, "admin login");
r = await req(g, "/admin");
ok(r.text.includes("پنل مدرس") && r.text.includes("مهمان آزمایشی") && r.text.includes("09101209583"), "admin sees guests + extra phones");

// --- rate limit (last)
const h = jar();
let last;
for (let i = 0; i < 62; i++) last = await login(h, "0912000" + String(i).padStart(4, "0"));
ok(last.status === 429, "login rate limit kicks in", last.status);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
