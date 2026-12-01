import "server-only";
import { query } from "./db";
import { IMAGES, type ChallengeImage } from "@/data/image-challenge";

type Override = { image_id: number; title: string; level: ChallengeImage["level"]; src: string; prompt: string; answer_key: string };

/** Built-in reference images with the instructor's replacements applied. */
export async function getChallengeImages(): Promise<(ChallengeImage & { replaced: boolean })[]> {
  const rows = await query<Override>(`SELECT image_id, title, level, src, prompt, answer_key FROM challenge_overrides`);
  const byId = new Map(rows.map((r) => [r.image_id, r]));
  return IMAGES.map((img) => {
    const o = byId.get(img.id);
    return o
      ? { id: img.id, title: o.title, level: o.level, src: o.src, prompt: o.prompt, answerKey: o.answer_key, replaced: true }
      : { ...img, replaced: false };
  });
}

export async function getChallengeImage(id: number) {
  return (await getChallengeImages()).find((i) => i.id === id);
}

export const LEVELS: ChallengeImage["level"][] = ["آسان", "متوسط", "سخت"];
