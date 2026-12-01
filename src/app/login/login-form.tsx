"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, Button, Card, Field } from "@/components/ui";
import { UNITS } from "@/data/units";

type Match = { name: string; title: string | null; unit: string | null };
type Step = { kind: "phone" } | { kind: "confirm"; match: Match } | { kind: "name"; reason: "not_found" | "not_me" };

async function post(url: string, body: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { ok: res.ok, data: await res.json() };
}

export function LoginForm() {
  const router = useRouter();
  const [step, setStep] = useState<Step>({ kind: "phone" });
  const [identifier, setIdentifier] = useState("");
  const [name, setName] = useState("");
  const [unit, setUnit] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch {
      setError("ارتباط برقرار نشد؛ اینترنت را بررسی کنید و دوباره بزنید.");
    }
    setBusy(false);
  }

  function enter() {
    router.replace("/");
    router.refresh();
  }

  const lookup = () =>
    run(async () => {
      const { ok, data } = await post("/api/auth/login", { identifier });
      if (!ok) return setError(data.message);
      if (data.match) setStep({ kind: "confirm", match: data.match });
      else setStep({ kind: "name", reason: "not_found" });
    });

  const confirm = () =>
    run(async () => {
      const { ok, data } = await post("/api/auth/login", { identifier, confirm: true });
      if (!ok) return setError(data.message);
      enter();
    });

  const join = () =>
    run(async () => {
      const { ok, data } = await post("/api/auth/join", { identifier, name, unit });
      if (!ok) return setError(data.message);
      enter();
    });

  const back = (
    <Button
      variant="ghost"
      type="button"
      disabled={busy}
      onClick={() => {
        setError("");
        setStep({ kind: "phone" });
      }}
    >
      برگشت و اصلاح شماره
    </Button>
  );

  if (step.kind === "confirm") {
    const { match } = step;
    return (
      <Card>
        <p className="text-sm text-muted">این شما هستید؟</p>
        <p className="mt-2 text-2xl font-bold">{match.name}</p>
        {(match.title || match.unit) && (
          <p className="mt-1 text-sm leading-7 text-muted">{[match.title, match.unit].filter(Boolean).join(" · ")}</p>
        )}
        {error && <div className="mt-4"><Alert>{error}</Alert></div>}
        <div className="mt-6 grid gap-3">
          <Button onClick={confirm} disabled={busy} autoFocus>
            {busy ? "در حال ورود…" : "بله، خودم هستم"}
          </Button>
          <Button variant="ghost" onClick={() => setStep({ kind: "name", reason: "not_me" })} disabled={busy}>
            نه، من نیستم
          </Button>
        </div>
      </Card>
    );
  }

  if (step.kind === "name") {
    return (
      <Card>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            join();
          }}
        >
          <Alert tone="info">
            {step.reason === "not_found"
              ? "این شماره در لیست ثبت‌نام پیدا نشد؛ مشکلی نیست! فقط اسمتان را بنویسید تا وارد شوید."
              : "اسم خودتان را بنویسید تا با همین شماره وارد شوید."}
          </Alert>
          <Field
            label="نام و نام خانوادگی"
            name="name"
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
            required
          />
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">
              واحد سازمانی <span className="font-normal text-muted">(اختیاری)</span>
            </span>
            <select
              name="unit"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              className="h-12 w-full rounded-xl border border-border bg-surface-2 px-3 text-base text-foreground outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/30"
            >
              <option value="">انتخاب کنید…</option>
              {UNITS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
              <option value="سایر">سایر</option>
            </select>
          </label>
          {error && <Alert>{error}</Alert>}
          <Button type="submit" disabled={busy || name.trim().length < 2}>
            {busy ? "در حال ورود…" : "ورود به کلاس"}
          </Button>
          {back}
        </form>
      </Card>
    );
  }

  return (
    <Card>
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          lookup();
        }}
      >
        <Field
          label="شماره موبایل"
          name="identifier"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          dir="ltr"
          className="text-center text-lg tracking-wider"
          placeholder="09xx xxx xxxx"
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          hint="کد پرسنلی هم قبول است."
          autoFocus
          required
        />
        {error && <Alert>{error}</Alert>}
        <Button type="submit" disabled={busy || !identifier.trim()}>
          {busy ? "در حال بررسی…" : "ورود"}
        </Button>
      </form>
    </Card>
  );
}
