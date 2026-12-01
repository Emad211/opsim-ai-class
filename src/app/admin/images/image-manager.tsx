"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, Button, Card } from "@/components/ui";

type Img = {
  id: number;
  title: string;
  level: string;
  src: string;
  prompt: string;
  answerKey: string;
  replaced: boolean;
  attempts: number;
  original: string;
};

const LEVELS = ["آسان", "متوسط", "سخت"];
const fa = (n: number) => n.toLocaleString("fa-IR");
const input =
  "w-full rounded-xl border border-border bg-surface-2 px-3 py-2.5 text-base text-foreground outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/30";

async function api(body: unknown) {
  const res = await fetch("/api/admin/images", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || "خطا");
  return data;
}

/** Resize in the browser so uploads stay small (max 1600px, JPEG). */
async function shrink(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error("resize"))), "image/jpeg", 0.88));
}

export function ImageManager({ images }: { images: Img[] }) {
  const [editing, setEditing] = useState<number | null>(null);
  const current = images.find((i) => i.id === editing);
  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {images.map((img) => (
          <button
            key={img.id}
            onClick={() => setEditing(img.id)}
            className={`overflow-hidden rounded-2xl border bg-surface text-right transition hover:border-accent/60 ${editing === img.id ? "border-accent" : "border-border"}`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={img.src} alt={img.title} className="aspect-[4/3] w-full object-cover" />
            <div className="p-3">
              <p className="truncate text-sm font-semibold">
                {fa(img.id)}. {img.title}
              </p>
              <p className="mt-1 text-xs text-muted">
                {img.level} · {fa(img.attempts)} تلاش {img.replaced && <span className="text-accent-text">· تعویض‌شده</span>}
              </p>
            </div>
          </button>
        ))}
      </div>
      {current && <Editor key={current.id} img={current} onClose={() => setEditing(null)} />}
    </>
  );
}

function Editor({ img, onClose }: { img: Img; onClose: () => void }) {
  const router = useRouter();
  const [src, setSrc] = useState(img.src);
  const [title, setTitle] = useState(img.title);
  const [level, setLevel] = useState(img.level);
  const [prompt, setPrompt] = useState(img.prompt);
  const [answerKey, setAnswerKey] = useState(img.answerKey);
  const [genPrompt, setGenPrompt] = useState("");
  const [resetScores, setResetScores] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const changedImage = src !== img.src;

  async function run(name: string, fn: () => Promise<void>) {
    setBusy(name);
    setError("");
    setDone("");
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا");
    }
    setBusy(null);
  }

  const upload = (file: File) =>
    run("upload", async () => {
      const form = new FormData();
      form.append("file", new File([await shrink(file)], "upload.jpg", { type: "image/jpeg" }));
      form.append("imageId", String(img.id));
      const res = await fetch("/api/admin/images", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      setSrc(data.src);
      setAnswerKey("");
    });

  const generate = () =>
    run("generate", async () => {
      const data = await api({ action: "generate", imageId: img.id, prompt: genPrompt });
      setSrc(data.src);
      setPrompt(genPrompt);
      setAnswerKey("");
    });

  const describe = () =>
    run("describe", async () => {
      const data = await api({ action: "describe", imageId: img.id, src });
      setAnswerKey(data.answer_key);
      if (!prompt || changedImage) setPrompt(data.reference_prompt);
      if (changedImage && data.title_fa) setTitle(data.title_fa);
    });

  const save = () =>
    run("save", async () => {
      if (changedImage && resetScores && img.attempts > 0 && !confirm(`${fa(img.attempts)} تلاش ثبت‌شده برای این تصویر پاک می‌شود. ادامه می‌دهید؟`)) return;
      const data = await api({ action: "save", imageId: img.id, title, level, src, prompt, answerKey, resetScores: changedImage && resetScores });
      setDone(data.cleared ? `ذخیره شد و ${fa(data.cleared)} تلاش قبلی پاک شد.` : "ذخیره شد.");
      router.refresh();
    });

  const reset = () =>
    run("reset", async () => {
      if (!confirm("این تصویر به تصویر اصلی برگردد؟")) return;
      const data = await api({ action: "reset", imageId: img.id, resetScores });
      setDone(data.cleared ? `به تصویر اصلی برگشت و ${fa(data.cleared)} تلاش پاک شد.` : "به تصویر اصلی برگشت.");
      router.refresh();
      onClose();
    });

  return (
    <Card className="mt-6">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold">ویرایش تصویر {fa(img.id)}</h2>
        <button onClick={onClose} className="text-sm text-muted hover:text-foreground">
          بستن ✕
        </button>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="grid content-start gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt="" className="aspect-[4/3] w-full rounded-xl border border-border object-cover" />
          {changedImage && <p className="text-xs text-accent-text">تصویر جدید هنوز ذخیره نشده است.</p>}

          <div className="rounded-xl border border-border p-3">
            <p className="mb-2 text-sm font-semibold">۱) آپلود عکس خودتان</p>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={busy !== null}
              onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
              className="block w-full text-sm text-muted file:ml-3 file:rounded-lg file:border-0 file:bg-surface-2 file:px-3 file:py-2 file:text-foreground"
            />
            {busy === "upload" && <p className="mt-2 text-xs text-muted">در حال آپلود…</p>}
          </div>

          <div className="rounded-xl border border-border p-3">
            <p className="mb-2 text-sm font-semibold">۲) یا ساخت با هوش مصنوعی</p>
            <textarea
              value={genPrompt}
              onChange={(e) => setGenPrompt(e.target.value)}
              rows={4}
              dir="auto"
              placeholder="پرامپت تصویر جدید (انگلیسی نتیجه بهتری دارد)"
              className={input}
            />
            <Button variant="ghost" className="mt-2" disabled={busy !== null || genPrompt.trim().length < 10} onClick={generate}>
              {busy === "generate" ? "در حال ساخت تصویر… (تا ۳۰ ثانیه)" : "ساخت تصویر"}
            </Button>
          </div>
        </div>

        <div className="grid content-start gap-3">
          <label className="block">
            <span className="mb-1 block text-sm font-medium">عنوان</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} className={input} />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium">سطح</span>
            <select value={level} onChange={(e) => setLevel(e.target.value)} className={input}>
              {LEVELS.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 flex items-center justify-between text-sm font-medium">
              شرح مرجع (کلید داوری، مخفی)
              <button
                type="button"
                onClick={describe}
                disabled={busy !== null}
                className="rounded-lg border border-border bg-surface-2 px-2 py-1 text-xs hover:border-accent/60 disabled:opacity-50"
              >
                {busy === "describe" ? "در حال نوشتن…" : "✨ نوشتن خودکار با هوش مصنوعی"}
              </button>
            </span>
            <textarea value={answerKey} onChange={(e) => setAnswerKey(e.target.value)} rows={7} dir="auto" className={input} />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium">پرامپت مرجع (بعد از اتمام فرصت‌ها نمایش داده می‌شود)</span>
            <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={4} dir="auto" className={input} />
          </label>
          <label className="flex items-start gap-2 text-sm leading-6">
            <input type="checkbox" checked={resetScores} onChange={(e) => setResetScores(e.target.checked)} className="mt-1.5" />
            <span>
              با تعویض تصویر، تلاش‌های قبلی این تصویر پاک شود{img.attempts > 0 ? ` (الان ${fa(img.attempts)} تلاش)` : ""}. پیشنهاد می‌شود؛ نمره‌های
              قدیمی مربوط به تصویر قبلی است.
            </span>
          </label>
          {error && <Alert>{error}</Alert>}
          {done && <Alert tone="info">{done}</Alert>}
          <Button onClick={save} disabled={busy !== null}>
            {busy === "save" ? "در حال ذخیره…" : "ذخیره تغییرات"}
          </Button>
          {img.replaced && (
            <Button variant="ghost" onClick={reset} disabled={busy !== null}>
              برگشت به تصویر اصلی
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}
