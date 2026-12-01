import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { rateLimited } from "@/lib/rate-limit";

/**
 * Optional live check of a participant's own Bale bot: getMe + one sendMessage.
 * The token is used once and never stored or logged.
 */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ message: "ابتدا وارد شوید." }, { status: 401 });
  if (rateLimited(req, `bale-token:${user.id}`, 5)) return Response.json({ message: "کمی صبر کنید." }, { status: 429 });
  const { token, chatId } = (await req.json().catch(() => ({}))) as { token?: string; chatId?: string };
  const t = String(token ?? "").trim();
  if (!/^\d{5,15}:[A-Za-z0-9_-]{10,100}$/.test(t)) return Response.json({ ok: false, message: "قالب توکن درست نیست (مثل 123456789:AbC...)." });
  const base = `https://tapi.bale.ai/bot${t}`;
  try {
    const me = await fetch(`${base}/getMe`, { signal: AbortSignal.timeout(8000) }).then((r) => r.json());
    if (!me?.ok) return Response.json({ ok: false, message: "بله توکن را نپذیرفت؛ دوباره از @botfather کپی کنید." });
    const name = me.result?.username ? `@${me.result.username}` : me.result?.first_name;
    let sent = false;
    if (chatId && /^-?\d{3,20}$/.test(String(chatId).trim())) {
      const r = await fetch(`${base}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: Number(String(chatId).trim()), text: "✅ سلام! ربات شما درست کار می‌کند. (پیام آزمایشی کارگاه)" }),
        signal: AbortSignal.timeout(8000),
      }).then((x) => x.json());
      sent = Boolean(r?.ok);
    }
    await query(`INSERT INTO lab_runs (participant_id, lab, step, output, meta) VALUES ($1,'bale','token','ok',$2)`, [user.id, JSON.stringify({ bot: name, sent })]);
    return Response.json({
      ok: true,
      message: `ربات ${name} پیدا شد.${chatId ? (sent ? " پیام آزمایشی ارسال شد؛ بله را نگاه کنید." : " ارسال پیام ناموفق بود؛ اول در بله به ربات /start بفرستید و chat_id را دوباره بررسی کنید.") : ""}`,
    });
  } catch {
    return Response.json({
      ok: false,
      message:
        "سرور سایت به بله دسترسی نداشت (سرورهای بله معمولاً فقط از داخل ایران در دسترس‌اند). اشکالی ندارد: همین تست را با دستور curl یا پایتون روی کامپیوتر خودتان انجام دهید.",
    });
  }
}
