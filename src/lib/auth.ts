import "server-only";
import { cookies } from "next/headers";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { query } from "./db";

export const SESSION_COOKIE = "opal_session";
const MAX_AGE = 60 * 60 * 24 * 14; // two weeks: covers the class and a margin

export type Participant = {
  id: number;
  name: string;
  code: string | null;
  title: string | null;
  unit: string | null;
  site: string | null;
  phone: string | null;
  venue: string | null;
  is_guest: boolean;
  alt_phones: string[];
};

export async function createSession(participantId: number | null, isAdmin = false) {
  const token = randomBytes(32).toString("base64url");
  await query(`INSERT INTO sessions (token, participant_id, is_admin) VALUES ($1,$2,$3)`, [
    token,
    participantId,
    isAdmin,
  ]);
  if (participantId) {
    await query(
      `UPDATE participants SET first_login_at = COALESCE(first_login_at, now()), last_login_at = now() WHERE id = $1`,
      [participantId],
    );
  }
  const store = await cookies();
  store.set(isAdmin ? `${SESSION_COOKIE}_admin` : SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function getCurrentUser(): Promise<Participant | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const rows = await query<Participant>(
    `SELECT p.* FROM sessions s JOIN participants p ON p.id = s.participant_id
     WHERE s.token = $1 AND s.is_admin = FALSE`,
    [token],
  );
  return rows[0] ?? null;
}

export async function isAdmin(): Promise<boolean> {
  const token = (await cookies()).get(`${SESSION_COOKIE}_admin`)?.value;
  if (!token) return false;
  const rows = await query(`SELECT 1 FROM sessions WHERE token = $1 AND is_admin = TRUE`, [token]);
  return rows.length > 0;
}

export async function destroySession(admin = false) {
  const store = await cookies();
  const name = admin ? `${SESSION_COOKIE}_admin` : SESSION_COOKIE;
  const token = store.get(name)?.value;
  if (token) await query(`DELETE FROM sessions WHERE token = $1`, [token]);
  store.delete(name);
}

function same(input: string, expected: string | undefined): boolean {
  if (!expected) return false;
  const a = Buffer.from(input);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Two panel accounts: the instructor (INSTRUCTOR_USER / INSTRUCTOR_PASSWORD)
 * and the site owner (username "admin" or empty + ADMIN_PASSWORD).
 */
export function checkAdminLogin(username: string, password: string): boolean {
  const u = username.trim().toLowerCase();
  if (u && same(u, process.env.INSTRUCTOR_USER?.trim().toLowerCase()) && same(password, process.env.INSTRUCTOR_PASSWORD)) return true;
  return (u === "" || u === "admin") && same(password, process.env.ADMIN_PASSWORD);
}

/** Public view: never send phone/code back to the browser. */
export function publicUser(p: Participant) {
  return { name: p.name, title: p.title, unit: p.unit, isGuest: p.is_guest };
}
