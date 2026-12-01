import type { ReactNode } from "react";

// Minimal, safe Markdown renderer for model output: headings, lists, bold, tables, paragraphs.
// Never uses dangerouslySetInnerHTML, so model text cannot inject HTML.

function inline(text: string, key: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((p, i) => {
    if (p.startsWith("**") && p.endsWith("**")) return <strong key={`${key}-${i}`}>{p.slice(2, -2)}</strong>;
    if (p.startsWith("`") && p.endsWith("`")) return <code key={`${key}-${i}`} className="rounded bg-surface-2 px-1">{p.slice(1, -1)}</code>;
    return p;
  });
}

export function Markdown({ text }: { text: string }) {
  const lines = text.replace(/\r/g, "").split("\n");
  const out: ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const t = line.trim();
    if (!t || /^```/.test(t)) {
      i++;
      continue;
    }
    const h = t.match(/^(#{1,4})\s+(.*)$/);
    if (h) {
      const size = ["text-xl", "text-lg", "text-base", "text-sm"][h[1].length - 1];
      out.push(
        <p key={i} className={`${size} mt-4 font-bold first:mt-0`}>
          {inline(h[2], `h${i}`)}
        </p>,
      );
      i++;
      continue;
    }
    if (t.startsWith("|")) {
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        const cells = lines[i].trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
        if (!cells.every((c) => /^:?-{2,}:?$/.test(c))) rows.push(cells);
        i++;
      }
      out.push(
        <div key={i} className="my-3 overflow-x-auto">
          <table className="w-full min-w-[480px] border-collapse text-sm">
            <tbody>
              {rows.map((r, ri) => (
                <tr key={ri}>
                  {r.map((c, ci) =>
                    ri === 0 ? (
                      <th key={ci} className="border border-border bg-surface-2 p-2 text-right font-semibold">
                        {inline(c, `t${i}${ri}${ci}`)}
                      </th>
                    ) : (
                      <td key={ci} className="border border-border p-2">
                        {inline(c, `t${i}${ri}${ci}`)}
                      </td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }
    if (/^([-*•]|\d+[.)])\s+/.test(t)) {
      const ordered = /^\d/.test(t);
      const items: string[] = [];
      while (i < lines.length && /^([-*•]|\d+[.)])\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^([-*•]|\d+[.)])\s+/, ""));
        i++;
      }
      const List = ordered ? "ol" : "ul";
      out.push(
        <List key={i} className={`my-2 grid gap-1 pr-5 leading-7 ${ordered ? "list-decimal" : "list-disc"}`}>
          {items.map((it, k) => (
            <li key={k}>{inline(it, `l${i}${k}`)}</li>
          ))}
        </List>,
      );
      continue;
    }
    out.push(
      <p key={i} className="my-2 leading-8">
        {inline(t, `p${i}`)}
      </p>,
    );
    i++;
  }
  return <div className="text-sm">{out}</div>;
}
