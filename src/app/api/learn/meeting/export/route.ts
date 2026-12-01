import ExcelJS from "exceljs";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { LAB, latestOutput, MEETING, meetingContext, parseActions, STEPS } from "@/lib/meeting-lab";

async function latestPrompt(uid: number, step: string) {
  const [r] = await query<{ prompt: string }>(
    `SELECT prompt FROM lab_runs WHERE participant_id = $1 AND lab = $2 AND step = $3 ORDER BY created_at DESC LIMIT 1`,
    [uid, LAB, step],
  );
  return r?.prompt || null;
}

const file = (body: BodyInit, type: string, name: string) =>
  new Response(body, { headers: { "Content-Type": type, "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "no-store" } });

const py = (s: string) => JSON.stringify(s); // JSON string literals are valid Python string literals

/** Downloads: the minutes (.md), the action list (.xlsx) and the whole pipeline as a runnable Python script. */
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return new Response("unauthorized", { status: 401 });
  const kind = new URL(req.url).searchParams.get("kind");

  if (kind === "minutes") {
    const md = await latestOutput(user.id, "minutes");
    if (!md) return new Response("ابتدا مرحله صورت‌جلسه را اجرا کنید.", { status: 404 });
    return file("﻿" + md, "text/markdown; charset=utf-8", "minutes.md");
  }

  if (kind === "actions") {
    const out = await latestOutput(user.id, "actions");
    const actions = out ? parseActions(out) : [];
    if (!actions.length) return new Response("ابتدا مرحله اقدامات را اجرا کنید.", { status: 404 });
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("اقدامات", { views: [{ rightToLeft: true, state: "frozen", ySplit: 1 }] });
    ws.columns = [
      { header: "ردیف", key: "i", width: 6 },
      { header: "اقدام", key: "task", width: 60 },
      { header: "مسئول", key: "owner", width: 26 },
      { header: "مهلت", key: "due", width: 18 },
      { header: "اولویت", key: "priority", width: 12 },
      { header: "وضعیت", key: "status", width: 14 },
    ];
    ws.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFC8102E" } };
    actions.forEach((a, i) => ws.addRow({ i: i + 1, ...a, status: "باز" }));
    const buf = await wb.xlsx.writeBuffer();
    return file(new Uint8Array(buf as ArrayBuffer), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "actions.xlsx");
  }

  if (kind === "py") {
    const [clean, minutes, actions] = await Promise.all([latestPrompt(user.id, "clean"), latestPrompt(user.id, "minutes"), latestPrompt(user.id, "actions")]);
    const code = `# -*- coding: utf-8 -*-
"""
دستیار صورت‌جلسه — پایپ‌لاین ساخته‌شده در کارگاه «${MEETING.title}»
مراحل: صدا ← متن (STT) ← پاک‌سازی و گوینده‌ها ← صورت‌جلسه رسمی ← فهرست اقدامات (اکسل)

نصب:   pip install openai openpyxl
تنظیم (هر سرویس سازگار با OpenAI: AvalAI، Experiential، GapGPT، ...):
  set LLM_API_KEY=...            (لینوکس/مک: export LLM_API_KEY=...)
  set LLM_BASE_URL=https://api.avalai.ir/v1
  set LLM_MODEL=gemini-3.6-flash
  set STT_MODEL=gpt-4o-mini-transcribe
اجرا:  python meeting_assistant.py meeting.mp3
"""
import json, os, re, sys
from openai import OpenAI
from openpyxl import Workbook

client = OpenAI(api_key=os.environ["LLM_API_KEY"], base_url=os.environ.get("LLM_BASE_URL", "https://api.avalai.ir/v1"))
LLM_MODEL = os.environ.get("LLM_MODEL", "gemini-3.6-flash")
STT_MODEL = os.environ.get("STT_MODEL", "gpt-4o-mini-transcribe")

# اطلاعات جلسه (برای هر جلسه عوض کنید)
CONTEXT = ${py(meetingContext())}

# پرامپت‌های شما از کارگاه
CLEAN_PROMPT = ${py(clean ?? STEPS.clean.template)}
MINUTES_PROMPT = ${py(minutes ?? STEPS.minutes.template)}
ACTIONS_PROMPT = ${py(actions ?? STEPS.actions.template)}


def transcribe(path):
    # فایل‌های طولانی‌تر از ~۲۰ دقیقه را قبلاً با ffmpeg تکه کنید
    with open(path, "rb") as f:
        r = client.audio.transcriptions.create(model=STT_MODEL, file=f, language="fa")
    return r.text


def ask(system, text):
    r = client.chat.completions.create(
        model=LLM_MODEL,
        messages=[{"role": "system", "content": system}, {"role": "user", "content": CONTEXT + "\\n\\n---\\nمتن جلسه:\\n" + text}],
    )
    return r.choices[0].message.content


def main(audio):
    print("۱) تبدیل صدا به متن ...")
    raw = transcribe(audio)
    print("۲) پاک‌سازی و تشخیص گوینده ...")
    clean = ask(CLEAN_PROMPT, raw)
    print("۳) نوشتن صورت‌جلسه ...")
    minutes = ask(MINUTES_PROMPT, clean)
    print("۴) استخراج اقدامات ...")
    actions_text = ask(ACTIONS_PROMPT, clean)

    with open("transcript.txt", "w", encoding="utf-8") as f:
        f.write(clean)
    with open("minutes.md", "w", encoding="utf-8") as f:
        f.write(minutes)

    m = re.search(r"\\[.*\\]", actions_text, re.S)
    actions = json.loads(m.group(0)) if m else []
    wb = Workbook()
    ws = wb.active
    ws.title = "اقدامات"
    ws.sheet_view.rightToLeft = True
    ws.append(["اقدام", "مسئول", "مهلت", "اولویت"])
    for a in actions:
        ws.append([a.get("task"), a.get("owner"), a.get("due"), a.get("priority")])
    wb.save("actions.xlsx")
    print(f"تمام شد: minutes.md و actions.xlsx ({len(actions)} اقدام)")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit("استفاده: python meeting_assistant.py meeting.mp3")
    main(sys.argv[1])
`;
    return file(code, "text/x-python; charset=utf-8", "meeting_assistant.py");
  }

  return new Response("نوع نامعتبر", { status: 400 });
}
