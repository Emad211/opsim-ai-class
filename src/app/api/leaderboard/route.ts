import { createHash } from "node:crypto";
import { getCurrentUser, isAdmin } from "@/lib/auth";
import { leaderboard } from "@/lib/challenge";

// Every open board polls every few seconds, so many requests arrive together: they share one
// snapshot (one DB query per ~1.5 s per server instance) and get a tiny 304 when nothing changed.
const TTL_MS = 1500;
let snap: { at: number; body: string; etag: string } | null = null;
let pending: Promise<{ at: number; body: string; etag: string }> | null = null;

function snapshot() {
  if (snap && Date.now() - snap.at < TTL_MS) return Promise.resolve(snap);
  pending ??= (async () => {
    const { people, units } = await leaderboard();
    const body = JSON.stringify({
      people: people.slice(0, 200).map(({ id, name, unit, total, image, extract, images }) => ({ id, name, unit, total, image, extract, images })),
      units,
    });
    snap = { at: Date.now(), body, etag: `"${createHash("sha1").update(body).digest("base64url").slice(0, 20)}"` };
    return snap;
  })().finally(() => {
    pending = null;
  });
  return pending;
}

export async function GET(req: Request) {
  if (!(await getCurrentUser()) && !(await isAdmin())) return Response.json({ message: "unauthorized" }, { status: 401 });
  const s = await snapshot();
  const headers = { ETag: s.etag, "Cache-Control": "private, no-cache" };
  if (req.headers.get("if-none-match") === s.etag) return new Response(null, { status: 304, headers });
  return new Response(s.body, { headers: { ...headers, "Content-Type": "application/json" } });
}
