import { query } from "@/lib/db";
import { createSession, publicUser, type Participant } from "@/lib/auth";
import { normalizeCode, normalizePhone } from "@/lib/normalize";
import { rateLimited } from "@/lib/rate-limit";

/**
 * Step 1 of login. Looks the number up in the roster (main phone, phones used before, or personnel code).
 * Never blocks anyone: anything that does not match a single person returns `next: "name"`,
 * and the client continues with /api/auth/join.
 */
export async function POST(req: Request) {
  if (rateLimited(req, "login", 60))
    return Response.json({ error: "rate_limited", message: "چند ثانیه صبر کنید و دوباره بزنید." }, { status: 429 });

  const body = (await req.json().catch(() => ({}))) as { identifier?: string; confirm?: boolean };
  const raw = String(body.identifier ?? "").trim();
  if (!raw) return Response.json({ error: "empty", message: "شماره موبایل را وارد کنید." }, { status: 400 });

  const phone = normalizePhone(raw);
  const code = phone ? null : normalizeCode(raw);
  let rows: Participant[] = [];
  if (phone) {
    rows = await query<Participant>(
      `SELECT * FROM participants WHERE phone = $1 OR $1 = ANY(alt_phones) ORDER BY is_guest, id`,
      [phone],
    );
  } else if (code) {
    rows = await query<Participant>(`SELECT * FROM participants WHERE code = $1 AND NOT is_guest`, [code]);
  }

  if (rows.length !== 1) return Response.json({ next: "name" });

  const user = rows[0];
  if (!body.confirm) return Response.json({ match: publicUser(user) });
  await createSession(user.id);
  return Response.json({ ok: true, user: publicUser(user) });
}
