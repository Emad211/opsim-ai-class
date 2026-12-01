import { getCurrentUser, isAdmin } from "@/lib/auth";
import { docBytes, isDoc } from "@/lib/extract";

/** License images contain personal data: only logged-in participants and the instructor can view them. */
export async function GET(_req: Request, ctx: RouteContext<"/api/extract/doc/[id]">) {
  if (!(await getCurrentUser()) && !(await isAdmin())) return new Response("unauthorized", { status: 401 });
  const { id } = await ctx.params;
  if (!isDoc(id)) return new Response("not found", { status: 404 });
  const bytes = await docBytes(id);
  return new Response(new Uint8Array(bytes), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=3600", "X-Robots-Tag": "noindex" },
  });
}
