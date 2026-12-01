import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { Brand, Shell } from "@/components/ui";
import Link from "next/link";
import { LoginForm } from "./login-form";

export default async function LoginPage() {
  await connection();
  if (await getCurrentUser()) redirect("/");
  return (
    <Shell>
      <Brand />
      <LoginForm />
      <p className="mt-6 text-center text-xs text-muted">
        <Link href="/admin" className="underline-offset-4 hover:text-foreground hover:underline">
          ورود مدرس
        </Link>
      </p>
    </Shell>
  );
}

// Per-user page: render on every request.
export const instant = false;
