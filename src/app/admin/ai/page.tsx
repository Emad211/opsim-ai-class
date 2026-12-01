import { connection } from "next/server";
import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/auth";
import { AUDIO_PRESETS, getAISettings, IMAGE_PRESETS, PROVIDERS, providerBase, TASKS, usageSummary, VISION_PRESETS, type ProviderId } from "@/lib/ai";
import { PageHeader } from "@/components/page-header";
import { AIPanel } from "./ai-panel";

export default async function AdminAIPage() {
  await connection();
  if (!(await isAdmin())) redirect("/admin");
  const [s, usage] = await Promise.all([getAISettings(), usageSummary()]);
  const spent = (id: string) => usage.filter((u) => u.provider === id).reduce((t, u) => t + u.cost, 0);
  const providers = (Object.keys(PROVIDERS) as ProviderId[]).map((id) => ({
    id,
    name: PROVIDERS[id].name,
    image: PROVIDERS[id].image,
    note: PROVIDERS[id].note ?? "",
    baseUrl: providerBase(s, id),
    // Never send keys to the browser: only where the key comes from and its last 4 chars.
    keySource: s.keys[id] ? "panel" : process.env[PROVIDERS[id].keyEnv] ? "env" : "none",
    keyHint: (s.keys[id] || process.env[PROVIDERS[id].keyEnv] || "").slice(-4),
    spent: spent(id),
    budget: s.budgets[id] ?? 0,
  }));
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">
      <PageHeader title="پروایدر و مدل‌های هوش مصنوعی" back="/admin" backLabel="پنل مدرس" />
      <AIPanel
        tasks={Object.entries(TASKS).map(([id, t]) => ({ id, ...t, choice: s.tasks[id as keyof typeof TASKS] }))}
        providers={providers}
        visionPresets={VISION_PRESETS}
        imagePresets={IMAGE_PRESETS}
        audioPresets={AUDIO_PRESETS}
        usage={usage}
      />
    </main>
  );
}

export const instant = false;
