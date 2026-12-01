import { connection } from "next/server";
import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/auth";
import { formatAnswer, KIND_LABELS, responses } from "@/lib/survey";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui";
import { SurveyEditor } from "./survey-editor";

const fa = (n: number) => n.toLocaleString("fa-IR");

export default async function AdminSurveyPage() {
  await connection();
  if (!(await isAdmin())) redirect("/admin");
  const { questions, people } = await responses();

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
      <PageHeader title="پرسشنامه" back="/admin" backLabel="پنل مدرس">
        <a href="/api/admin/survey" className="shrink-0 rounded-xl border border-ok/50 bg-ok/10 px-3 py-2 text-sm text-ok">
          ⬇ اکسل پاسخ‌ها
        </a>
      </PageHeader>

      <SurveyEditor questions={questions} kinds={KIND_LABELS} />

      <h2 className="mb-3 mt-8 text-lg font-bold">خلاصه پاسخ‌ها ({fa(people.length)} نفر)</h2>
      <div className="grid gap-3 md:grid-cols-2">
        {questions.map((q) => {
          const vals = people.map((p) => p.answers[q.id]).filter((v) => v !== undefined && v !== null && v !== "");
          let body: React.ReactNode;
          if (q.kind === "single" || q.kind === "multi") {
            const counts = q.options.map((o) => ({ o, n: vals.filter((v) => (Array.isArray(v) ? v.includes(o) : v === o)).length }));
            const max = Math.max(1, ...counts.map((c) => c.n));
            body = counts.map((c) => (
              <div key={c.o} className="grid grid-cols-[1fr_2fr_2rem] items-center gap-2 text-xs">
                <span className="truncate text-muted">{c.o}</span>
                <span className="h-2 overflow-hidden rounded-full bg-surface-2">
                  <span className="block h-full rounded-full bg-accent" style={{ width: `${(c.n / max) * 100}%` }} />
                </span>
                <span className="text-left tabular-nums">{fa(c.n)}</span>
              </div>
            ));
          } else if (q.kind === "scale") {
            const nums = vals.map(Number);
            const avg = nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0;
            body = (
              <p className="text-sm">
                میانگین: <b className="text-xl tabular-nums">{avg.toLocaleString("fa-IR", { maximumFractionDigits: 1 })}</b> از ۵ ·{" "}
                {[1, 2, 3, 4, 5].map((n) => `${fa(n)}: ${fa(nums.filter((x) => x === n).length)}`).join("  ")}
              </p>
            );
          } else {
            body = (
              <ul className="max-h-48 overflow-auto text-sm leading-7">
                {people
                  .filter((p) => p.answers[q.id])
                  .map((p) => (
                    <li key={p.id} className="border-t border-border py-1 first:border-t-0">
                      <span className="text-muted">{p.name}:</span> {formatAnswer(p.answers[q.id])}
                    </li>
                  ))}
              </ul>
            );
          }
          return (
            <Card key={q.id} className="!p-4">
              <p className="mb-2 text-sm font-semibold leading-6">
                {q.title} <span className="text-xs font-normal text-muted">({fa(vals.length)} پاسخ)</span>
              </p>
              <div className="grid gap-1.5">{body}</div>
            </Card>
          );
        })}
      </div>

      <h2 className="mb-3 mt-8 text-lg font-bold">پاسخ هر نفر</h2>
      <div className="overflow-x-auto rounded-2xl border border-border">
        <table className="w-full min-w-[720px] text-xs">
          <thead className="bg-surface-2 text-muted">
            <tr>
              <th className="p-2 text-right font-medium">نام</th>
              <th className="p-2 text-right font-medium">واحد</th>
              {questions.map((q, i) => (
                <th key={q.id} className="p-2 text-right font-medium" title={q.title}>
                  سؤال {fa(i + 1)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {people.map((p) => (
              <tr key={p.id} className="border-t border-border align-top">
                <td className="p-2 font-medium">{p.name}</td>
                <td className="p-2 text-muted">{p.unit}</td>
                {questions.map((q) => (
                  <td key={q.id} className="max-w-[16rem] p-2 leading-6">
                    {formatAnswer(p.answers[q.id] ?? null) || <span className="text-muted">—</span>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}

export const instant = false;
