import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { attemptsLeft, summarize, userAttempts } from "@/lib/challenge";
import { getLimits, getSection, sectionOpen } from "@/lib/settings";
import { SectionTimer } from "@/components/section-timer";
import { getChallengeImages } from "@/lib/challenge-images";
import { PageHeader } from "@/components/page-header";
import { PromptLab, type Attempt } from "./prompt-lab";

export default async function ChallengeImagePage({ params }: PageProps<"/challenge/[id]">) {
  await connection();
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { id } = await params;
  const IMAGES = await getChallengeImages();
  const image = IMAGES.find((i) => i.id === Number(id));
  if (!image) notFound();

  const [section, limits, all] = await Promise.all([getSection("image"), getLimits(), userAttempts(user.id)]);
  const open = sectionOpen(section);
  const mine = all.filter((a) => a.image_id === image.id);
  const left = attemptsLeft(mine.length, limits.imageAttempts);
  const { generations } = summarize(all);

  const attempts: Attempt[] = mine.map((a) => {
    const fb = a.feedback ? JSON.parse(a.feedback) : {};
    return {
      id: a.id,
      prompt: a.prompt,
      score: a.score,
      breakdown: a.breakdown,
      notes: fb.notes ?? {},
      strengths: fb.strengths ?? [],
      missing: fb.missing ?? [],
      tip: fb.tip ?? "",
      generatedUrl: a.generated_url,
    };
  });

  const idx = IMAGES.findIndex((i) => i.id === image.id);
  const next = IMAGES[(idx + 1) % IMAGES.length].id;

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:py-8">
      <PageHeader title={`${image.id.toLocaleString("fa-IR")}. ${image.title}`} back="/challenge" backLabel="همه تصاویر" />
      <SectionTimer state={section} />
      <PromptLab
        image={{ id: image.id, title: image.title, src: image.src, level: image.level }}
        initialAttempts={attempts}
        initialLeft={left}
        initialGenLeft={Math.max(0, limits.imageGenerations - generations)}
        maxAttempts={limits.imageAttempts}
        open={open}
        referencePrompt={left === 0 ? image.prompt : null}
        nextId={next}
      />
    </main>
  );
}

export const instant = false;
