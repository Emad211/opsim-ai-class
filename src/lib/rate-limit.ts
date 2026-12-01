import "server-only";

// Best-effort per-instance limiter; enough to slow down number guessing.
const hits = new Map<string, { n: number; reset: number }>();

export function rateLimited(req: Request, bucket: string, limit = 20, windowMs = 60_000): boolean {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const key = `${bucket}:${ip}`;
  const now = Date.now();
  const e = hits.get(key);
  if (!e || e.reset < now) {
    hits.set(key, { n: 1, reset: now + windowMs });
    return false;
  }
  e.n++;
  return e.n > limit;
}
