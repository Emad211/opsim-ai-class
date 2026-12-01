import { query } from "@/lib/db";
import { createSession, publicUser, type Participant } from "@/lib/auth";
import { cleanText, nameKey, normalizePhone } from "@/lib/normalize";
import { rateLimited } from "@/lib/rate-limit";

/**
 * Step 2 of login: the number did not identify one person, so we go by name.
 * - Name matches exactly one roster person → log in as them and remember this number for next time.
 * - Same guest (same name + number) comes back → log into the same guest record.
 * - Otherwise → create a guest. Nobody is ever turned away.
 */
export async function POST(req: Request) {
  if (rateLimited(req, "join", 30))
    return Response.json({ error: "rate_limited", message: "چند ثانیه صبر کنید و دوباره بزنید." }, { status: 429 });

  const body = (await req.json().catch(() => ({}))) as Record<string, string>;
  const name = cleanText(body.name, 60);
  const unit = cleanText(body.unit, 60) || null;
  const rawId = cleanText(body.identifier, 30);
  const phone = normalizePhone(rawId) ?? (rawId || null);

  if (nameKey(name).length < 2)
    return Response.json({ error: "invalid_name", message: "نام و نام خانوادگی را بنویسید." }, { status: 400 });

  const key = nameKey(name);
  const roster = await query<Participant>(
    `SELECT * FROM participants WHERE NOT is_guest`,
  );
  const byName = roster.filter((p) => nameKey(p.name) === key);

  let user: Participant | undefined;
  if (byName.length === 1) {
    user = byName[0];
    if (phone && phone !== user.phone && !user.alt_phones.includes(phone)) {
      await query(`UPDATE participants SET alt_phones = array_append(alt_phones, $2) WHERE id = $1`, [user.id, phone]);
    }
  } else {
    const guests = await query<Participant>(
      `SELECT * FROM participants WHERE is_guest AND phone IS NOT DISTINCT FROM $1`,
      [phone],
    );
    user = guests.find((g) => nameKey(g.name) === key);
    if (!user) {
      [user] = await query<Participant>(
        `INSERT INTO participants (name, unit, phone, is_guest) VALUES ($1,$2,$3,TRUE) RETURNING *`,
        [name, unit, phone],
      );
    } else if (unit && !user.unit) {
      await query(`UPDATE participants SET unit = $2 WHERE id = $1`, [user.id, unit]);
    }
  }

  await createSession(user.id);
  return Response.json({ ok: true, user: publicUser(user) });
}
