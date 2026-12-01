import "server-only";
import { getJSONSetting, writeSetting } from "./settings";
import { mockResponse } from "./ai-mocks";
import { query } from "./db";

// ============ Providers (all OpenAI-compatible) ============
export type ImageMode = "images" | "chat" | "none";
export type ProviderId = "avalai" | "openrouter" | "experiential" | "gapgpt" | "metis" | "gilas" | "liara" | "morshed";

export const PROVIDERS: Record<ProviderId, { name: string; baseUrl: string; keyEnv: string; image: ImageMode; note?: string }> = {
  avalai: { name: "AvalAI (ایرانی)", baseUrl: "https://api.avalai.ir/v1", keyEnv: "AVALAI_API_KEY", image: "images" },
  openrouter: { name: "OpenRouter", baseUrl: "https://openrouter.ai/api/v1", keyEnv: "OPENROUTER_API_KEY", image: "chat" },
  experiential: { name: "Experiential Labs", baseUrl: "https://api.experientiallabs.ai/v1", keyEnv: "EXPERIENTIAL_API_KEY", image: "images" },
  gapgpt: { name: "GapGPT (ایرانی)", baseUrl: "https://api.gapgpt.app/v1", keyEnv: "GAPGPT_API_KEY", image: "images" },
  metis: { name: "Metis (ایرانی)", baseUrl: "https://api.metisai.ir/openai/v1", keyEnv: "METIS_API_KEY", image: "images" },
  gilas: { name: "Gilas (ایرانی)", baseUrl: "https://api.gilas.io/v1", keyEnv: "GILAS_API_KEY", image: "none" },
  liara: {
    name: "Liara (ایرانی)",
    baseUrl: "",
    keyEnv: "LIARA_API_KEY",
    image: "none",
    note: "آدرس اختصاصی workspace را از پنل لیارا وارد کنید: https://ai.liara.ir/api/<workspace>/v1",
  },
  morshed: { name: "Morshed (ایرانی)", baseUrl: "https://api.morshed.ai/v1", keyEnv: "MORSHED_API_KEY", image: "images" },
};

// ============ Model presets ============
// Same model under each provider's naming. Providers missing from `ids` fall back to the OpenRouter-style
// "vendor/model" id (Experiential) or the bare id (Iranian resellers mirror AvalAI-style names).
export type Preset = { id: string; label: string; tier: string; price: string; ids: Partial<Record<ProviderId, string>> };

const vendorIds = (bare: string, vendor: string): Partial<Record<ProviderId, string>> => ({
  avalai: bare,
  gapgpt: bare,
  metis: bare,
  gilas: bare,
  liara: `${vendor}/${bare}`,
  morshed: bare,
  openrouter: `${vendor}/${bare}`,
  experiential: bare,
});

export const VISION_PRESETS: Preset[] = [
  {
    id: "claude-haiku-5.5",
    label: "Claude Haiku 5.5",
    tier: "خیلی ارزان، دقیق",
    price: "≈۰٫۰۰۰۵$ هر بار",
    ids: { ...vendorIds("claude-haiku-5-5", "anthropic"), openrouter: "anthropic/claude-haiku-5.5", experiential: "claude-haiku-5.5" },
  },
  { id: "gemini-3.1-flash-lite", label: "Gemini 3.1 Flash Lite", tier: "خیلی ارزان و سریع", price: "≈۰٫۰۰۱$ هر بار", ids: vendorIds("gemini-3.1-flash-lite", "google") },
  { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash Lite", tier: "ارزان و خیلی سریع", price: "≈۰٫۰۰۲$ هر بار", ids: vendorIds("gemini-3.5-flash-lite", "google") },
  { id: "gpt-5.6-luna", label: "GPT-5.6 Luna", tier: "ارزان و سریع", price: "≈۰٫۰۰۲$ هر بار", ids: vendorIds("gpt-5.6-luna", "openai") },
  { id: "gemini-3.6-flash", label: "Gemini 3.6 Flash", tier: "متعادل (پیشنهادی)", price: "≈۰٫۰۰۷$ هر بار", ids: vendorIds("gemini-3.6-flash", "google") },
  { id: "gemini-3.8-flash", label: "Gemini 3.8 Flash", tier: "متعادل، جدیدتر", price: "≈۰٫۰۰۸$ هر بار", ids: vendorIds("gemini-3.8-flash", "google") },
  { id: "gpt-5.4", label: "GPT-5.4", tier: "قوی", price: "≈۰٫۰۱۵$ هر بار", ids: vendorIds("gpt-5.4", "openai") },
  {
    id: "claude-sonnet-5.5",
    label: "Claude Sonnet 5.5",
    tier: "خیلی قوی، کندتر",
    price: "≈۰٫۰۲$ هر بار",
    ids: { ...vendorIds("claude-sonnet-5-5", "anthropic"), openrouter: "anthropic/claude-sonnet-5.5", experiential: "claude-sonnet-5.5" },
  },
];

export const AUDIO_PRESETS: Preset[] = [
  { id: "mini-transcribe", label: "GPT-4o mini Transcribe", tier: "ارزان و دقیق", price: "≈۰٫۰۰۳$ هر دقیقه", ids: { experiential: "gpt-4o-mini-transcribe", avalai: "gpt-4o-mini-transcribe", gapgpt: "gpt-4o-mini-transcribe", metis: "gpt-4o-mini-transcribe" } },
  { id: "transcribe", label: "GPT-4o Transcribe", tier: "دقیق‌تر", price: "≈۰٫۰۰۶$ هر دقیقه", ids: { experiential: "gpt-4o-transcribe", avalai: "gpt-4o-transcribe", gapgpt: "gpt-4o-transcribe", metis: "gpt-4o-transcribe" } },
  { id: "diarize", label: "GPT-4o Transcribe Diarize", tier: "با تشخیص گوینده", price: "≈۰٫۰۰۶$ هر دقیقه", ids: { experiential: "gpt-4o-transcribe-diarize", avalai: "gpt-4o-transcribe-diarize" } },
  { id: "whisper", label: "Whisper", tier: "کلاسیک", price: "≈۰٫۰۰۶$ هر دقیقه", ids: { experiential: "whisper-1", avalai: "whisper-1", gapgpt: "whisper-1", metis: "whisper-1", gilas: "whisper-1" } },
];

export const IMAGE_PRESETS: Preset[] = [
  {
    id: "flash-lite-image",
    label: "Gemini 3.1 Flash Lite Image",
    tier: "ارزان",
    price: "≈۰٫۰۲$ هر تصویر",
    ids: { experiential: "gemini-3.1-flash-lite-image", avalai: "gemini-3.1-flash-lite-image", openrouter: "google/gemini-3.1-flash-lite-image" },
  },
  { id: "flux-klein", label: "FLUX.2 Klein 9B", tier: "ارزان و سریع", price: "۰٫۰۱۵$ هر تصویر", ids: { avalai: "cf.flux-2-klein-9b" } },
  { id: "flux-pro", label: "FLUX.2 Pro", tier: "کیفیت بالا", price: "۰٫۰۳$ هر تصویر", ids: { avalai: "flux.2-pro" } },
  {
    id: "nano-banana",
    label: "Gemini 2.5 Flash Image",
    tier: "متعادل",
    price: "۰٫۰۴$ هر تصویر",
    ids: { avalai: "gemini-2.5-flash-image", experiential: "gemini-2.5-flash-image", openrouter: "google/gemini-2.5-flash-image", gapgpt: "gemini-2.5-flash-image", metis: "gemini-2.5-flash-image", morshed: "gemini-2.5-flash-image" },
  },
  {
    id: "gemini-image",
    label: "Gemini 3.1 Flash Image",
    tier: "کیفیت عالی",
    price: "۰٫۰۷$ هر تصویر",
    ids: { avalai: "gemini-3.1-flash-image", experiential: "gemini-3.1-flash-image", openrouter: "google/gemini-3.1-flash-image", gapgpt: "gemini-3.1-flash-image", metis: "gemini-3.1-flash-image", morshed: "gemini-3.1-flash-image" },
  },
  { id: "gpt-image", label: "GPT Image 1 Mini", tier: "متعادل", price: "≈۰٫۰۲$ هر تصویر", ids: { avalai: "gpt-image-1-mini", gapgpt: "gpt-image-1-mini", metis: "gpt-image-1-mini" } },
];

// ============ Tasks: each AI job on the site has its own provider + model ============
export type TaskId = "judge" | "image" | "refImage" | "describe" | "extract" | "extractJudge" | "lab" | "stt";
export const TASKS: Record<TaskId, { label: string; kind: "chat" | "image" | "audio"; desc: string }> = {
  judge: { label: "داور مسابقه تصویر", kind: "chat", desc: "پرامپت را با تصویر مرجع مقایسه و نمره می‌دهد (نیاز به دید تصویری)" },
  image: { label: "ساخت تصویر شرکت‌کننده", kind: "image", desc: "تصویری که با پرامپت شرکت‌کننده ساخته می‌شود" },
  refImage: { label: "ساخت تصویر مرجع (مدرس)", kind: "image", desc: "وقتی مدرس تصویر جدید با هوش مصنوعی می‌سازد" },
  describe: { label: "نوشتن شرح مرجع", kind: "chat", desc: "شرح دقیق تصویر برای کلید داوری" },
  extract: { label: "اجرای پرامپت استخراج روی سند", kind: "chat", desc: "پرامپت شرکت‌کننده روی تصویر سند اجرا می‌شود" },
  extractJudge: { label: "نمره کیفیت پرامپت استخراج", kind: "chat", desc: "کیفیت نوشتن پرامپت استخراج را می‌سنجد" },
  lab: { label: "کارگاه‌ها (دستیار جلسات و ربات بله)", kind: "chat", desc: "پرامپت‌هایی که شرکت‌کننده‌ها در کارگاه‌ها می‌نویسند اجرا می‌شود" },
  stt: { label: "تبدیل گفتار به متن", kind: "audio", desc: "فایل صوتی جلسه را به متن تبدیل می‌کند" },
};

export type TaskChoice = { provider: ProviderId; model: string };
export type AISettings = {
  tasks: Record<TaskId, TaskChoice>;
  keys: Partial<Record<ProviderId, string>>;
  baseUrls: Partial<Record<ProviderId, string>>;
  budgets: Partial<Record<ProviderId, number>>; // USD cap per provider; calls stop when it is reached
};

const DEFAULT_AI: AISettings = {
  tasks: {
    // Cheapest models that tested well (live benchmarks on Experiential Labs, Nov 2026).
    judge: { provider: "experiential", model: "claude-haiku-5.5" },
    image: { provider: "experiential", model: "gemini-3.1-flash-lite-image" },
    refImage: { provider: "experiential", model: "gemini-3.1-flash-lite-image" },
    describe: { provider: "experiential", model: "claude-haiku-5.5" },
    extract: { provider: "experiential", model: "gemini-3.1-flash-lite" },
    extractJudge: { provider: "experiential", model: "gemini-3.1-flash-lite" },
    lab: { provider: "experiential", model: "gemini-3.1-flash-lite" },
    stt: { provider: "experiential", model: "gpt-4o-mini-transcribe" },
  },
  keys: {},
  baseUrls: {},
  budgets: { experiential: 6 },
};

export async function getAISettings(): Promise<AISettings> {
  const s = await getJSONSetting<AISettings>("ai", DEFAULT_AI);
  return {
    tasks: { ...DEFAULT_AI.tasks, ...s.tasks },
    keys: s.keys ?? {},
    baseUrls: s.baseUrls ?? {},
    budgets: { ...DEFAULT_AI.budgets, ...(s.budgets ?? {}) },
  };
}
export const saveAISettings = (s: AISettings) => writeSetting("ai", s);

export function providerKey(s: AISettings, p: ProviderId): string | undefined {
  return s.keys[p] || process.env[PROVIDERS[p].keyEnv] || undefined;
}
export function providerBase(s: AISettings, p: ProviderId): string {
  return (s.baseUrls[p] || PROVIDERS[p].baseUrl).replace(/\/+$/, "");
}

// ============ Calls ============
export class AIError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

/** Student-facing text when a provider's spending cap is reached (null for other errors). */
export function budgetMessage(e: unknown): string | null {
  const msg = e instanceof Error ? e.message : typeof e === "string" ? e : "";
  return (e instanceof AIError && e.status === 402) || /بودجه/.test(msg)
    ? "سقف هزینه هوش مصنوعی کلاس پر شده است؛ لطفاً به مدرس خبر بدهید (از فرصت شما چیزی کم نشد)."
    : null;
}

// Local testing only: AVALAI_MOCK=1 returns fake but well-formed responses without calling any provider.
const MOCK = process.env.AVALAI_MOCK === "1" && !process.env.VERCEL;

function retryDelay(h: Headers, attempt: number): number {
  const raw = h.get("retry-after-ms") ?? h.get("x-ratelimit-reset-requests") ?? h.get("retry-after") ?? "";
  let ms = 0;
  for (const [, n, u] of raw.matchAll(/([\d.]+)\s*(ms|s|m)?/g)) ms += Number(n) * (u === "ms" ? 1 : u === "m" ? 60_000 : 1000);
  return Math.min(10_000, Math.max(ms, 1500 * 2 ** attempt)) + Math.random() * 700;
}

async function post(task: TaskId, path: string, body: Record<string, unknown>, timeoutMs: number, override?: TaskChoice) {
  const s = await getAISettings();
  const choice = override ?? s.tasks[task];
  const payload: Record<string, unknown> = { ...body, model: choice.model };
  // reasoning_effort is only understood by some routes; drop it elsewhere to avoid 400s.
  if (choice.provider !== "avalai") delete payload.reasoning_effort;
  if (MOCK) return mockResponse(path, payload) as Record<string, unknown>;
  const key = providerKey(s, choice.provider);
  const base = providerBase(s, choice.provider);
  if (!key) throw new AIError(`کلید API برای ${PROVIDERS[choice.provider].name} تنظیم نشده است`, 500);
  if (!base) throw new AIError(`آدرس API برای ${PROVIDERS[choice.provider].name} تنظیم نشده است`, 500);
  const budget = s.budgets[choice.provider];
  if (budget !== undefined && budget > 0 && (await spentUSD(choice.provider)) >= budget)
    throw new AIError(`بودجه ${PROVIDERS[choice.provider].name} (${budget}$) تمام شده است؛ مدرس باید پروایدر یا بودجه را عوض کند`, 402);

  // Many people submit at once in class: on 429 wait for the reset hint and retry a few times.
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${base}${path}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "X-Title": "OPSIM AI class" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await res.text();
    if (res.ok) {
      const data = JSON.parse(text) as Record<string, unknown>;
      await recordUsage(choice, task, path, data).catch(() => {});
      return data;
    }
    if ((res.status === 429 || res.status === 503) && attempt < 4) {
      await new Promise((r) => setTimeout(r, retryDelay(res.headers, attempt)));
      continue;
    }
    throw new AIError(`${choice.provider}/${choice.model} ${path} ${res.status}: ${text.slice(0, 300)}`, res.status);
  }
}

// ============ Spend tracking ============
type Usage = { prompt_tokens?: number; completion_tokens?: number; cost?: number };

async function recordUsage(choice: TaskChoice, task: TaskId, path: string, data: Record<string, unknown>) {
  const u = (data?.usage ?? {}) as Usage;
  let cost = typeof u.cost === "number" ? u.cost : null;
  if (cost === null) {
    const p = PRICE_PER_M[choice.model];
    if (p) cost = ((u.prompt_tokens ?? 0) * p[0] + (u.completion_tokens ?? 0) * p[1]) / 1e6;
    else if (path === "/images/generations") cost = IMAGE_PRICE[choice.model] ?? null;
  }
  await query(
    `INSERT INTO ai_usage (provider, model, task, prompt_tokens, completion_tokens, cost) VALUES ($1,$2,$3,$4,$5,$6)`,
    [choice.provider, choice.model, task, u.prompt_tokens ?? 0, u.completion_tokens ?? 0, cost],
  );
}

/** Estimated prices (USD per 1M tokens) for providers that do not report cost in the response. */
const PRICE_PER_M: Record<string, [number, number]> = {
  "gemini-3.6-flash": [1.5, 7.5],
  "gemini-3.5-flash-lite": [0.3, 2.5],
  "gemini-3.1-flash-lite": [0.25, 1.5],
  "gemini-3.8-flash": [1.5, 7.5],
  "gpt-5.6-luna": [0.2, 1.2],
  "gpt-5.4": [2.5, 15],
  "claude-haiku-5-5": [1, 5],
  "claude-sonnet-5-5": [3, 15],
};
const IMAGE_PRICE: Record<string, number> = {
  "cf.flux-2-klein-9b": 0.015,
  "flux.2-pro": 0.03,
  "gemini-2.5-flash-image": 0.04,
  "gemini-3.1-flash-image": 0.067,
  "gpt-image-1-mini": 0.02,
};

export async function spentUSD(provider?: ProviderId): Promise<number> {
  const [r] = await query<{ s: number }>(
    `SELECT COALESCE(SUM(cost), 0)::float AS s FROM ai_usage ${provider ? "WHERE provider = $1" : ""}`,
    provider ? [provider] : [],
  );
  return Number(r?.s ?? 0);
}

export async function usageSummary() {
  return query<{ provider: string; model: string; task: string; calls: number; cost: number }>(
    `SELECT provider, model, task, count(*)::int AS calls, COALESCE(SUM(cost), 0)::float AS cost
     FROM ai_usage GROUP BY provider, model, task ORDER BY cost DESC`,
  );
}

/** Speech-to-text (OpenAI-compatible /audio/transcriptions, multipart). */
export async function transcribe(opts: { bytes: Buffer; filename: string; model?: string; language?: string; prompt?: string }) {
  const s = await getAISettings();
  const choice = { ...s.tasks.stt, ...(opts.model ? { model: opts.model } : {}) };
  if (MOCK) return { text: "خوب دوستان سلام. صبحتون بخیر. (متن آزمایشی)", segments: [] as { speaker?: string; text: string }[] };
  const key = providerKey(s, choice.provider);
  const base = providerBase(s, choice.provider);
  if (!key || !base) throw new AIError(`کلید یا آدرس ${PROVIDERS[choice.provider].name} تنظیم نشده است`, 500);
  const budget = s.budgets[choice.provider];
  if (budget && (await spentUSD(choice.provider)) >= budget) throw new AIError(`بودجه ${PROVIDERS[choice.provider].name} تمام شده است`, 402);
  const form = new FormData();
  form.append("model", choice.model);
  form.append("file", new Blob([new Uint8Array(opts.bytes)]), opts.filename);
  if (opts.language) form.append("language", opts.language);
  if (opts.prompt) form.append("prompt", opts.prompt);
  if (/diarize/.test(choice.model)) {
    form.append("response_format", "diarized_json");
    form.append("chunking_strategy", "auto");
  }
  const res = await fetch(`${base}/audio/transcriptions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}` },
    body: form,
    signal: AbortSignal.timeout(280_000),
  });
  const text = await res.text();
  if (!res.ok) throw new AIError(`${choice.provider}/${choice.model} transcribe ${res.status}: ${text.slice(0, 300)}`, res.status);
  const data = JSON.parse(text) as { text?: string; segments?: { speaker?: string; text: string }[]; usage?: Usage & { seconds?: number } };
  const cost = typeof data.usage?.cost === "number" ? data.usage.cost : null;
  await query(`INSERT INTO ai_usage (provider, model, task, prompt_tokens, completion_tokens, cost) VALUES ($1,$2,'stt',0,0,$3)`, [
    choice.provider,
    choice.model,
    cost,
  ]).catch(() => {});
  return { text: data.text ?? "", segments: data.segments ?? [] };
}

export type Content = string | Array<{ type: "text"; text: string } | { type: "image_url"; image_url: { url: string } }>;

function messageText(data: Record<string, unknown>): string {
  const msg = (data?.choices as Array<{ message?: { content?: unknown } }>)?.[0]?.message;
  const c = msg?.content;
  if (typeof c === "string") return c;
  if (Array.isArray(c)) return c.map((p: { text?: string }) => p?.text ?? "").join("");
  return "";
}

/** Chat completion with a JSON schema; falls back to JSON mode if the provider/model rejects json_schema. */
export async function chatJSON<T>(opts: {
  task: TaskId;
  system: string;
  user: Content;
  schemaName: string;
  schema: Record<string, unknown>;
  timeoutMs?: number;
  override?: TaskChoice;
}): Promise<T> {
  const messages = [
    { role: "system", content: opts.system },
    { role: "user", content: opts.user },
  ];
  const base = { messages, reasoning_effort: process.env.AVALAI_REASONING || "low" };
  let data: Record<string, unknown>;
  try {
    data = await post(
      opts.task,
      "/chat/completions",
      { ...base, response_format: { type: "json_schema", json_schema: { name: opts.schemaName, strict: true, schema: opts.schema } } },
      opts.timeoutMs ?? 90_000,
      opts.override,
    );
  } catch (e) {
    if (!(e instanceof AIError) || e.status !== 400) throw e;
    // Fallback: plain JSON mode with the schema in the instructions, no reasoning_effort.
    data = await post(
      opts.task,
      "/chat/completions",
      {
        messages: [
          { role: "system", content: `${opts.system}\n\nReturn ONLY a JSON object matching this JSON schema:\n${JSON.stringify(opts.schema)}` },
          { role: "user", content: opts.user },
        ],
        response_format: { type: "json_object" },
      },
      opts.timeoutMs ?? 90_000,
      opts.override,
    );
  }
  const text = messageText(data).trim().replace(/^```(?:json)?\s*|\s*```$/g, "");
  return JSON.parse(text) as T;
}

/** Plain chat completion (used to run a participant's own prompt as-is). */
export async function chatText(opts: { task: TaskId; system?: string; user: Content; timeoutMs?: number; maxTokens?: number }) {
  const messages = [...(opts.system ? [{ role: "system", content: opts.system }] : []), { role: "user", content: opts.user }];
  const data = await post(opts.task, "/chat/completions", { messages, max_tokens: opts.maxTokens ?? 4000 }, opts.timeoutMs ?? 120_000);
  return messageText(data);
}

/** Generates one image (images API or chat "modalities" depending on the provider). */
export async function generateImage(task: TaskId, prompt: string): Promise<{ bytes: Buffer; contentType: string }> {
  const s = await getAISettings();
  const { provider, model } = s.tasks[task];
  let mode = MOCK ? "images" : PROVIDERS[provider].image;
  if (mode === "none") throw new AIError(`${PROVIDERS[provider].name} ساخت تصویر ندارد؛ در تنظیمات پروایدر دیگری انتخاب کنید`, 400);
  // Gateways serve Gemini-style image models through chat and DALL·E/FLUX-style ones through the Images API.
  if (!MOCK && provider === "experiential") mode = /gpt-image|dall-e|flux|imagen|seedream|qwen-image/i.test(model) ? "images" : "chat";

  let url: string | undefined;
  let b64: string | undefined;
  if (mode === "images") {
    const size = provider === "experiential" ? "1536x1024" : "1024x768";
    const data = await post(task, "/images/generations", { prompt, n: 1, size, response_format: "b64_json" }, 120_000);
    const item = (data?.data as Array<{ b64_json?: string; url?: string }>)?.[0];
    b64 = item?.b64_json;
    url = item?.url;
  } else {
    const data = await post(
      task,
      "/chat/completions",
      provider === "openrouter"
        ? { messages: [{ role: "user", content: prompt }], modalities: ["image", "text"], image_config: { aspect_ratio: "4:3" } }
        : { messages: [{ role: "user", content: `${prompt}\n\n(Landscape 4:3 image.)` }], modalities: ["image", "text"] },
      120_000,
    );
    const msg = (data?.choices as Array<{ message?: { images?: Array<{ image_url?: { url?: string } }> } }>)?.[0]?.message;
    url = msg?.images?.[0]?.image_url?.url;
  }
  if (url?.startsWith("data:")) {
    const [, meta, body] = url.match(/^data:([^;]+);base64,(.*)$/) ?? [];
    if (body) return { bytes: Buffer.from(body, "base64"), contentType: meta || "image/png" };
  }
  if (b64) {
    const bytes = Buffer.from(b64, "base64");
    return { bytes, contentType: sniff(bytes) };
  }
  if (url) {
    const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
    const bytes = Buffer.from(await res.arrayBuffer());
    return { bytes, contentType: res.headers.get("content-type") || sniff(bytes) };
  }
  throw new AIError("No image returned (the prompt may have been blocked by the safety filter)", 422);
}

function sniff(b: Buffer): string {
  if (b[0] === 0x89 && b[1] === 0x50) return "image/png";
  if (b[0] === 0xff && b[1] === 0xd8) return "image/jpeg";
  if (b.slice(8, 12).toString() === "WEBP") return "image/webp";
  return "image/png";
}

/** Small live check used by the instructor's "test" button. */
export async function testChoice(task: TaskId, choice: TaskChoice): Promise<{ ok: boolean; ms: number; message: string }> {
  const t0 = Date.now();
  try {
    if (TASKS[task].kind === "audio") return { ok: true, ms: 0, message: "برای صرفه‌جویی، تست صوتی در کارگاه جلسات انجام می‌شود" };
    if (TASKS[task].kind === "image") {
      const s = await getAISettings();
      const mode = PROVIDERS[choice.provider].image;
      if (mode === "none") return { ok: false, ms: 0, message: "این پروایدر ساخت تصویر ندارد" };
      if (!providerKey(s, choice.provider)) return { ok: false, ms: 0, message: "کلید API تنظیم نشده" };
      return { ok: true, ms: 0, message: "تنظیمات کامل است (برای صرفه‌جویی تصویر واقعی ساخته نشد)" };
    }
    const out = await chatJSON<{ ok: boolean }>({
      task,
      override: choice,
      system: "Reply with JSON.",
      user: 'Return {"ok": true}',
      schemaName: "ping",
      schema: { type: "object", additionalProperties: false, required: ["ok"], properties: { ok: { type: "boolean" } } },
      timeoutMs: 40_000,
    });
    return { ok: out.ok === true, ms: Date.now() - t0, message: "پاسخ دریافت شد" };
  } catch (e) {
    const raw = e instanceof Error ? e.message : "خطا";
    const hint = / 40[13]|invalid_api_key|unauthorized/i.test(raw)
      ? "کلید این پروایدر نامعتبر است یا اعتبارش تمام شده. "
      : / 404|model_not_found|does not exist/i.test(raw)
        ? "این مدل روی این پروایدر پیدا نشد؛ نام مدل را چک کنید. "
        : / 429|rate/i.test(raw)
          ? "پروایدر محدودیت سرعت گذاشته؛ کمی بعد دوباره تست کنید. "
          : budgetMessage(e) ?? "";
    return { ok: false, ms: Date.now() - t0, message: (hint + "جزئیات: " + raw).slice(0, 300) };
  }
}
