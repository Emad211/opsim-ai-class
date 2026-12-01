import ExcelJS from "exceljs";
import { getCurrentUser, isAdmin } from "@/lib/auth";
import { query } from "@/lib/db";
import { COLUMNS, type ColumnKey, type Row } from "@/lib/extract-scoring";

type Detail = { cols: ColumnKey[]; results: { id: string; row: Row; correct: Partial<Record<ColumnKey, boolean>> }[] };

/** Excel of what the participant's prompt extracted (their real output, wrong cells marked red). */
export async function GET(_req: Request, ctx: RouteContext<"/api/extract/excel/[id]">) {
  const user = await getCurrentUser();
  const admin = !user && (await isAdmin());
  if (!user && !admin) return new Response("unauthorized", { status: 401 });
  const { id } = await ctx.params;
  const [a] = await query<{ detail: Detail; kind: string; participant_id: number }>(
    `SELECT detail, kind, participant_id FROM extract_attempts WHERE id = $1`,
    [Number(id)],
  );
  if (!a || (!admin && a.participant_id !== user!.id)) return new Response("not found", { status: 404 });

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("استخراج", { views: [{ rightToLeft: true, state: "frozen", ySplit: 1 }] });
  const cols = COLUMNS.filter((c) => a.detail.cols.includes(c.key));
  ws.columns = [{ header: "سند", key: "_doc", width: 12 }, ...cols.map((c) => ({ header: c.label, key: c.key, width: Math.max(14, c.label.length + 4) }))];
  ws.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFC8102E" } };
  for (const r of a.detail.results) {
    const row = ws.addRow({ _doc: r.id, ...Object.fromEntries(cols.map((c) => [c.key, r.row[c.key] ?? ""])) });
    cols.forEach((c, i) => {
      if (!r.correct[c.key]) row.getCell(i + 2).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFDE2E4" } };
    });
  }
  const buf = await wb.xlsx.writeBuffer();
  return new Response(new Uint8Array(buf as ArrayBuffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="extract-${a.kind}-${id}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
