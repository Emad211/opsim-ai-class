"use client";

import { useState } from "react";
import { Alert, Button } from "@/components/ui";
import { Code } from "./station";

const STEPS = [
  "در بله، @botfather را جستجو کنید و «شروع» را بزنید.",
  "دستور /newbot را بفرستید، یک نام فارسی (مثلاً «یادآور من») و یک نام کاربری انگلیسی که به bot ختم شود بدهید.",
  "بات‌فادر یک «توکن» می‌دهد (مثل 123456789:AbCd…). این توکن مثل رمز است؛ جایی منتشرش نکنید.",
  "ربات تازه‌تان را در بله باز کنید و /start را بفرستید تا گفتگو ساخته شود.",
  "همین! وصل کردن توکن به ربات را برنامه آماده‌ای انجام می‌دهد که در مرحله آخر دانلود می‌کنید.",
];

const CURL = `# ۱) پیام‌های رسیده به ربات (chat_id را از اینجا پیدا کنید)
curl "https://tapi.bale.ai/bot<TOKEN>/getUpdates"

# ۲) فرستادن پیام از طرف ربات
curl -X POST "https://tapi.bale.ai/bot<TOKEN>/sendMessage" \\
     -H "Content-Type: application/json" \\
     -d '{"chat_id": <CHAT_ID>, "text": "سلام از ربات من!"}'`;

const PY = `import requests
TOKEN = "توکن خودتان"
API = f"https://tapi.bale.ai/bot{TOKEN}"

updates = requests.get(f"{API}/getUpdates").json()["result"]
chat_id = updates[-1]["message"]["chat"]["id"]       # آخرین کسی که به ربات پیام داده
requests.post(f"{API}/sendMessage", json={"chat_id": chat_id, "text": "سلام! ✅"})`;

export function BotSetup() {
  const [token, setToken] = useState("");
  const [chatId, setChatId] = useState("");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<{ ok: boolean; message: string } | null>(null);
  return (
    <div className="grid min-w-0 gap-4">
      <ol className="grid gap-2 text-sm leading-7">
        {STEPS.map((s, i) => (
          <li key={i} className="flex gap-3 rounded-xl bg-surface-2/60 p-3">
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent/15 text-xs text-accent-text">{(i + 1).toLocaleString("fa-IR")}</span>
            <span>{s}</span>
          </li>
        ))}
      </ol>
      <details className="rounded-xl border border-border p-3">
      <summary className="cursor-pointer text-sm font-semibold">برای همکاران فنی: اتصال مستقیم به ربات (اختیاری)</summary>
      <p className="mt-2 text-sm leading-7 text-muted">
        API ربات بله تقریباً همان API تلگرام است، فقط آدرسش فرق دارد: <span dir="ltr" className="font-mono text-foreground">https://tapi.bale.ai/bot&lt;TOKEN&gt;/METHOD</span>.
        دو متد کافی است: <b className="font-mono">getUpdates</b> برای گرفتن پیام‌ها و <b className="font-mono">sendMessage</b> برای جواب دادن.
      </p>
      <div className="grid min-w-0 gap-3 lg:grid-cols-2">
        <Code label="با curl (ترمینال)">{CURL}</Code>
        <Code label="با پایتون">{PY}</Code>
      </div>
      </details>
      <details className="rounded-xl border border-border p-3">
        <summary className="cursor-pointer text-sm font-semibold">امتحان توکن ربات خودتان (اختیاری)</summary>
        <p className="mt-2 text-xs leading-6 text-muted">توکن فقط یک بار برای تست استفاده می‌شود و هیچ‌جا ذخیره نمی‌شود.</p>
        <form
          className="mt-3 grid gap-2 sm:grid-cols-[2fr_1fr_auto]"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setRes(null);
            try {
              const r = await fetch("/api/learn/bale/token-test", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, chatId }) });
              setRes(await r.json());
            } catch {
              setRes({ ok: false, message: "ارتباط برقرار نشد." });
            }
            setBusy(false);
          }}
        >
          <input dir="ltr" value={token} onChange={(e) => setToken(e.target.value)} placeholder="123456789:AbCd..." autoComplete="off" className="h-11 min-w-0 rounded-xl border border-border bg-surface-2 px-3 text-sm" />
          <input dir="ltr" value={chatId} onChange={(e) => setChatId(e.target.value)} placeholder="chat_id (اختیاری)" className="h-11 min-w-0 rounded-xl border border-border bg-surface-2 px-3 text-sm" />
          <Button type="submit" disabled={busy || token.length < 10} className="!h-11 sm:!w-auto">
            {busy ? "…" : "تست"}
          </Button>
        </form>
        {res && (
          <div className="mt-2">
            <Alert tone={res.ok ? "info" : "danger"}>{res.message}</Alert>
          </div>
        )}
      </details>
    </div>
  );
}
