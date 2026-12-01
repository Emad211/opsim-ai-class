// Builds a complete, runnable Bale reminder bot (Python) with the participant's own system prompt embedded.
// The date logic mirrors src/lib/bale-lab.ts so the real bot behaves like the simulator.

export function pythonBot(systemPrompt: string, author: string) {
  // A JSON string literal is also a valid Python string literal (UTF-8, \n and \" escapes).
  const promptLiteral = JSON.stringify(systemPrompt);
  return `# -*- coding: utf-8 -*-
"""
ربات یادآور شخصی بله — ساخته‌شده در کارگاه «کاربرد هوش مصنوعی در سازمان» (اپال پارسیان سنگان)
سازنده: ${author.replace(/"/g, "")}

اجرا:
  pip install requests tzdata
  set BALE_TOKEN=...          (توکن ربات از @botfather در بله)
  set LLM_API_KEY=...         (کلید API مدل زبانی)
  set LLM_BASE_URL=https://api.avalai.ir/v1    (یا هر سرویس سازگار با OpenAI)
  set LLM_MODEL=gpt-5.4-mini                   (یا gemini-3.1-flash-lite و ...)
  python bale_reminder_bot.py
"""
import json
import os
import re
import sqlite3
import threading
import time
from datetime import datetime, timedelta, timezone

import requests

TEHRAN = timezone(timedelta(hours=3, minutes=30))  # ایران تغییر ساعت ندارد
BALE_TOKEN = os.environ["BALE_TOKEN"]
BALE_API = f"https://tapi.bale.ai/bot{BALE_TOKEN}"
LLM_API_KEY = os.environ["LLM_API_KEY"]
LLM_BASE_URL = os.environ.get("LLM_BASE_URL", "https://api.avalai.ir/v1").rstrip("/")
LLM_MODEL = os.environ.get("LLM_MODEL", "gpt-5.4-mini")
DB_PATH = os.environ.get("DB_PATH", "reminders.db")

# ---------------- پرامپت شما (از کارگاه) ----------------
SYSTEM_PROMPT = ${promptLiteral}

# ---------------- تقویم شمسی (بدون کتابخانه اضافه) ----------------
MONTHS = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"]
WEEKDAYS = ["دوشنبه", "سه‌شنبه", "چهارشنبه", "پنج‌شنبه", "جمعه", "شنبه", "یکشنبه"]  # index = datetime.weekday()
WEEKDAY_ALIASES = {"شنبه": 5, "یکشنبه": 6, "دوشنبه": 0, "سه شنبه": 1, "سه‌شنبه": 1, "سهشنبه": 1, "چهارشنبه": 2,
                   "پنج شنبه": 3, "پنج‌شنبه": 3, "پنجشنبه": 3, "جمعه": 4, "saturday": 5, "sunday": 6, "monday": 0,
                   "tuesday": 1, "wednesday": 2, "thursday": 3, "friday": 4}


def g2j(gy, gm, gd):
    gdm = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334]
    gy2 = gy + 1 if gm > 2 else gy
    days = 355666 + 365 * gy + (gy2 + 3) // 4 - (gy2 + 99) // 100 + (gy2 + 399) // 400 + gd + gdm[gm - 1]
    jy = -1595 + 33 * (days // 12053)
    days %= 12053
    jy += 4 * (days // 1461)
    days %= 1461
    if days > 365:
        jy += (days - 1) // 365
        days = (days - 1) % 365
    if days < 186:
        return jy, 1 + days // 31, 1 + days % 31
    return jy, 7 + (days - 186) // 30, 1 + (days - 186) % 30


def j2g(jy, jm, jd):
    jy += 1595
    days = -355668 + 365 * jy + (jy // 33) * 8 + ((jy % 33) + 3) // 4 + jd + ((jm - 1) * 31 if jm < 7 else (jm - 7) * 30 + 186)
    gy = 400 * (days // 146097)
    days %= 146097
    if days > 36524:
        days -= 1
        gy += 100 * (days // 36524)
        days %= 36524
        if days >= 365:
            days += 1
    gy += 4 * (days // 1461)
    days %= 1461
    if days > 365:
        gy += (days - 1) // 365
        days = (days - 1) % 365
    gd = days + 1
    leap = (gy % 4 == 0 and gy % 100 != 0) or gy % 400 == 0
    sal = [0, 31, 29 if leap else 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
    gm = 0
    while gm < 13 and gd > sal[gm]:
        gd -= sal[gm]
        gm += 1
    return gy, gm, gd


def jmonth_len(jy, jm):
    if jm <= 6:
        return 31
    if jm <= 11:
        return 30
    a = datetime(*j2g(jy, 12, 1))
    b = datetime(*j2g(jy + 1, 1, 1))
    return (b - a).days


def from_jalali(jy, jm, jd, h=0, mi=0):
    gy, gm, gd = j2g(jy, jm, jd)
    return datetime(gy, gm, gd, h, mi, tzinfo=TEHRAN)


def fa_digits(s):
    return str(s).translate(str.maketrans("0123456789", "۰۱۲۳۴۵۶۷۸۹"))


def en_digits(s):
    return str(s).translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789"))


def format_fa(d):
    d = d.astimezone(TEHRAN)
    jy, jm, jd = g2j(d.year, d.month, d.day)
    return fa_digits(f"{WEEKDAYS[d.weekday()]} {jd} {MONTHS[jm - 1]} {jy} ساعت {d.hour:02d}:{d.minute:02d}")


def context_line(now):
    jy, jm, jd = g2j(now.year, now.month, now.day)
    return f"زمان فعلی (به وقت تهران): {WEEKDAYS[now.weekday()]} {jy}/{jm:02d}/{jd:02d} ساعت {now.hour:02d}:{now.minute:02d} — معادل میلادی {now.isoformat(timespec='minutes')}"


# ---------------- مرحله ۱: فهم پیام با مدل زبانی ----------------
def parse_message(text, now):
    r = requests.post(
        f"{LLM_BASE_URL}/chat/completions",
        headers={"Authorization": f"Bearer {LLM_API_KEY}"},
        json={
            "model": LLM_MODEL,
            "messages": [
                {"role": "system", "content": SYSTEM_PROMPT + "\\n\\nفقط یک شیء JSON با همین فیلدها برگردان."},
                {"role": "user", "content": f"{context_line(now)}\\nپیام کاربر: {text}"},
            ],
            "response_format": {"type": "json_object"},
        },
        timeout=60,
    )
    r.raise_for_status()
    content = r.json()["choices"][0]["message"]["content"]
    m = re.search(r"\\{.*\\}", content, re.S)
    data = json.loads(m.group(0) if m else content)
    data.setdefault("intent", "unknown")
    data.setdefault("repeat", "none")
    data.setdefault("remind_before_minutes", 0)
    return data


# ---------------- مرحله ۲: تبدیل به زمان دقیق (با کد، نه با مدل) ----------------
def parse_repeat(s):
    t = en_digits(str(s or "none")).strip().lower()
    if t.startswith("daily"):
        return ("daily", None)
    m = re.match(r"weekly\\s*:\\s*(.+)$", t)
    if m:
        key = m.group(1).replace("\\u200c", "").strip()
        wd = WEEKDAY_ALIASES.get(key, WEEKDAY_ALIASES.get(key.replace(" ", "")))
        return ("weekly", wd) if wd is not None else ("none", None)
    m = re.match(r"monthly\\s*:\\s*(\\d{1,2})$", t)
    if m:
        return ("monthly", int(m.group(1)))
    return ("none", None)


def next_occurrence(d, rep):
    kind, val = rep
    if kind == "daily":
        return d + timedelta(days=1)
    if kind == "weekly":
        return d + timedelta(days=7)
    if kind == "monthly":
        loc = d.astimezone(TEHRAN)
        jy, jm, _ = g2j(loc.year, loc.month, loc.day)
        jm += 1
        if jm > 12:
            jy, jm = jy + 1, 1
        return from_jalali(jy, jm, min(val, jmonth_len(jy, jm)), loc.hour, loc.minute)
    return None


def resolve(p, now):
    if p.get("intent") != "create" or p.get("needs_clarification"):
        return None, "نیاز به توضیح بیشتر"
    if not (p.get("title") or "").strip():
        return None, "موضوع یادآوری خالی است"
    rep = parse_repeat(p.get("repeat"))
    before = timedelta(minutes=max(0, float(p.get("remind_before_minutes") or 0)))
    rel = p.get("relative_minutes")
    if rel and float(rel) > 0:
        event = now + timedelta(minutes=float(rel))
    else:
        tm = re.match(r"^\\s*(\\d{1,2})(?::(\\d{1,2}))?\\s*$", en_digits(p.get("time") or "09:00"))
        if not tm or int(tm.group(1)) > 23 or int(tm.group(2) or 0) > 59:
            return None, f"ساعت نامعتبر: {p.get('time')}"
        h, mi = int(tm.group(1)), int(tm.group(2) or 0)
        dm = re.search(r"(\\d{4})\\D+(\\d{1,2})\\D+(\\d{1,2})", en_digits(p.get("date_jalali") or ""))
        if dm:
            event = from_jalali(int(dm.group(1)), int(dm.group(2)), int(dm.group(3)), h, mi)
        else:
            jy, jm, jd = g2j(now.year, now.month, now.day)
            event = from_jalali(jy, jm, jd, h, mi)
            if rep[0] == "weekly":
                while event.weekday() != rep[1] or event <= now:
                    event += timedelta(days=1)
            elif rep[0] == "monthly":
                event = from_jalali(jy, jm, min(rep[1], 29), h, mi)
                if event <= now:
                    event = next_occurrence(event, rep)
            elif event <= now:
                event += timedelta(days=1)
    due = event - before
    if due < now - timedelta(minutes=1):
        return None, f"زمان {format_fa(due)} گذشته است"
    return due, None


# ---------------- مرحله ۳: ذخیره ----------------
db = sqlite3.connect(DB_PATH, check_same_thread=False)
db_lock = threading.Lock()
db.execute("""CREATE TABLE IF NOT EXISTS reminders (
  id INTEGER PRIMARY KEY AUTOINCREMENT, chat_id INTEGER NOT NULL, title TEXT NOT NULL,
  due_at TEXT NOT NULL, repeat TEXT, fired INTEGER NOT NULL DEFAULT 0)""")
db.commit()


def bale(method, **params):
    r = requests.post(f"{BALE_API}/{method}", json=params, timeout=40)
    r.raise_for_status()
    return r.json()


def send(chat_id, text):
    bale("sendMessage", chat_id=chat_id, text=text)


def handle(chat_id, text):
    now = datetime.now(TEHRAN)
    if text.strip() in ("/start", "/help"):
        return send(chat_id, "سلام! من ربات یادآور شما هستم 🙂\\nمثال: «پس‌فردا ساعت ۱۰ جلسه HSE رو یادم بنداز»\\n/list فهرست یادآوری‌ها")
    if text.strip() == "/list":
        p = {"intent": "list"}
    else:
        try:
            p = parse_message(text, now)
        except Exception as e:  # شبکه یا مدل در دسترس نیست
            return send(chat_id, f"⚠️ الان نمی‌توانم پیام را بفهمم ({type(e).__name__}). کمی بعد دوباره بفرستید.")
    if p.get("needs_clarification"):
        return send(chat_id, "🤔 " + (p.get("question") or "می‌شه دقیق‌تر بگید چی و کی؟"))
    if p.get("intent") == "list":
        with db_lock:
            rows = db.execute("SELECT title, due_at, repeat FROM reminders WHERE chat_id=? AND fired=0 ORDER BY due_at", (chat_id,)).fetchall()
        if not rows:
            return send(chat_id, "📭 یادآوری فعالی ندارید.")
        lines = [f"{i + 1}. {t} — {format_fa(datetime.fromisoformat(d))}" for i, (t, d, _) in enumerate(rows)]
        return send(chat_id, "📋 یادآوری‌های شما:\\n" + "\\n".join(lines))
    if p.get("intent") == "delete":
        key = (p.get("title") or "").replace(" ", "")
        with db_lock:
            rows = db.execute("SELECT id, title FROM reminders WHERE chat_id=? AND fired=0", (chat_id,)).fetchall()
            hit = next((r for r in rows if key and (key in r[1].replace(" ", "") or r[1].replace(" ", "") in key)), None)
            if hit:
                db.execute("DELETE FROM reminders WHERE id=?", (hit[0],))
                db.commit()
        return send(chat_id, f"🗑️ «{hit[1]}» حذف شد." if hit else "یادآوری‌ای با این موضوع پیدا نکردم.")
    if p.get("intent") == "create":
        due, err = resolve(p, now)
        if err:
            return send(chat_id, f"⚠️ {err}")
        rep = p.get("repeat") or "none"
        with db_lock:
            db.execute("INSERT INTO reminders (chat_id, title, due_at, repeat) VALUES (?,?,?,?)", (chat_id, p["title"], due.isoformat(), rep))
            db.commit()
        return send(chat_id, f"✅ ثبت شد: «{p['title']}»\\n🗓️ {format_fa(due)}" + (f"\\n🔁 {rep}" if rep != "none" else ""))
    send(chat_id, "مثلاً بنویسید: «فردا ساعت ۱۰ جلسه تولید رو یادم بنداز».")


# ---------------- مرحله ۴: زمان‌بند (هر ۳۰ ثانیه) ----------------
def scheduler():
    while True:
        try:
            now = datetime.now(TEHRAN)
            with db_lock:
                rows = db.execute("SELECT id, chat_id, title, due_at, repeat FROM reminders WHERE fired=0").fetchall()
            for rid, chat_id, title, due_at, rep in rows:
                due = datetime.fromisoformat(due_at)
                if due <= now:
                    send(chat_id, f"⏰ یادآوری: {title}")
                    nxt = next_occurrence(due, parse_repeat(rep))
                    while nxt is not None and nxt <= now:
                        nxt = next_occurrence(nxt, parse_repeat(rep))
                    with db_lock:
                        db.execute("UPDATE reminders SET fired=1 WHERE id=?", (rid,))
                        if nxt is not None:
                            db.execute("INSERT INTO reminders (chat_id, title, due_at, repeat) VALUES (?,?,?,?)", (chat_id, title, nxt.isoformat(), rep))
                        db.commit()
        except Exception as e:
            print("scheduler error:", e)
        time.sleep(30)


# ---------------- مرحله ۵: دریافت پیام‌ها از بله (long polling) ----------------
def main():
    threading.Thread(target=scheduler, daemon=True).start()
    print("ربات روشن شد. Ctrl+C برای خروج.")
    offset = 0
    while True:
        try:
            updates = bale("getUpdates", offset=offset, timeout=30).get("result", [])
            for u in updates:
                offset = u["update_id"] + 1
                msg = u.get("message") or {}
                if msg.get("text"):
                    handle(msg["chat"]["id"], msg["text"])
        except requests.RequestException as e:
            print("network error:", e)
            time.sleep(5)


if __name__ == "__main__":
    main()
`;
}
