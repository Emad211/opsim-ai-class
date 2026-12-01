import { checkAdminLogin, createSession } from "@/lib/auth";
import { rateLimited } from "@/lib/rate-limit";

export async function POST(req: Request) {
  if (rateLimited(req, "admin", 5)) return Response.json({ message: "صبر کنید." }, { status: 429 });
  const { username, password } = (await req.json().catch(() => ({}))) as { username?: string; password?: string };
  if (!checkAdminLogin(String(username ?? ""), String(password ?? ""))) return Response.json({ message: "نام کاربری یا رمز اشتباه است." }, { status: 401 });
  await createSession(null, true);
  return Response.json({ ok: true });
}
