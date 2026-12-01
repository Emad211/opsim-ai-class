import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { getCurrentUser } from "@/lib/auth";
import { Card } from "@/components/ui";
import { PageHeader } from "@/components/page-header";
import { PromptBuilder } from "./prompt-builder";

function Lesson({ id, n, title, summary, children }: { id: string; n: number; title: string; summary: string; children: ReactNode }) {
  return (
    <details id={id} className="group rounded-2xl border border-border bg-surface/60 open:border-accent/50">
      <summary className="flex cursor-pointer list-none items-start gap-3 p-4 sm:p-5 [&::-webkit-details-marker]:hidden">
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent/15 text-sm font-bold text-accent-text">
          {n.toLocaleString("fa-IR")}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-bold">{title}</span>
          <span className="mt-1 block text-sm leading-7 text-muted">{summary}</span>
        </span>
        <span className="mt-1 text-muted transition group-open:rotate-180" aria-hidden>
          ▾
        </span>
      </summary>
      <div className="space-y-4 border-t border-border px-4 pb-5 pt-4 text-sm leading-8 sm:px-5">{children}</div>
    </details>
  );
}

function Compare({ bad, good }: { bad: string; good: string }) {
  return (
    <div className="grid min-w-0 gap-3 sm:grid-cols-2 [&>*]:min-w-0">
      <div className="rounded-xl border border-danger/30 bg-danger/5 p-3">
        <p className="mb-1 text-xs font-semibold text-danger">✗ ضعیف</p>
        <p className="whitespace-pre-wrap break-words">{bad}</p>
      </div>
      <div className="rounded-xl border border-ok/30 bg-ok/5 p-3">
        <p className="mb-1 text-xs font-semibold text-ok">✓ بهتر</p>
        <p className="whitespace-pre-wrap break-words">{good}</p>
      </div>
    </div>
  );
}

function Table({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border">
      <table className="w-full min-w-[520px] text-sm">
        <thead className="bg-surface-2/60 text-right">
          <tr>
            {head.map((h) => (
              <th key={h} className="px-3 py-2 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r[0]} className="border-t border-border">
              {r.map((c, i) => (
                <td key={i} className={`px-3 py-2 align-top leading-7 ${i === 0 ? "font-semibold" : "text-foreground/85"}`}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const TOC = [
  ["basics", "هوش مصنوعی مولد به زبان ساده"],
  ["prompt", "ساختار یک پرامپت خوب"],
  ["builder", "پرامپت‌ساز"],
  ["image", "پرامپت تصویر"],
  ["extract", "استخراج داده از سند"],
  ["models", "کدام مدل برای کدام کار؟"],
  ["safety", "امنیت و محرمانگی داده"],
  ["pipeline", "از پرامپت تا خط لوله"],
  ["glossary", "واژه‌نامه"],
] as const;

export default async function LearnPage() {
  await connection();
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:py-8">
      <PageHeader title="آموزش‌ها و راهنمای دوره" />
      <p className="mb-6 text-sm leading-8 text-muted">
        خلاصه مطالب کلاس، با مثال‌هایی از کار خودمان در معدن و کارخانه. هر بخش را باز کنید؛ در بخش «پرامپت‌ساز» هم می‌توانید همین حالا پرامپت خودتان را
        بسازید و کپی کنید.
      </p>

      <nav className="mb-6 flex flex-wrap gap-2" aria-label="فهرست">
        {TOC.map(([id, t]) => (
          <a key={id} href={`#${id}`} className="rounded-full border border-border px-3 py-1 text-xs text-muted transition hover:border-accent/60 hover:text-foreground">
            {t}
          </a>
        ))}
      </nav>

      <div className="space-y-3">
        <Lesson id="basics" n={1} title="هوش مصنوعی مولد به زبان ساده" summary="مدل زبانی چه می‌کند، کجا خوب است و کجا اشتباه می‌کند.">
          <p>
            مدل زبانی بزرگ (LLM) با خواندن حجم عظیمی از متن یاد گرفته که «ادامه محتمل» یک متن را حدس بزند. همین توانایی ساده، وقتی بزرگ شود، به خلاصه‌نویسی،
            ترجمه، نوشتن گزارش، استخراج اطلاعات از سند، تحلیل داده و حتی برنامه‌نویسی می‌رسد.
          </p>
          <ul className="list-disc space-y-1 pr-5">
            <li>
              <b>خوب است در:</b> نوشتن و بازنویسی، خلاصه کردن جلسه و گزارش، تبدیل متن آزاد به جدول، پیدا کردن الگو در متن، پیش‌نویس ایمیل و نامه.
            </li>
            <li>
              <b>ضعیف است در:</b> اعداد دقیق بدون منبع، اطلاعات خیلی تازه، دانستن داده‌های داخلی شرکت (مگر خودتان بدهید).
            </li>
            <li>
              <b>توهم (Hallucination):</b> مدل گاهی با اطمینان کامل چیزی می‌سازد که درست نیست. راه مقابله: داده را خودتان بدهید، بگویید «اگر نمی‌دانی بنویس
              نامشخص» و خروجی مهم را همیشه بازبینی کنید.
            </li>
          </ul>
          <p className="rounded-xl bg-surface-2/60 p-3">
            قانون طلایی: <b>هوش مصنوعی همکار سریع است، نه امضاکننده.</b> پیش‌نویس را او بنویسد؛ تأیید نهایی با انسان.
          </p>
        </Lesson>

        <Lesson id="prompt" n={2} title="ساختار یک پرامپت خوب" summary="نقش، کار، زمینه، قالب خروجی، قیدها و نمونه — شش جزء که کیفیت جواب را چند برابر می‌کند.">
          <Table
            head={["جزء", "سؤالی که جواب می‌دهد", "مثال"]}
            rows={[
              ["نقش", "از چه دیدگاهی جواب بدهد؟", "تو کارشناس نگهداری و تعمیرات کارخانه گندله‌سازی هستی."],
              ["کار", "دقیقاً چه کاری؟", "از گزارش‌های خرابی هفته، سه خرابی پرتکرار را پیدا کن."],
              ["زمینه", "مدل چه چیزی را نمی‌داند؟", "گزارش‌ها را اپراتورهای شیفت با عجله نوشته‌اند."],
              ["قالب", "خروجی چه شکلی باشد؟", "جدول: تجهیز | تعداد خرابی | علت محتمل | پیشنهاد."],
              ["قیدها", "چه کاری نکند؟", "حدس نزن؛ اگر علت معلوم نیست بنویس «نامشخص»."],
              ["نمونه", "یک نمونه از جواب درست", "| فن ماشین پخت | ۴ | لرزش یاتاقان | آنالیز ارتعاش |"],
            ]}
          />
          <Compare
            bad="یه گزارش درباره خرابی‌ها بنویس."
            good={"تو کارشناس نت هستی. از ۲۰ گزارش خرابی زیر، سه خرابی پرتکرار را پیدا کن.\nقالب: جدول تجهیز | تعداد | علت محتمل | اقدام پیشنهادی.\nفقط از متن گزارش‌ها استفاده کن و اگر علت معلوم نیست بنویس «نامشخص»."}
          />
          <p>
            <b>ترفندها:</b> کار بزرگ را به چند قدم کوچک بشکنید؛ خروجی هر قدم را بخوانید و بعد قدم بعدی را بدهید. اگر جواب خوب نبود، به‌جای شروع دوباره، دقیقاً
            بگویید چه چیزی را تغییر دهد («ستون مسئول را اضافه کن»، «کوتاه‌تر، حداکثر ۵ خط»).
          </p>
        </Lesson>

        <Lesson id="builder" n={3} title="پرامپت‌ساز" summary="بخش‌ها را پر کنید؛ پرامپت کامل ساخته می‌شود و چک‌لیست کیفیت را همان لحظه می‌بینید.">
          <PromptBuilder />
        </Lesson>

        <Lesson id="image" n={4} title="پرامپت تصویر" summary="شش چیزی که داور مسابقه نگاه می‌کند — و همان شش چیزی که یک تصویر خوب می‌سازد.">
          <Table
            head={["معیار", "امتیاز", "چه بنویسیم"]}
            rows={[
              ["سوژه", "۳۰", "دقیقاً چه چیزی در تصویر است: تعداد، نوع، رنگ، حالت (سه کامیون معدنی زرد، یکی در حال بارگیری)"],
              ["نور و زمان", "۲۰", "ساعت روز، جهت نور، حال‌وهوا (غروب، نور طلایی از چپ، گرد و غبار در هوا)"],
              ["ترکیب‌بندی", "۱۵", "زاویه و فاصله دوربین (نمای هوایی از بالا، واید، سوژه در یک‌سوم پایین)"],
              ["سبک", "۱۵", "عکس واقعی؟ نقاشی؟ رندر سه‌بعدی؟ (عکس مستند صنعتی، لنز ۳۵ میلی‌متری)"],
              ["جزئیات", "۱۰", "پس‌زمینه و چیزهای کوچک مهم (پله‌های معدن روباز، کوه‌های خشک در دوردست)"],
              ["کیفیت نوشتار", "۱۰", "مرتب و بدون تناقض؛ مهم‌ترها اول"],
            ]}
          />
          <Compare
            bad="عکس یه معدن قشنگ"
            good="Aerial photo of a terraced open-pit iron ore mine at golden hour, three yellow haul trucks on a spiral ramp, warm low sunlight from the left casting long shadows, light dust in the air, arid brown mountains in the background, documentary industrial photography, wide angle, high detail"
          />
          <p>
            نکته: بیشتر مدل‌های تصویر با انگلیسی بهتر کار می‌کنند. می‌توانید فارسی بنویسید؛ سامانه ترجمه می‌کند، ولی اصطلاحات فنی عکاسی را انگلیسی هم کنارش
            بنویسید. <Link href="/challenge" className="text-accent-text underline">رفتن به مسابقه ←</Link>
          </p>
        </Lesson>

        <Lesson id="extract" n={5} title="استخراج داده از سند" summary="چطور مدل را وادار کنیم پروانه و فرم اسکن‌شده را بی‌خطا به جدول تبدیل کند.">
          <ol className="list-decimal space-y-1 pr-5">
            <li>
              <b>ستون‌ها را با اسم دقیق بنویسید</b> و بگویید هر کدام در سند با چه عنوانی آمده (مثلاً «تلفن ثابت» نه «تلفن»).
            </li>
            <li>
              <b>قالب خروجی را قفل کنید:</b> JSON با کلیدهای ثابت، یا جدول با ستون‌های ثابت. یک نمونه خالی هم بدهید.
            </li>
            <li>
              <b>تکلیف اعداد را بگویید:</b> ارقام انگلیسی، بدون جداکننده هزارگان، عیار بدون علامت ٪، تاریخ به شکل ۱۴۰۲/۰۵/۱۸.
            </li>
            <li>
              <b>تکلیف خانه خالی را بگویید:</b> «اگر نبود null بگذار، حدس نزن». حدس زدن از خالی گذاشتن بدتر است.
            </li>
            <li>
              <b>حالت‌های خاص:</b> چند ماده معدنی در یک سند؟ کدام ردیف را بیاورد؟ شماره تلفن با کد شهر؟
            </li>
          </ol>
          <Compare
            bad="اطلاعات این پروانه را دربیاور."
            good={'از تصویر پروانه بهره‌برداری، این فیلدها را دقیق کپی کن و فقط JSON برگردان:\n{"license_no":"","license_date":"YYYY/MM/DD","mobile":"","landline":"","mineral":"","annual_extraction":0,"avg_grade":0}\nارقام انگلیسی، بدون جداکننده. اگر فیلدی در سند نیست null بگذار. اگر چند ماده معدنی هست، ردیف سنگ آهن را بیاور.'}
          />
          <p>
            <Link href="/extract" className="text-accent-text underline">رفتن به مسابقه استخراج ←</Link>
          </p>
        </Lesson>

        <Lesson id="models" n={6} title="کدام مدل برای کدام کار؟" summary="قوی‌ترین مدل همیشه بهترین انتخاب نیست؛ سرعت و هزینه هم مهم است.">
          <Table
            head={["نوع کار", "مدل مناسب", "چرا"]}
            rows={[
              ["خلاصه، بازنویسی، نامه", "مدل‌های سبک و ارزان", "سریع و تقریباً رایگان؛ کیفیت برای این کارها کافی است"],
              ["تحلیل پیچیده و تصمیم‌گیری", "مدل‌های قوی‌تر و گران‌تر", "فکر کردن چندمرحله‌ای بهتر، اشتباه کمتر"],
              ["خواندن عکس و سند", "مدل‌هایی که «بینایی» دارند", "عدد و جدول را از روی عکس می‌خوانند"],
              ["صدا به متن", "مدل‌های تبدیل گفتار به متن", "حرف زدن فارسی را به متن تبدیل می‌کنند"],
              ["ساخت تصویر", "مدل‌های تصویرساز", "هر کدام سبک و قیمت متفاوت دارند"],
            ]}
          />
          <p>
            قاعده عملی: <b>با مدل ارزان شروع کنید</b>؛ اگر کیفیت کافی نبود، اول پرامپت را بهتر کنید و بعد سراغ مدل گران‌تر بروید. در کار تکراری (مثلاً ۱۰۰۰
            سند)، تفاوت هزینه مدل‌ها ده‌ها برابر می‌شود.
          </p>
        </Lesson>

        <Lesson id="safety" n={7} title="امنیت و محرمانگی داده" summary="چه چیزی را هرگز در ابزارهای عمومی هوش مصنوعی وارد نکنیم.">
          <div className="grid min-w-0 gap-3 sm:grid-cols-2 [&>*]:min-w-0">
            <div className="rounded-xl border border-danger/30 bg-danger/5 p-3">
              <p className="mb-1 font-semibold text-danger">وارد نکنید</p>
              <ul className="list-disc space-y-1 pr-5">
                <li>رمز عبور، کد ملی، شماره حساب و اطلاعات شخصی همکاران</li>
                <li>قراردادها، قیمت‌ها و اسناد مالی محرمانه</li>
                <li>نقشه‌ها و اطلاعات فنی طبقه‌بندی‌شده</li>
              </ul>
            </div>
            <div className="rounded-xl border border-ok/30 bg-ok/5 p-3">
              <p className="mb-1 font-semibold text-ok">به‌جایش</p>
              <ul className="list-disc space-y-1 pr-5">
                <li>نام‌ها و ارقام حساس را با نمونه جایگزین کنید (شخص الف، مبلغ X)</li>
                <li>برای داده محرمانه از سرویس‌های سازمانی یا مدل‌های داخلی استفاده کنید</li>
                <li>خروجی را قبل از ارسال رسمی، انسان بازبینی کند</li>
              </ul>
            </div>
          </div>
        </Lesson>

        <Lesson id="pipeline" n={8} title="از پرامپت تا خط لوله" summary="وقتی یک کار تکراری است، پرامپت را به یک خط لوله خودکار تبدیل کنید.">
          <p>
            خط لوله (Pipeline) یعنی چند قدم پشت‌سرهم که خروجی هر قدم، ورودی قدم بعد است. دو کارگاه این دوره دقیقاً همین را تمرین می‌کنند:
          </p>
          <div className="grid min-w-0 gap-3 sm:grid-cols-2 [&>*]:min-w-0">
            <Link href="/learn/meeting" className="block">
              <Card className="h-full transition hover:border-accent/60">
                <p className="font-bold">🎙️ دستیار صورت‌جلسه</p>
                <p className="mt-2 text-muted">صدا ← متن خام ← متن تمیز با گوینده ← صورت‌جلسه رسمی ← فهرست اقدامات ← خروجی اکسل</p>
              </Card>
            </Link>
            <Link href="/learn/bale" className="block">
              <Card className="h-full transition hover:border-accent/60">
                <p className="font-bold">🤖 ربات یادآور بله</p>
                <p className="mt-2 text-muted">پیام کاربر ← فهم تاریخ شمسی و ساعت ← ذخیره یادآور ← زمان‌سنج ← ارسال پیام در بله</p>
              </Card>
            </Link>
          </div>
          <p>
            سؤال کلیدی برای کار خودتان: <b>کدام کار را هر هفته تکرار می‌کنم که ورودی‌اش متن، صدا، عکس یا جدول است؟</b> همان، اولین نامزد خودکارسازی است.
          </p>
        </Lesson>

        <Lesson id="glossary" n={9} title="واژه‌نامه" summary="اصطلاحاتی که در کلاس می‌شنوید.">
          <Table
            head={["واژه", "معنی ساده"]}
            rows={[
              ["پرامپت (Prompt)", "دستوری که به مدل می‌دهیم"],
              ["توکن (Token)", "تکه‌های کوچک متن؛ هزینه و محدودیت مدل‌ها با توکن حساب می‌شود (هر کلمه فارسی تقریباً ۲ تا ۳ توکن)"],
              ["پنجره زمینه (Context window)", "حداکثر متنی که مدل در یک بار می‌تواند بخواند"],
              ["توهم (Hallucination)", "جواب ساختگی ولی با اعتمادبه‌نفس"],
              ["OCR", "خواندن متن از تصویر و سند اسکن‌شده"],
              ["STT", "تبدیل گفتار به متن"],
              ["RAG", "دادن اسناد خود سازمان به مدل تا از روی آن‌ها جواب بدهد"],
              ["API", "دری که برنامه‌ها از طریق آن به مدل وصل می‌شوند"],
              ["عامل (Agent)", "مدلی که می‌تواند ابزار صدا بزند و چند قدم را خودش انجام دهد"],
              ["JSON", "قالب استاندارد داده ساخت‌یافته که برنامه‌ها راحت می‌خوانند"],
            ]}
          />
        </Lesson>
      </div>
    </main>
  );
}

// Per-user page: render on every request.
export const instant = false;
