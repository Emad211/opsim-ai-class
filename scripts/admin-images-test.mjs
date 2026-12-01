// Tests instructor login and reference-image replacement. Run against a local server (AVALAI_MOCK=1, fresh DB).
// Usage: node scripts/admin-images-test.mjs <baseUrl> <ownerPassword> <instructorUser> <instructorPassword>
const [BASE, OWNER_PW, IUSER, IPW] = process.argv.slice(2);
let pass = 0, fail = 0;
const ok = (c, m, x = "") => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"}  ${m}${c ? "" : "  " + x}`); };
let ipN = 100;
const jar = () => ({ c: {}, ip: `10.3.0.${ipN++}` });
async function req(j, path, { method = "GET", body, form } = {}) {
  const headers = { "x-forwarded-for": j.ip };
  if (body) headers["content-type"] = "application/json";
  const ck = Object.entries(j.c).map(([k, v]) => `${k}=${v}`).join("; ");
  if (ck) headers.cookie = ck;
  const res = await fetch(BASE + path, { method, headers, body: form ?? (body ? JSON.stringify(body) : undefined), redirect: "manual" });
  for (const sc of res.headers.getSetCookie()) { const [kv] = sc.split(";"); const [k, v] = kv.split("="); if (v) j.c[k] = v; else delete j.c[k]; }
  const text = await res.text(); let json; try { json = JSON.parse(text); } catch {}
  return { status: res.status, text, json };
}
const adminLogin = (j, username, password) => req(j, "/api/admin/login", { method: "POST", body: { username, password } });
const images = (j, body) => req(j, "/api/admin/images", { method: "POST", body });

// --- logins
ok((await adminLogin(jar(), IUSER, "wrong")).status === 401, "instructor wrong password rejected");
ok((await adminLogin(jar(), "someone", IPW)).status === 401, "wrong username rejected");
ok((await adminLogin(jar(), "admin", IPW)).status === 401, "instructor password does not work for owner account");
const owner = jar();
ok((await adminLogin(owner, "admin", OWNER_PW)).status === 200, "owner logs in as admin");
const t = jar();
ok((await adminLogin(t, IUSER.toUpperCase(), IPW)).status === 200, "instructor logs in (username case-insensitive)");
let r = await req(t, "/admin");
ok(r.text.includes("پنل مدرس") && r.text.includes("تصاویر مسابقه"), "panel shows images link");
r = await req(t, "/admin/images");
ok(r.status === 200 && r.text.includes("تصاویر مسابقه پرامپت") && r.text.includes("معدن روباز از آسمان"), "images manager renders");

// --- participant cannot touch it
const p = jar();
await req(p, "/api/auth/login", { method: "POST", body: { identifier: "09372009756", confirm: true } });
ok((await images(p, { action: "reset", imageId: 1 })).status === 401, "participant cannot manage images");
r = await req(p, "/admin/images");
ok(!r.text.includes("شرح مرجع"), "participant cannot open images manager");

// participant plays image 1 first, so we can check score reset
await req(p, "/api/challenge/score", { method: "POST", body: { imageId: 1, prompt: "aerial photo of an open pit mine with trucks" } });
await req(p, "/api/challenge/score", { method: "POST", body: { imageId: 2, prompt: "furnace glowing orange with a conveyor of pellets" } });

// --- upload
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const fd = new FormData();
fd.append("file", new File([png], "x.png", { type: "image/png" }));
fd.append("imageId", "1");
r = await req(t, "/api/admin/images", { method: "POST", form: fd });
ok(r.status === 200 && /^https:\/\/.+\.public\.blob\.vercel-storage\.com\//.test(r.json?.src ?? ""), "upload stores image in Blob", r.text.slice(0, 200));
const uploaded = r.json?.src;
const bad = new FormData();
bad.append("file", new File(["hello"], "x.txt", { type: "text/plain" }));
bad.append("imageId", "1");
ok((await req(t, "/api/admin/images", { method: "POST", form: bad })).status === 400, "non-image upload rejected");

// --- AI generate + describe
r = await images(t, { action: "generate", imageId: 1, prompt: "isometric 3D render of a mine" });
ok(r.status === 200 && r.json?.src?.startsWith("https://"), "AI-generated reference stored");
const generated = r.json?.src;
r = await images(t, { action: "describe", imageId: 1, src: uploaded });
ok(r.status === 200 && r.json?.answer_key?.length > 20 && r.json?.title_fa, "describe writes answer key + title");

// --- save validation
ok((await images(t, { action: "save", imageId: 1, title: "x", level: "آسان", src: uploaded, answerKey: "short" })).status === 400, "save requires a real answer key");
ok((await images(t, { action: "save", imageId: 1, title: "x", level: "خیلی سخت", src: uploaded, answerKey: "a".repeat(60) })).status === 400, "save rejects unknown level");
ok((await images(t, { action: "save", imageId: 1, title: "x", level: "آسان", src: "https://evil.example.com/a.png", answerKey: "a".repeat(60) })).status === 400, "save rejects foreign image URLs");
ok((await images(t, { action: "save", imageId: 77, title: "x", level: "آسان", src: uploaded, answerKey: "a".repeat(60) })).status === 400, "save rejects unknown image id");

// --- save with score reset
r = await images(t, {
  action: "save", imageId: 1, title: "تصویر جدید مدرس", level: "سخت", src: generated,
  prompt: "Instructor reference prompt", answerKey: "Instructor answer key: an isometric 3D render of a small mine with trucks.", resetScores: true,
});
ok(r.status === 200 && r.json?.cleared === 1, "save replaces image and clears its attempts", r.text);
r = await req(p, "/challenge");
ok(r.text.includes("تصویر جدید مدرس") && !r.text.includes("معدن روباز از آسمان"), "participants see the new title");
r = await req(p, "/challenge/1");
ok(r.text.includes(generated.split("/").pop().split(".")[0]) && !r.text.includes("Instructor answer key"), "image page uses new image and hides answer key");
r = await req(p, "/api/leaderboard");
const me = r.json?.people?.find((x) => x.name === "غلام مولا بخشی");
ok(me && me.images === 1, "only the replaced image's scores were cleared (image 2 kept)");
r = await req(p, "/api/challenge/score", { method: "POST", body: { imageId: 1, prompt: "isometric render of a small mine with trucks" } });
ok(r.status === 200, "scoring works on the replaced image");

// --- save without reset keeps scores
r = await images(t, { action: "save", imageId: 1, title: "تصویر جدید مدرس ۲", level: "سخت", src: generated, prompt: "p", answerKey: "Instructor answer key: an isometric 3D render of a small mine with trucks.", resetScores: false });
ok(r.json?.cleared === 0, "editing text without reset keeps scores");

// --- reset to original
r = await images(t, { action: "reset", imageId: 1, resetScores: true });
ok(r.status === 200 && r.json?.cleared === 1, "reset restores original and clears attempts");
r = await req(p, "/challenge");
ok(r.text.includes("معدن روباز از آسمان"), "original image back");

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
