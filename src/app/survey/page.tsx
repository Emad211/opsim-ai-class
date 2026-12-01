import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { listQuestions, myAnswers } from "@/lib/survey";
import { getSection, sectionOpen } from "@/lib/settings";
import { PageHeader } from "@/components/page-header";
import { SectionTimer } from "@/components/section-timer";
import { SurveyForm } from "./survey-form";

export default async function SurveyPage() {
  await connection();
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const [section, questions, answers] = await Promise.all([getSection("survey"), listQuestions(), myAnswers(user.id)]);
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-6 sm:py-8">
      <PageHeader title="پرسشنامه" />
      <SectionTimer state={section} />
      <SurveyForm questions={questions} initial={answers} open={sectionOpen(section)} answered={Object.keys(answers).length > 0} />
    </main>
  );
}

export const instant = false;
