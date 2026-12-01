import { destroySession } from "@/lib/auth";

export async function POST(req: Request) {
  const admin = new URL(req.url).searchParams.get("admin") === "1";
  await destroySession(admin);
  return Response.json({ ok: true });
}
