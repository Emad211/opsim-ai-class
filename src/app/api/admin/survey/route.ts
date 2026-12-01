import ExcelJS from "exceljs";
import { isAdmin } from "@/lib/auth";
import { query } from "@/lib/db";
import { formatAnswer, KIND_LABELS, responses, type QKind } from "@/lib/survey";
import { cleanText } from "@/lib/normalize";

const err = (message: string, status = 400) => Response.json({ message }, { status });

/** Instructor: add / edit / delete / reorder questions. */
export async function POST(req: Request) {
  if (!(await isAdmin())) return err("ابتدا وارد پنل شوید.", 401);
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const id = Number(b.id);
  switch (b.action) {
    case "save": {
      const kind = String(b.kind) as QKind;
      const title = cleanText(b.title, 300);
      if (!(kind in KIND_LABELS) || title.length < 3) return err("نوع یا متن سؤال نامعتبر است.");
      const options = (Array.isArray(b.options) ? b.options : [])
        .map((o) => cleanText(o, 120))
        .filter(Boolean)
        .slice(0, 20);
      if ((kind === "single" || kind === "multi") && options.length < 2) return err("حداقل دو گزینه لازم است.");
      const opts = kind === "scale" ? options.slice(0, 2) : kind === "single" || kind === "multi" ? options : [];
      const required = Boolean(b.required);
      const active = b.active === undefined ? true : Boolean(b.active);
      if (id) {
        await query(`UPDATE survey_questions SET kind=$2, title=$3, options=$4, required=$5, active=$6 WHERE id=$1`, [
          id,
          kind,
          title,
          JSON.stringify(opts),
          required,
          active,
        ]);
      } else {
        await query(
          `INSERT INTO survey_questions (position, kind, title, options, required, active)
           VALUES ((SELECT COALESCE(MAX(position), 0) + 1 FROM survey_questions), $1,$2,$3,$4,$5)`,
          [kind, title, JSON.stringify(opts), required, active],
        );
      }
      return Response.json({ ok: true });
    }
    case "delete":
      await query(`DELETE FROM survey_questions WHERE id = $1`, [id]);
      return Response.json({ ok: true });
    case "move": {
      const dir = b.dir === "up" ? -1 : 1;
      const rows = await query<{ id: number }>(`SELECT id FROM survey_questions ORDER BY position, id`);
      const i = rows.findIndex((r) => r.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= rows.length) return Response.json({ ok: true });
      [rows[i], rows[j]] = [rows[j], rows[i]];
      for (let k = 0; k < rows.length; k++) await query(`UPDATE survey_questions SET position = $2 WHERE id = $1`, [rows[k].id, k + 1]);
      return Response.json({ ok: true });
    }
    default:
      return err("عملیات نامعتبر");
  }
}

/** Instructor: all answers as an Excel file. */
export async function GET() {
  if (!(await isAdmin())) return new Response("unauthorized", { status: 401 });
  const { questions, people } = await responses();
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("پاسخ‌ها", { views: [{ rightToLeft: true, state: "frozen", ySplit: 1 }] });
  ws.columns = [
    { header: "نام", key: "name", width: 24 },
    { header: "واحد", key: "unit", width: 26 },
    ...questions.map((q) => ({ header: q.title, key: `q${q.id}`, width: 36 })),
  ];
  ws.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFC8102E" } };
  ws.getRow(1).alignment = { wrapText: true, vertical: "middle" };
  for (const p of people)
    ws.addRow({ name: p.name, unit: p.unit ?? "", ...Object.fromEntries(questions.map((q) => [`q${q.id}`, formatAnswer(p.answers[q.id] ?? null)])) });
  const buf = await wb.xlsx.writeBuffer();
  return new Response(new Uint8Array(buf as ArrayBuffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="survey.xlsx"',
      "Cache-Control": "no-store",
    },
  });
}
