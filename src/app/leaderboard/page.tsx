import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getCurrentUser, isAdmin } from "@/lib/auth";
import { leaderboard } from "@/lib/challenge";
import { PageHeader } from "@/components/page-header";
import { Board } from "./board";

export default async function LeaderboardPage() {
  await connection();
  const [user, admin] = await Promise.all([getCurrentUser(), isAdmin()]);
  if (!user && !admin) redirect("/login");
  const initial = await leaderboard();
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:py-8">
      <PageHeader title="🏆 جدول امتیازات" back={user ? "/challenge" : "/admin"} backLabel={user ? "مسابقه" : "پنل مدرس"} />
      <Board initial={{ people: initial.people.slice(0, 200), units: initial.units }} myId={user?.id ?? null} />
    </main>
  );
}

export const instant = false;
