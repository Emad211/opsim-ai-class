import { connection } from "next/server";
import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/auth";
import { query } from "@/lib/db";
import { getChallengeImages } from "@/lib/challenge-images";
import { IMAGES } from "@/data/image-challenge";
import { PageHeader } from "@/components/page-header";
import { ImageManager } from "./image-manager";

export default async function AdminImagesPage() {
  await connection();
  if (!(await isAdmin())) redirect("/admin");
  const [images, counts] = await Promise.all([
    getChallengeImages(),
    query<{ image_id: number; n: number }>(`SELECT image_id, count(*)::int AS n FROM prompt_attempts GROUP BY image_id`),
  ]);
  const byId = new Map(counts.map((c) => [c.image_id, c.n]));
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
      <PageHeader title="تصاویر مسابقه پرامپت" back="/admin" backLabel="پنل مدرس" />
      <p className="mb-5 text-sm leading-7 text-muted">
        هر تصویر را می‌توانید با آپلود عکس خودتان یا ساخت با هوش مصنوعی عوض کنید. «شرح مرجع» کلید داوری است و فقط داور هوش
        مصنوعی آن را می‌بیند؛ «پرامپت مرجع» بعد از تمام شدن فرصت‌ها به شرکت‌کننده نشان داده می‌شود.
      </p>
      <ImageManager
        images={images.map((i) => ({
          id: i.id,
          title: i.title,
          level: i.level,
          src: i.src,
          prompt: i.prompt,
          answerKey: i.answerKey,
          replaced: i.replaced,
          attempts: byId.get(i.id) ?? 0,
          original: IMAGES.find((o) => o.id === i.id)!.src,
        }))}
      />
    </main>
  );
}

export const instant = false;
