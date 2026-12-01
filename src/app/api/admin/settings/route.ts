import { isAdmin } from "@/lib/auth";
import { getAllSections, getSection, setLimits, setSection, SECTIONS, type SectionKey } from "@/lib/settings";
import { setEnabledColumns } from "@/lib/extract";
import { COLUMNS, type ColumnKey } from "@/lib/extract-scoring";
import { getAISettings, PROVIDERS, saveAISettings, TASKS, testChoice, type ProviderId, type TaskId } from "@/lib/ai";

const err = (message: string, status = 400) => Response.json({ message }, { status });

/** Everything the instructor can change: section switches/timers, limits, AI providers and models. */
export async function POST(req: Request) {
  if (!(await isAdmin())) return err("ابتدا وارد پنل شوید.", 401);
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;

  switch (b.action) {
    case "section": {
      const key = b.section as SectionKey;
      if (!(key in SECTIONS)) return err("بخش نامعتبر");
      const cur = await getSection(key);
      const now = Date.now();
      let next = { ...cur };
      switch (b.op) {
        case "enable":
          next.enabled = true;
          break;
        case "disable":
          next.enabled = false;
          break;
        case "start": {
          // Open the section with a fresh countdown of N minutes.
          const min = Number(b.minutes);
          if (!(min > 0 && min <= 600)) return err("مدت باید بین ۱ تا ۶۰۰ دقیقه باشد.");
          next = { enabled: true, endsAt: new Date(now + min * 60_000).toISOString() };
          break;
        }
        case "add": {
          // Extend (or shorten with a negative value) the current countdown.
          const min = Number(b.minutes);
          if (!Number.isFinite(min) || Math.abs(min) > 600) return err("مقدار نامعتبر");
          const base = cur.endsAt && new Date(cur.endsAt).getTime() > now ? new Date(cur.endsAt).getTime() : now;
          next.endsAt = new Date(Math.max(now, base + min * 60_000)).toISOString();
          break;
        }
        case "clearTimer":
          next.endsAt = null;
          break;
        default:
          return err("عملیات نامعتبر");
      }
      await setSection(key, next);
      return Response.json({ ok: true, sections: await getAllSections() });
    }

    case "columns": {
      const cols = (Array.isArray(b.columns) ? b.columns : []).filter((k): k is ColumnKey => COLUMNS.some((c) => c.key === k));
      if (!cols.length) return err("حداقل یک ستون انتخاب کنید.");
      await setEnabledColumns(cols);
      return Response.json({ ok: true, columns: cols });
    }

    case "limits":
      return Response.json({ ok: true, limits: await setLimits((b.limits ?? {}) as Record<string, number>) });

    case "task": {
      const task = b.task as TaskId;
      const provider = b.provider as ProviderId;
      const model = String(b.model ?? "").trim();
      if (!(task in TASKS) || !(provider in PROVIDERS) || !model) return err("انتخاب نامعتبر");
      if (TASKS[task].kind === "image" && PROVIDERS[provider].image === "none") return err("این پروایدر ساخت تصویر ندارد.");
      const s = await getAISettings();
      s.tasks[task] = { provider, model };
      await saveAISettings(s);
      return Response.json({ ok: true });
    }

    case "provider": {
      const provider = b.provider as ProviderId;
      if (!(provider in PROVIDERS)) return err("پروایدر نامعتبر");
      const s = await getAISettings();
      if (typeof b.key === "string") {
        const key = b.key.trim();
        if (key) s.keys[provider] = key;
        else delete s.keys[provider];
      }
      if (b.budget !== undefined) {
        const v = Number(b.budget);
        if (!Number.isFinite(v) || v < 0 || v > 10_000) return err("بودجه نامعتبر");
        if (v > 0) s.budgets[provider] = v;
        else delete s.budgets[provider];
      }
      if (typeof b.baseUrl === "string") {
        const url = b.baseUrl.trim();
        if (url && !/^https:\/\/[^\s]+$/.test(url)) return err("آدرس باید با https شروع شود.");
        if (url) s.baseUrls[provider] = url;
        else delete s.baseUrls[provider];
      }
      await saveAISettings(s);
      return Response.json({ ok: true });
    }

    case "test": {
      const task = b.task as TaskId;
      const provider = b.provider as ProviderId;
      if (!(task in TASKS) || !(provider in PROVIDERS)) return err("انتخاب نامعتبر");
      return Response.json(await testChoice(task, { provider, model: String(b.model ?? "") }));
    }

    default:
      return err("عملیات نامعتبر");
  }
}
