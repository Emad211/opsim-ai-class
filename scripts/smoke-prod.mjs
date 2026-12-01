// Light smoke test for a deployed site. Usage: node scripts/smoke-prod.mjs <baseUrl> <adminPassword>
const [BASE, ADMIN] = process.argv.slice(2);
let pass = 0, fail = 0;
const ok = (c, m, x = "") => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"}  ${m}${c ? "" : "  " + x}`); };
const jar = () => ({ c: {} });
async function req(j, path, { method = "GET", body } = {}) {
  const headers = {};
  if (body) headers["content-type"] = "application/json";
  const ck = Object.entries(j.c).map(([k, v]) => `${k}=${v}`).join("; ");
  if (ck) headers.cookie = ck;
  const t0 = Date.now();
  const res = await fetch(BASE + path, { method, headers, body: body ? JSON.stringify(body) : undefined, redirect: "manual" });
  for (const sc of res.headers.getSetCookie()) { const [kv] = sc.split(";"); const [k, v] = kv.split("="); if (v) j.c[k] = v; else delete j.c[k]; }
  const text = await res.text(); let json; try { json = JSON.parse(text); } catch {}
  return { status: res.status, loc: res.headers.get("location"), text, json, ms: Date.now() - t0 };
}
const a = jar();
let r = await req(a, "/");
ok(r.status === 307 && r.loc?.includes("/login"), "anon / → /login", `${r.status}`);
r = await req(a, "/login");
ok(r.status === 200 && r.text.includes("اپال پارسیان سنگان"), `login page (${r.ms}ms)`);
r = await req(a, "/api/auth/login", { method: "POST", body: { identifier: "۰۹۳۷۲۰۰۹۷۵۶" } });
ok(r.json?.match?.name === "غلام مولا بخشی", `roster lookup hits Neon (${r.ms}ms)`, r.text.slice(0, 200));
r = await req(a, "/api/auth/login", { method: "POST", body: { identifier: "09372009756", confirm: true } });
ok(r.json?.ok && a.c.opal_session, "confirm sets session");
r = await req(a, "/");
ok(r.status === 200 && r.text.includes("غلام مولا بخشی"), "home shows name");
const g = jar();
r = await req(g, "/api/auth/login", { method: "POST", body: { identifier: "09990001122" } });
ok(r.json?.next === "name", "unknown number → name step");
r = await req(g, "/api/auth/join", { method: "POST", body: { identifier: "09990001122", name: "تست سیستم حذف شود" } });
ok(r.json?.user?.isGuest === true, "guest join works");
const ad = jar();
ok((await req(ad, "/api/admin/login", { method: "POST", body: { password: ADMIN } })).status === 200, "admin login");
r = await req(ad, "/admin");
ok(r.text.includes("پنل مدرس") && r.text.includes("تست سیستم حذف شود"), "admin panel lists users");
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
