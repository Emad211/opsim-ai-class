"use client";

import { useRouter } from "next/navigation";

export function LogoutButton({ admin = false }: { admin?: boolean }) {
  const router = useRouter();
  return (
    <button
      className="rounded-lg border border-border px-3 py-1.5 text-sm text-muted transition hover:border-accent/60 hover:text-foreground"
      onClick={async () => {
        await fetch(`/api/auth/logout${admin ? "?admin=1" : ""}`, { method: "POST" });
        router.replace(admin ? "/admin" : "/login");
        router.refresh();
      }}
    >
      خروج
    </button>
  );
}
