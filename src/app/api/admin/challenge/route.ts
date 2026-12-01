import { isAdmin } from "@/lib/auth";
import { getSection, setSection } from "@/lib/settings";

/** Legacy open/close switch for the image challenge (kept for the panel button and tests). */
export async function POST(req: Request) {
  if (!(await isAdmin())) return Response.json({ message: "unauthorized" }, { status: 401 });
  const { open } = (await req.json().catch(() => ({}))) as { open?: boolean };
  const cur = await getSection("image");
  await setSection("image", { ...cur, enabled: Boolean(open) });
  return Response.json({ ok: true, open: Boolean(open) });
}
