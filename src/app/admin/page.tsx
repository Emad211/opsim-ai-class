import { connection } from "next/server";
import { isAdmin } from "@/lib/auth";
import { query } from "@/lib/db";
import { Brand, Card, Shell } from "@/components/ui";
import { LogoutButton } from "@/components/logout-button";
import { AdminLogin } from "./admin-login";
import { ColumnsForm, LimitsForm, SectionControl } from "./controls";
import { getEnabledColumns } from "@/lib/extract";
import { COLUMNS } from "@/lib/extract-scoring";
import { getAllSections, getLimits, LIMIT_RANGES, SECTIONS, type SectionKey } from "@/lib/settings";

type Row = {
  id: number;
  name: string;
  unit: string | null;
  phone: string | null;
  alt_phones: string[];
  code: string | null;
  is_guest: boolean;
  first_login_at: string | null;
};

const fmt = new Intl.DateTimeFormat("fa-IR", { timeZone: "Asia/Tehran", dateStyle: "short", timeStyle: "short" });

export default async function AdminPage() {
  await connection();
  if (!(await isAdmin())) {
    return (
      <Shell>
        <Brand />
        <p className="-mt-4 mb-5 text-center text-sm text-muted">ورود مدرس با نام کاربری و رمز</p>
        <AdminLogin />
        <p className="mt-6 text-center text-xs text-muted">
          <a href="/login" className="underline-offset-4 hover:text-foreground hover:underline">
            ورود شرکت‌کننده‌ها با شماره موبایل
          </a>
        </p>
      </Shell>
    );
  }

  const rows = await query<Row>(
    `SELECT id, name, unit, phone, alt_phones, code, is_guest, first_login_at FROM participants
     ORDER BY first_login_at IS NULL, first_login_at DESC, id`,
  );
  const [sections, limits, counts, cols] = await Promise.all([
    getAllSections(),
    getLimits(),
    query<Record<string, number>>(
      `SELECT (SELECT count(*) FROM prompt_attempts)::int AS image,
              (SELECT count(*) FROM extract_attempts)::int AS extract,
              (SELECT count(DISTINCT participant_id) FROM survey_answers)::int AS survey,
              (SELECT count(DISTINCT participant_id) FROM lab_runs WHERE lab = 'meeting')::int AS meeting,
              (SELECT count(DISTINCT participant_id) FROM lab_runs WHERE lab = 'bale')::int AS bale`,
    ),
    getEnabledColumns(),
  ]);
  const joined = rows.filter((r) => r.first_login_at).length;
  const guests = rows.filter((r) => r.is_guest).length;

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">
      <header className="mb-6 flex items-center justify-between">
        <h1 className="text-xl font-bold">پنل مدرس</h1>
        <LogoutButton admin />
      </header>
      <nav className="mb-5 flex flex-wrap gap-2 text-sm">
        {[
          ["/admin/images", "🖼️ تصاویر مسابقه"],
          ["/admin/ai", "🤖 پروایدر و مدل‌ها"],
          ["/admin/survey", "📋 پرسشنامه و پاسخ‌ها"],
          ["/leaderboard", "🏆 جدول امتیازات (پروژکتور)"],
        ].map(([href, label]) => (
          <a key={href} href={href} className="rounded-xl border border-border bg-surface-2 px-3 py-2 hover:border-accent/60">
            {label}
          </a>
        ))}
      </nav>
      <div className="mb-5 grid gap-3">
        {(Object.keys(SECTIONS) as SectionKey[]).map((k) => (
          <SectionControl key={k} id={k} title={SECTIONS[k].title} state={sections[k]} attempts={counts[0][k] ?? 0} unit={k === "image" || k === "extract" ? "تلاش ثبت‌شده" : k === "survey" ? "نفر پاسخ داده" : "نفر شرکت کرده"} />
        ))}
      </div>
      <div className="mb-6">
        <LimitsForm limits={limits} labels={LIMIT_RANGES} />
      </div>
      <div className="mb-6">
        <ColumnsForm all={COLUMNS.map(({ key, label }) => ({ key, label }))} enabled={cols} />
      </div>
      <div className="mb-6 grid grid-cols-3 gap-3">
        {[
          ["کل لیست", rows.length],
          ["وارد شده", joined],
          ["ثبت‌نام جدید", guests],
        ].map(([k, v]) => (
          <Card key={k} className="!p-4 text-center">
            <p className="text-2xl font-bold tabular-nums">{Number(v).toLocaleString("fa-IR")}</p>
            <p className="mt-1 text-xs text-muted">{k}</p>
          </Card>
        ))}
      </div>
      <div className="overflow-x-auto rounded-2xl border border-border">
        <table className="w-full min-w-[560px] text-sm">
          <thead className="bg-surface-2 text-muted">
            <tr>
              <th className="p-3 text-right font-medium">نام</th>
              <th className="p-3 text-right font-medium">واحد</th>
              <th className="p-3 text-right font-medium">موبایل</th>
              <th className="p-3 text-right font-medium">ورود</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-border">
                <td className="p-3">
                  {r.name}
                  {r.is_guest && <span className="mr-2 rounded bg-accent/15 px-1.5 text-xs text-accent-text">جدید</span>}
                </td>
                <td className="p-3 text-muted">{r.unit}</td>
                <td className="p-3 tabular-nums text-muted" dir="ltr">
                  {[r.phone, ...r.alt_phones].filter(Boolean).join("، ") || "—"}
                </td>
                <td className="p-3">
                  {r.first_login_at ? (
                    <span className="text-ok">{fmt.format(new Date(r.first_login_at))}</span>
                  ) : (
                    <span className="text-muted">—</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}

// Per-user page: render on every request.
export const instant = false;
