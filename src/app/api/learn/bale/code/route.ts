import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { savedPrompt } from "@/lib/bale-lab";
import { pythonBot } from "@/app/learn/bale/python-template";

/** Downloads a complete Python Bale bot with the participant's own (latest tested) prompt inside. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return new Response("unauthorized", { status: 401 });
  const prompt = await savedPrompt(user.id);
  await query(`INSERT INTO lab_runs (participant_id, lab, step, output) VALUES ($1,'bale','code','downloaded')`, [user.id]);
  return new Response(pythonBot(prompt, user.name), {
    headers: {
      "Content-Type": "text/x-python; charset=utf-8",
      "Content-Disposition": 'attachment; filename="bale_reminder_bot.py"',
      "Cache-Control": "no-store",
    },
  });
}
