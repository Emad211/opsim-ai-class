"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, Button, Card, Field } from "@/components/ui";

export function AdminLogin() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Card>
      <form
        className="grid gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          const res = await fetch("/api/admin/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ username, password }),
          });
          if (res.ok) router.refresh();
          else setError((await res.json()).message);
          setBusy(false);
        }}
      >
        <Field label="نام کاربری" name="username" dir="ltr" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} required />
        <Field label="رمز عبور" type="password" autoComplete="current-password" name="password" dir="ltr" value={password} onChange={(e) => setPassword(e.target.value)} required />
        {error && <Alert>{error}</Alert>}
        <Button type="submit" disabled={busy}>
          ورود به پنل
        </Button>
      </form>
    </Card>
  );
}
