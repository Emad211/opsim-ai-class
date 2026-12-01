// Fake provider responses for local tests (AVALAI_MOCK=1). Never used on Vercel.
const TINY_PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

const reply = (content: unknown) => ({ choices: [{ message: { content: typeof content === "string" ? content : JSON.stringify(content) } }] });

export function mockResponse(path: string, body: Record<string, unknown>): unknown {
  if (path === "/images/generations") return { data: [{ b64_json: TINY_PNG }] };
  const rf = body.response_format as { json_schema?: { name?: string } } | undefined;
  const name = rf?.json_schema?.name;
  const text = JSON.stringify(body);
  const n = (max: number) => Math.min(max, Math.round(((text.length % 997) / 997) * max));

  if (name === "ping") return reply({ ok: true });
  if (name === "reference_description")
    return reply({
      answer_key: "Mock answer key: a photorealistic aerial view of an open-pit mine with three yellow trucks, golden hour light, wide angle.",
      reference_prompt: "Aerial photo of an open-pit mine, three yellow trucks, golden hour, wide angle",
      title_fa: "تصویر آزمایشی",
    });
  if (name === "prompt_score")
    return reply({
      subject: n(30), composition: n(15), lighting: n(20), style: n(15), details: n(10), craft: n(10),
      notes: { subject: "سوژه را درست گفتید.", composition: "زاویه را ننوشتید.", lighting: "نور غروب درست است.", style: "سبک عکاسی را ذکر کردید.", details: "پس‌زمینه کامل نیست.", craft: "مرتب و واضح است." },
      strengths: ["سوژه اصلی را درست گفته‌اید"], missing: ["زاویه دوربین مشخص نشده"],
      tip: "نور و زمان روز را دقیق‌تر بنویسید.", english_prompt: "mock translation",
    });
  if (name === "extract_prompt_quality")
    return reply({ clarity: 8, fields: 7, format: 8, edge_cases: 5, notes: ["فیلدها را نام بردید", "قالب خروجی مشخص است"], tip: "تکلیف مقدار خالی را مشخص کنید." });

  if (name === "bale_parse") {
    // Rule-based stand-in for the Bale reminder parser (only to test the pipeline, not the model).
    const msgs = body.messages as { role: string; content: string }[];
    const user = String(msgs?.[msgs.length - 1]?.content ?? "");
    const m = user.split("پیام کاربر:").pop()!.trim();
    const base = { intent: "create", title: null, date_jalali: null, time: null, relative_minutes: null, repeat: "none", remind_before_minutes: 0, needs_clarification: false, question: null };
    if (/نشون|فهرست|لیست/.test(m)) return reply({ ...base, intent: "list" });
    if (/پاک|حذف/.test(m)) return reply({ ...base, intent: "delete", title: m.includes("بازدید") ? "بازدید نوار ۴" : "جلسه HSE" });
    if (/^ساعت\s*[۰-۹\d]+$/.test(m) || /۲۵|صبح زود/.test(m)) return reply({ ...base, needs_clarification: true, question: "چه چیزی و دقیقاً چه ساعتی یادآوری کنم؟" });
    if (/ساعت دیگه/.test(m)) return reply({ ...base, title: "زنگ زدن به مهندس کریمی", relative_minutes: 120 });
    if (/هر شنبه/.test(m)) return reply({ ...base, title: "بازدید نوار ۴", time: "07:00", repeat: "weekly:شنبه" });
    return reply({ ...base, title: m.slice(0, 40), date_jalali: "1405/09/12", time: "10:00" });
  }

  // A participant's own extraction prompt: echo a table built from the mock ground truth marker if present.
  const userText = JSON.stringify(body.messages);
  if (userText.includes("MOCK_EMPTY")) return reply("نمی‌توانم جدول بسازم.");
  return reply(
    "| شماره پروانه | استان | تلفن همراه | تلفن ثابت | ماده معدنی | استخراج سالیانه | عیار |\n|---|---|---|---|---|---|---|\n| 12640 | خراسان جنوبی | 09120000000 | 02100000000 | مگنتیت | 9300 | 50 |",
  );
}
