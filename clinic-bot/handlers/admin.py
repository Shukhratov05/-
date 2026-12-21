"""Admin panel: appointments, statistics, editing services / doctors / clinic info (RU + UZ), broadcasts, admins."""
from __future__ import annotations

import asyncio
import csv
import io
import re
from datetime import datetime, timedelta

from aiogram import Bot, F, Router
from aiogram.filters import Command, StateFilter
from aiogram.fsm.context import FSMContext
from aiogram.fsm.state import State, StatesGroup
from aiogram.types import BufferedInputFile, CallbackQuery, Message

import ai
import db
from config import ADMIN_IDS, SLOT_MINUTES
from db import loc
from i18n import t
from utils import (
    MENU_BUTTONS, STATUSES, IsAdmin, days_text, grid, h, human_date, kb, menu, money, show, status, years,
)

router = Router(name="admin")
router.message.filter(IsAdmin())
router.callback_query.filter(IsAdmin())

NOT_MENU = ~F.text.in_(MENU_BUTTONS)


class AdminInput(StatesGroup):
    edit = State()        # editing one field of an entity
    wizard = State()      # step-by-step creation of an entity
    broadcast = State()   # waiting for a message to broadcast
    add_admin = State()   # waiting for a Telegram ID
    reply = State()       # answering a patient's question
    days_off = State()    # adding days off for a doctor


# --------------------------------------------------------------------------- field definitions
# field -> (label key in i18n, kind); kind: text | text_opt | html | html_opt | int | photo_opt | days | hours
FIELDS = {
    "svc": {
        "name": ("f_svc_name", "text"),
        "name_uz": ("f_svc_name_uz", "text_opt"),
        "price": ("f_price", "int"),
        "duration": ("f_duration", "int"),
        "description": ("f_desc", "text_opt"),
        "description_uz": ("f_desc_uz", "text_opt"),
    },
    "doc": {
        "name": ("f_doc_name", "text"),
        "specialty": ("f_spec", "text"),
        "specialty_uz": ("f_spec_uz", "text_opt"),
        "experience": ("f_exp", "int"),
        "description": ("f_desc", "text_opt"),
        "description_uz": ("f_desc_uz", "text_opt"),
        "photo_id": ("f_photo", "photo_opt"),
        "work_days": ("f_days", "days"),
        "hours": ("f_hours", "hours"),
    },
    "cat": {"name": ("f_cat_name", "text"), "name_uz": ("f_cat_name_uz", "text_opt")},
    "aiset": {"ai_user_limit": ("f_ai_user_limit", "int"), "ai_total_limit": ("f_ai_total_limit", "int")},
    "page": {
        "title": ("f_title", "text"),
        "title_uz": ("f_title_uz", "text_opt"),
        "text": ("f_text", "html"),
        "text_uz": ("f_text_uz", "html_opt"),
    },
}
TABLES = {"svc": "services", "doc": "doctors", "cat": "categories", "page": "info_pages"}
WIZARDS = {
    "svc": ["name", "name_uz", "price", "duration", "description", "description_uz"],
    "doc": ["name", "specialty", "specialty_uz", "experience", "description", "description_uz", "photo_id"],
    "cat": ["name", "name_uz"],
    "page": ["title", "title_uz", "text", "text_uz"],
}
# first two letters of Russian and Uzbek day names -> ISO weekday
DAY_NAMES = {**{n: str(i + 1) for i, n in enumerate(["пн", "вт", "ср", "чт", "пт", "сб", "вс"])},
             **{n: str(i + 1) for i, n in enumerate(["du", "se", "ch", "pa", "ju", "sh", "ya"])}}


def field_def(entity: str, field: str, lang: str) -> tuple[str, str]:
    """(label, kind) for a field; clinic settings are described by their key."""
    if entity == "set":
        base = field.removesuffix("_uz")
        label = t(lang, f"f_location") if field == "location" else t(lang, f"set_{base}") + (" 🇺🇿" if field.endswith("_uz") else "")
        kind = "text_opt" if field.endswith("_uz") or field in ("website", "instagram") else "text"
        if field == "location":
            kind = "location"
        return label, kind
    key, kind = FIELDS[entity][field]
    return t(lang, key), kind


def parse_value(kind: str, message: Message, lang: str):
    """Validate admin input; raise ValueError with a hint for the admin."""
    text = (message.text or message.caption or "").strip()
    if kind == "location":
        if message.location:
            return f"{message.location.latitude:.6f},{message.location.longitude:.6f}"
        m = re.fullmatch(r"(-?\d{1,2}(?:\.\d+)?)\s*[,; ]\s*(-?\d{1,3}(?:\.\d+)?)", text)
        if not m:
            raise ValueError(t(lang, "e_location"))
        return f"{m[1]},{m[2]}"
    if kind == "photo_opt":
        if message.photo:
            return message.photo[-1].file_id
        if text in ("-", ""):
            return None
        raise ValueError(t(lang, "e_photo"))
    if kind in ("html", "html_opt"):
        if not text:
            raise ValueError(t(lang, "e_text"))
        if kind == "html_opt" and text == "-":
            return ""
        return message.html_text
    if not text:
        raise ValueError(t(lang, "e_text"))
    if kind == "text_opt":
        return "" if text == "-" else text[:3500]
    if kind == "int":
        digits = re.sub(r"[\s_.,]", "", text)
        if not digits.isdigit():
            raise ValueError(t(lang, "e_int"))
        return int(digits)
    if kind == "days":
        def day_num(x: str) -> str:
            if len(x) == 1 and x in "1234567":
                return x
            if x[:2] in DAY_NAMES:
                return DAY_NAMES[x[:2]]
            raise ValueError(t(lang, "e_days"))

        result = set()
        for part in re.split(r"[,\s]+", text.lower()):
            if not part:
                continue
            if part.isdigit():
                result.update(day_num(c) for c in part)
            elif "-" in part or "–" in part:
                x, y = re.split(r"[-–]", part, maxsplit=1)
                x, y = int(day_num(x)), int(day_num(y))
                result.update(str(i) for i in range(min(x, y), max(x, y) + 1))
            else:
                result.add(day_num(part))
        if not result:
            raise ValueError(t(lang, "e_days_empty"))
        return "".join(sorted(result))
    if kind == "hours":
        m = re.fullmatch(r"(\d{1,2})[:.](\d{2})\s*[-–—]\s*(\d{1,2})[:.](\d{2})", text)
        if not m:
            raise ValueError(t(lang, "e_hours"))
        a, b = f"{int(m[1]):02d}:{m[2]}", f"{int(m[3]):02d}:{m[4]}"
        if not ("00:00" <= a < b <= "23:59"):
            raise ValueError(t(lang, "e_hours_order"))
        return a, b
    return text[:3500]


def uz_or_missing(value: str, lang: str) -> str:
    return h(value) if value else t(lang, "a_no_tr")


# --------------------------------------------------------------------------- home
async def home_screen(lang: str) -> tuple[str, object]:
    today = db.now().strftime("%Y-%m-%d")
    n_today = await db.scalar("SELECT COUNT(*) FROM appointments WHERE date = ? AND status IN ('new','confirmed')", today)
    n_new = await db.scalar("SELECT COUNT(*) FROM appointments WHERE status = 'new' AND date >= ?", today)
    return t(lang, "a_home", today=n_today, new=n_new), kb(
        [(t(lang, "a_btn_appts"), "a:ap"), (t(lang, "a_btn_stats"), "a:st")],
        [(t(lang, "a_btn_services"), "a:sv"), (t(lang, "a_btn_doctors"), "a:dl")],
        [(t(lang, "a_btn_clinic"), "a:set"), (t(lang, "a_btn_pages"), "a:pg")],
        [(t(lang, "a_btn_broadcast"), "a:bc"), (t(lang, "a_btn_admins"), "a:ad")],
        [(t(lang, "a_btn_ai"), "a:ai")],
    )


def back_home(lang: str) -> list[tuple[str, str]]:
    return [(t(lang, "a_to_home"), "a:home")]


@router.message(menu("b_admin"), StateFilter("*"))
@router.message(Command("admin"), StateFilter("*"))
async def admin_home_msg(message: Message, state: FSMContext, lang: str) -> None:
    await state.clear()
    text, markup = await home_screen(lang)
    await message.answer(text, reply_markup=markup)


@router.callback_query(F.data == "a:home", StateFilter("*"))
async def admin_home(call: CallbackQuery, state: FSMContext, lang: str) -> None:
    await state.clear()
    text, markup = await home_screen(lang)
    await show(call, text, markup)


# --------------------------------------------------------------------------- appointments
async def appointment_card(aid: int, lang: str, header: str = "") -> tuple[str, object]:
    r = await db.fetchone(
        "SELECT a.*, d.name AS doctor, s.name AS service, s.name_uz AS service_uz, u.username, u.lang "
        "FROM appointments a LEFT JOIN doctors d ON d.id = a.doctor_id LEFT JOIN services s ON s.id = a.service_id "
        "LEFT JOIN users u ON u.user_id = a.user_id WHERE a.id = ?", aid,
    )
    if not r:
        return t(lang, "a_appt_not_found"), kb(back_home(lang))
    cur = (await db.get_settings(lang))["currency"]
    text = header + t(lang, "a_appt", id=r["id"], status=status(lang, r["status"]), date=human_date(r["date"], lang),
                      time=r["time"], svc=h(loc(r, "service", lang)), price=money(r["price"], cur),
                      doc=h(r["doctor"]), name=h(r["patient_name"]), phone=h(r["phone"]))
    if r["username"]:
        text += f"\n✈️ @{h(r['username'])}"
    if r["lang"]:
        text += "\n" + t(lang, "adm_patient_lang", v="🇺🇿 O'zbekcha" if r["lang"] == "uz" else "🇷🇺 Русский")
    if r["comment"]:
        text += f"\n💬 {h(r['comment'])}"
    rows = []
    if r["status"] == "new":
        rows.append([(t(lang, "a_confirm"), f"a:aps:{aid}:confirmed"), (t(lang, "a_cancel"), f"a:aps:{aid}:cancelled")])
    elif r["status"] == "confirmed":
        rows.append([(t(lang, "a_came"), f"a:aps:{aid}:done"), (t(lang, "a_noshow"), f"a:aps:{aid}:noshow")])
        rows.append([(t(lang, "a_cancel"), f"a:aps:{aid}:cancelled")])
    rows.append([(t(lang, "a_to_list"), "a:ap")])
    return text, kb(*rows)


@router.callback_query(F.data == "a:ap")
async def appointments_menu(call: CallbackQuery, lang: str) -> None:
    now = db.now()
    today, tomorrow = now.strftime("%Y-%m-%d"), (now + timedelta(days=1)).strftime("%Y-%m-%d")
    week = (now + timedelta(days=7)).strftime("%Y-%m-%d")
    q = "SELECT COUNT(*) FROM appointments WHERE status IN ('new','confirmed') AND "
    n_today = await db.scalar(q + "date = ?", today)
    n_tom = await db.scalar(q + "date = ?", tomorrow)
    n_week = await db.scalar(q + "date BETWEEN ? AND ?", today, week)
    n_new = await db.scalar("SELECT COUNT(*) FROM appointments WHERE status = 'new' AND date >= ?", today)
    await show(call, t(lang, "a_appts_title"), kb(
        [(t(lang, "a_pending", n=n_new), "a:apl:new")],
        [(t(lang, "a_today", n=n_today), "a:apl:today"), (t(lang, "a_tomorrow", n=n_tom), "a:apl:tomorrow")],
        [(t(lang, "a_week", n=n_week), "a:apl:week")],
        [(t(lang, "a_sched_btn"), f"a:sch:{now:%Y%m%d}")],
        [(t(lang, "a_export"), "a:exp")],
        back_home(lang),
    ))


def ymd_to_date(ymd: str) -> str:
    return f"{ymd[:4]}-{ymd[4:6]}-{ymd[6:]}"


def shift_ymd(ymd: str, days: int) -> str:
    return (datetime.strptime(ymd, "%Y%m%d") + timedelta(days=days)).strftime("%Y%m%d")


@router.callback_query(F.data.startswith("a:sch:"))
async def schedule_doctors(call: CallbackQuery, lang: str) -> None:
    ymd = call.data.split(":")[2]
    date = ymd_to_date(ymd)
    docs = await db.fetchall(
        "SELECT d.id, d.name, (SELECT COUNT(*) FROM appointments a WHERE a.doctor_id = d.id AND a.date = ? "
        "AND a.status IN ('new','confirmed','done')) AS n FROM doctors d WHERE d.active = 1 ORDER BY d.name", date)
    rows = [[(f"{d['name']} · {d['n']}", f"a:schd:{d['id']}:{ymd}")] for d in docs]
    rows.append([("◀️", f"a:sch:{shift_ymd(ymd, -1)}"), ("▶️", f"a:sch:{shift_ymd(ymd, 1)}")])
    rows.append([(t(lang, "back"), "a:ap")])
    await show(call, t(lang, "a_sched_title", date=human_date(date, lang)), kb(*rows))


@router.callback_query(F.data.startswith("a:schd:"))
async def schedule_day(call: CallbackQuery, lang: str) -> None:
    _, _, did, ymd = call.data.split(":")
    date = ymd_to_date(ymd)
    d = await db.fetchone("SELECT * FROM doctors WHERE id = ?", int(did))
    if not d:
        await call.answer(t(lang, "a_doc_deleted"), show_alert=True)
        return
    text = t(lang, "a_day_sched", doc=h(d["name"]), date=human_date(date, lang))
    weekday = str(datetime.strptime(date, "%Y-%m-%d").isoweekday())
    if await db.fetchone("SELECT 1 FROM doctor_days_off WHERE doctor_id = ? AND date = ?", d["id"], date):
        text += "\n" + t(lang, "a_day_off")
    elif weekday not in d["work_days"]:
        text += "\n" + t(lang, "a_not_working")
    else:
        text += t(lang, "a_hours_line", start=d["work_start"], end=d["work_end"])
    appts = await db.fetchall(
        "SELECT a.id, a.time, a.duration, a.status, a.patient_name, s.name AS service, s.name_uz AS service_uz "
        "FROM appointments a LEFT JOIN services s ON s.id = a.service_id WHERE a.doctor_id = ? AND a.date = ? "
        "AND a.status IN ('new','confirmed','done','noshow') ORDER BY a.time", d["id"], date)
    icon = {"new": "🕓", "confirmed": "✅", "done": "🏁", "noshow": "🚫"}
    rows = [[(f"{icon[a['status']]} {a['time']} · {a['patient_name']} · {loc(a, 'service', lang)}"[:60],
              f"a:apc:{a['id']}")] for a in appts]
    if not appts:
        text += "\n" + t(lang, "a_no_appts")
    free = len(await db.free_slots(d, date, SLOT_MINUTES, SLOT_MINUTES))
    if free:
        text += t(lang, "a_free_slots", n=free)
    rows.append([("◀️", f"a:schd:{did}:{shift_ymd(ymd, -1)}"), ("▶️", f"a:schd:{did}:{shift_ymd(ymd, 1)}")])
    rows.append([(t(lang, "back"), f"a:sch:{ymd}")])
    await show(call, text, kb(*rows))


@router.callback_query(F.data == "a:exp")
async def export_csv(call: CallbackQuery, lang: str) -> None:
    since = (db.now() - timedelta(days=90)).strftime("%Y-%m-%d")
    rows = await db.fetchall(
        "SELECT a.*, d.name AS doctor, s.name AS service, s.name_uz AS service_uz, r.rating FROM appointments a "
        "LEFT JOIN doctors d ON d.id = a.doctor_id LEFT JOIN services s ON s.id = a.service_id "
        "LEFT JOIN reviews r ON r.appointment_id = a.id WHERE a.date >= ? ORDER BY a.date, a.time", since)
    buf = io.StringIO()
    writer = csv.writer(buf, delimiter=";")
    writer.writerow(t(lang, "csv_header").split(";"))
    for r in rows:
        writer.writerow([r["id"], r["date"], r["time"], status(lang, r["status"])[2:], r["patient_name"], r["phone"],
                         loc(r, "service", lang), r["doctor"], r["price"], r["comment"], r["rating"] or ""])
    data = ("\ufeff" + buf.getvalue()).encode("utf-8")  # BOM so Excel detects UTF-8
    await call.answer()
    await call.message.answer_document(BufferedInputFile(data, filename=f"appointments_{db.now():%Y-%m-%d}.csv"),
                                       caption=t(lang, "a_export_caption", n=len(rows)))


@router.callback_query(F.data.startswith("a:apl:"))
async def appointments_list(call: CallbackQuery, lang: str) -> None:
    kind = call.data.split(":")[2]
    now = db.now()
    today, tomorrow = now.strftime("%Y-%m-%d"), (now + timedelta(days=1)).strftime("%Y-%m-%d")
    base = ("SELECT a.id, a.date, a.time, a.status, a.patient_name, s.name AS service, s.name_uz AS service_uz "
            "FROM appointments a LEFT JOIN services s ON s.id = a.service_id WHERE ")
    if kind == "new":
        rows = await db.fetchall(base + "a.status = 'new' AND a.date >= ? ORDER BY a.date, a.time", today)
        title = t(lang, "a_pending_t")
    elif kind in ("today", "tomorrow"):
        day = today if kind == "today" else tomorrow
        rows = await db.fetchall(base + "a.status IN ('new','confirmed') AND a.date = ? ORDER BY a.time", day)
        title = f"📆 {human_date(day, lang)}"
    else:
        week = (now + timedelta(days=7)).strftime("%Y-%m-%d")
        rows = await db.fetchall(base + "a.status IN ('new','confirmed') AND a.date BETWEEN ? AND ? "
                                        "ORDER BY a.date, a.time", today, week)
        title = t(lang, "a_week_t")
    icon = {"new": "🕓", "confirmed": "✅"}
    buttons = [[(f"{icon.get(r['status'], '')} {r['date'][8:]}.{r['date'][5:7]} {r['time']} · "
                 f"{r['patient_name']} · {loc(r, 'service', lang)}"[:60], f"a:apc:{r['id']}")] for r in rows[:50]]
    buttons.append([(t(lang, "back"), "a:ap")])
    await show(call, f"<b>{title}</b>\n\n" + t(lang, "a_open_hint" if rows else "a_no_appts"), kb(*buttons))


@router.callback_query(F.data.startswith("a:apc:"))
async def appointment_open(call: CallbackQuery, lang: str) -> None:
    text, markup = await appointment_card(int(call.data.split(":")[2]), lang)
    await show(call, text, markup)


@router.callback_query(F.data.startswith("a:aps:"))
async def appointment_status(call: CallbackQuery, bot: Bot, lang: str) -> None:
    _, _, aid, new_status = call.data.split(":")
    aid = int(aid)
    if new_status not in STATUSES:
        return
    await db.execute("UPDATE appointments SET status = ? WHERE id = ?", new_status, aid)
    r = await db.fetchone(
        "SELECT a.*, d.name AS doctor, s.name AS service, s.name_uz AS service_uz FROM appointments a "
        "LEFT JOIN doctors d ON d.id = a.doctor_id LEFT JOIN services s ON s.id = a.service_id WHERE a.id = ?", aid,
    )
    notified = False
    if new_status in ("confirmed", "cancelled") and r and r["user_id"]:
        p_lang = await db.user_lang(r["user_id"]) or "ru"
        text = t(p_lang, f"notify_{new_status}", id=aid, svc=h(loc(r, "service", p_lang)), doc=h(r["doctor"]),
                 date=human_date(r["date"], p_lang), time=r["time"])
        markup = kb([(t(p_lang, "btn_book_short"), "book")]) if new_status == "cancelled" else None
        try:
            await bot.send_message(r["user_id"], text, reply_markup=markup)
            notified = True
        except Exception:
            pass
    if new_status == "done" and r and r["user_id"] and not await db.fetchone(
            "SELECT 1 FROM reviews WHERE appointment_id = ?", aid):
        p_lang = await db.user_lang(r["user_id"]) or "ru"
        try:
            await bot.send_message(
                r["user_id"], t(p_lang, "rv_ask", doc=h(r["doctor"]), svc=h(loc(r, "service", p_lang))),
                reply_markup=kb([(f"{n}⭐", f"rv:{aid}:{n}") for n in range(1, 6)]))
            notified = True
        except Exception:
            pass
    await call.answer(t(lang, "a_status_updated") + (t(lang, "a_patient_notified") if notified else ""))
    text, markup = await appointment_card(aid, lang)
    await show(call, text, markup)


# --------------------------------------------------------------------------- statistics
@router.callback_query(F.data == "a:st")
async def statistics(call: CallbackQuery, lang: str) -> None:
    now = db.now()
    month = now.strftime("%Y-%m")
    week_ago = (now - timedelta(days=7)).isoformat()
    cur = (await db.get_settings(lang))["currency"]
    users = await db.scalar("SELECT COUNT(*) FROM users")
    uz_users = await db.scalar("SELECT COUNT(*) FROM users WHERE lang = 'uz'")
    new_users = await db.scalar("SELECT COUNT(*) FROM users WHERE created_at >= ?", week_ago)
    by_status = {r["status"]: r["n"] for r in await db.fetchall(
        "SELECT status, COUNT(*) AS n FROM appointments WHERE substr(date, 1, 7) = ? GROUP BY status", month)}
    expected = await db.scalar("SELECT COALESCE(SUM(price), 0) FROM appointments WHERE substr(date, 1, 7) = ? "
                               "AND status IN ('new', 'confirmed', 'done')", month)
    earned = await db.scalar("SELECT COALESCE(SUM(price), 0) FROM appointments WHERE substr(date, 1, 7) = ? "
                             "AND status = 'done'", month)
    top_s = await db.fetchall("SELECT s.name, s.name_uz, COUNT(*) AS n FROM appointments a "
                              "JOIN services s ON s.id = a.service_id WHERE a.status != 'cancelled' "
                              "GROUP BY s.id ORDER BY n DESC LIMIT 5")
    top_d = await db.fetchall("SELECT d.id, d.name, COUNT(*) AS n FROM appointments a "
                              "JOIN doctors d ON d.id = a.doctor_id WHERE a.status != 'cancelled' "
                              "GROUP BY d.id ORDER BY n DESC LIMIT 5")
    lines = [t(lang, "a_stats_title"),
             t(lang, "a_users", n=users, new=new_users, ru=users - uz_users, uz=uz_users),
             t(lang, "a_month", n=sum(by_status.values()))]
    lines += [f"{status(lang, k)}: {by_status.get(k, 0)}" for k in STATUSES]
    lines += [t(lang, "a_expected", v=money(expected, cur)), t(lang, "a_earned", v=money(earned, cur))]
    ai_today = await db.ai_used(now.strftime("%Y-%m-%d"))
    ai_month = await db.scalar("SELECT COALESCE(SUM(n), 0) FROM ai_usage WHERE substr(day, 1, 7) = ?", month)
    if ai_month:
        lines.append(t(lang, "a_ai_stats", today=ai_today, month=ai_month))
    avg, n_reviews = await db.doctor_rating()
    if n_reviews:
        lines.append(t(lang, "a_rating", avg=avg, n=n_reviews))
    if top_s:
        lines.append(t(lang, "a_top_s"))
        lines += [f"{i}. {h(loc(r, 'name', lang))} — {r['n']}" for i, r in enumerate(top_s, 1)]
    if top_d:
        lines.append(t(lang, "a_top_d"))
        for i, r in enumerate(top_d, 1):
            avg_d, n_d = await db.doctor_rating(r["id"])
            lines.append(f"{i}. {h(r['name'])} — {r['n']}" + (f" · ⭐ {avg_d}" if n_d else ""))
    await show(call, "\n".join(lines), kb([(t(lang, "a_refresh"), "a:st")], back_home(lang)))


# --------------------------------------------------------------------------- services & categories
@router.callback_query(F.data == "a:sv")
async def svc_categories(call: CallbackQuery, lang: str) -> None:
    cats = await db.fetchall("SELECT c.id, c.name, c.name_uz, COUNT(s.id) AS n FROM categories c "
                             "LEFT JOIN services s ON s.category_id = c.id GROUP BY c.id ORDER BY c.sort, c.id")
    rows = [[(f"📂 {loc(c, 'name', lang)} ({c['n']})", f"a:sc:{c['id']}")] for c in cats]
    rows.append([(t(lang, "a_new_cat"), "a:new:cat:0")])
    rows.append(back_home(lang))
    await show(call, t(lang, "a_svc_title"), kb(*rows))


async def category_screen(cid: int, lang: str) -> tuple[str, object]:
    c = await db.fetchone("SELECT * FROM categories WHERE id = ?", cid)
    if not c:
        return t(lang, "a_cat_deleted"), kb([(t(lang, "back"), "a:sv")])
    cur = (await db.get_settings(lang))["currency"]
    svcs = await db.fetchall("SELECT * FROM services WHERE category_id = ? ORDER BY name", cid)
    rows = [[(f"{'' if s['active'] else '🙈 '}{loc(s, 'name', lang)} · {money(s['price'], cur)}", f"a:s:{s['id']}")]
            for s in svcs]
    rows.append([(t(lang, "a_add_svc"), f"a:new:svc:{cid}")])
    rows.append([(t(lang, "a_b_name"), f"a:e:cat:{cid}:name"), (t(lang, "a_b_name_uz"), f"a:e:cat:{cid}:name_uz")])
    rows.append([(t(lang, "a_delete"), f"a:cdel:{cid}")])
    rows.append([(t(lang, "back"), "a:sv")])
    return t(lang, "a_cat_screen", name=h(c["name"]), name_uz=uz_or_missing(c["name_uz"], lang), n=len(svcs)), kb(*rows)


@router.callback_query(F.data.startswith("a:sc:"))
async def svc_category(call: CallbackQuery, lang: str) -> None:
    text, markup = await category_screen(int(call.data.split(":")[2]), lang)
    await show(call, text, markup)


@router.callback_query(F.data.startswith("a:cdel:"))
async def category_delete(call: CallbackQuery, lang: str) -> None:
    cid = int(call.data.split(":")[2])
    if await db.scalar("SELECT COUNT(*) FROM services WHERE category_id = ?", cid):
        await call.answer(t(lang, "a_cat_not_empty"), show_alert=True)
        return
    await db.execute("DELETE FROM categories WHERE id = ?", cid)
    await call.answer(t(lang, "a_cat_deleted"))
    await svc_categories(call, lang)


async def service_card(sid: int, lang: str) -> tuple[str, object]:
    s = await db.fetchone("SELECT s.*, c.name AS cat, c.name_uz AS cat_uz FROM services s "
                          "LEFT JOIN categories c ON c.id = s.category_id WHERE s.id = ?", sid)
    if not s:
        return t(lang, "a_svc_deleted"), kb([(t(lang, "back"), "a:sv")])
    cur = (await db.get_settings(lang))["currency"]
    docs = await db.fetchall("SELECT d.name FROM doctors d JOIN doctor_services ds ON ds.doctor_id = d.id "
                             "WHERE ds.service_id = ?", sid)
    text = t(lang, "a_svc_card", name=h(s["name"]), name_uz=uz_or_missing(s["name_uz"], lang),
             cat=h(loc(s, "cat", lang)) or "—", price=money(s["price"], cur), dur=s["duration"],
             visible=t(lang, "a_visible" if s["active"] else "a_hidden"),
             desc=h(s["description"]) or t(lang, "a_no_desc"), desc_uz=uz_or_missing(s["description_uz"], lang),
             docs=h(", ".join(d["name"] for d in docs)) or t(lang, "a_no_docs"))
    return text, kb(
        [(t(lang, "a_b_name"), f"a:e:svc:{sid}:name"), (t(lang, "a_b_name_uz"), f"a:e:svc:{sid}:name_uz")],
        [(t(lang, "a_b_desc"), f"a:e:svc:{sid}:description"),
         (t(lang, "a_b_desc_uz"), f"a:e:svc:{sid}:description_uz")],
        [(t(lang, "a_b_price"), f"a:e:svc:{sid}:price"), (t(lang, "a_b_dur"), f"a:e:svc:{sid}:duration")],
        [(t(lang, "a_b_cat"), f"a:smv:{sid}"), (t(lang, "a_b_hide" if s["active"] else "a_b_show"), f"a:stg:{sid}")],
        [(t(lang, "a_b_del_svc"), f"a:sdel:{sid}")],
        [(t(lang, "back"), f"a:sc:{s['category_id']}" if s["category_id"] else "a:sv")],
    )


@router.callback_query(F.data.startswith("a:s:"))
async def svc_open(call: CallbackQuery, lang: str) -> None:
    text, markup = await service_card(int(call.data.split(":")[2]), lang)
    await show(call, text, markup)


@router.callback_query(F.data.startswith("a:stg:"))
async def svc_toggle(call: CallbackQuery, lang: str) -> None:
    sid = int(call.data.split(":")[2])
    await db.execute("UPDATE services SET active = 1 - active WHERE id = ?", sid)
    text, markup = await service_card(sid, lang)
    await show(call, text, markup)


@router.callback_query(F.data.startswith("a:smv:"))
async def svc_move(call: CallbackQuery, lang: str) -> None:
    sid = int(call.data.split(":")[2])
    cats = await db.fetchall("SELECT id, name, name_uz FROM categories ORDER BY sort, id")
    rows = [[(loc(c, "name", lang), f"a:smv2:{sid}:{c['id']}")] for c in cats] + [[(t(lang, "back"), f"a:s:{sid}")]]
    await show(call, t(lang, "a_choose_cat"), kb(*rows))


@router.callback_query(F.data.startswith("a:smv2:"))
async def svc_move_done(call: CallbackQuery, lang: str) -> None:
    _, _, sid, cid = call.data.split(":")
    await db.execute("UPDATE services SET category_id = ? WHERE id = ?", int(cid), int(sid))
    text, markup = await service_card(int(sid), lang)
    await show(call, text, markup)


async def upcoming(column: str, value: int) -> int:
    return await db.scalar(f"SELECT COUNT(*) FROM appointments WHERE {column} = ? AND date >= ? "
                           "AND status IN ('new','confirmed')", value, db.now().strftime("%Y-%m-%d"))


@router.callback_query(F.data.startswith("a:sdel:"))
async def svc_delete_ask(call: CallbackQuery, lang: str) -> None:
    sid = int(call.data.split(":")[2])
    n = await upcoming("service_id", sid)
    warn = t(lang, "a_warn_svc", n=n) if n else ""
    await show(call, t(lang, "a_del_svc_ask") + warn,
               kb([(t(lang, "a_yes_delete"), f"a:sdel2:{sid}"), (t(lang, "a_cancel_btn"), f"a:s:{sid}")]))


@router.callback_query(F.data.startswith("a:sdel2:"))
async def svc_delete(call: CallbackQuery, lang: str) -> None:
    sid = int(call.data.split(":")[2])
    s = await db.fetchone("SELECT category_id FROM services WHERE id = ?", sid)
    await db.execute("DELETE FROM services WHERE id = ?", sid)
    await call.answer(t(lang, "a_svc_deleted"))
    if s and s["category_id"]:
        text, markup = await category_screen(s["category_id"], lang)
        await show(call, text, markup)
    else:
        await svc_categories(call, lang)


# --------------------------------------------------------------------------- doctors
@router.callback_query(F.data == "a:dl")
async def doctors_list(call: CallbackQuery, lang: str) -> None:
    docs = await db.fetchall("SELECT id, name, specialty, specialty_uz, active FROM doctors ORDER BY name")
    rows = [[(f"{'' if d['active'] else '🙈 '}{d['name']} · {loc(d, 'specialty', lang)}", f"a:d:{d['id']}")]
            for d in docs]
    rows.append([(t(lang, "a_add_doc"), "a:new:doc:0")])
    rows.append(back_home(lang))
    await show(call, t(lang, "a_docs_title", n=len(docs)), kb(*rows))


async def doctor_card(did: int, lang: str) -> tuple[str, object, str | None]:
    d = await db.fetchone("SELECT * FROM doctors WHERE id = ?", did)
    if not d:
        return t(lang, "a_doc_deleted"), kb([(t(lang, "back"), "a:dl")]), None
    svcs = await db.fetchall("SELECT s.name, s.name_uz FROM services s JOIN doctor_services ds ON ds.service_id = s.id "
                             "WHERE ds.doctor_id = ?", did)
    text = t(lang, "a_doc_card", name=h(d["name"]), spec=h(d["specialty"]),
             spec_uz=uz_or_missing(d["specialty_uz"], lang), exp=years(d["experience"], lang),
             days=days_text(d["work_days"], lang), start=d["work_start"], end=d["work_end"],
             visible=t(lang, "a_doc_visible" if d["active"] else "a_doc_hidden"),
             photo=t(lang, "a_yes" if d["photo_id"] else "a_none"),
             desc=h(d["description"]) or "—", desc_uz=uz_or_missing(d["description_uz"], lang),
             svcs=h(", ".join(loc(s, "name", lang) for s in svcs)) or t(lang, "a_no_docs"))
    markup = kb(
        [(t(lang, "a_b_fio"), f"a:e:doc:{did}:name"), (t(lang, "a_b_exp"), f"a:e:doc:{did}:experience")],
        [(t(lang, "a_b_spec"), f"a:e:doc:{did}:specialty"), (t(lang, "a_b_spec_uz"), f"a:e:doc:{did}:specialty_uz")],
        [(t(lang, "a_b_desc"), f"a:e:doc:{did}:description"),
         (t(lang, "a_b_desc_uz"), f"a:e:doc:{did}:description_uz")],
        [(t(lang, "a_b_days"), f"a:e:doc:{did}:work_days"), (t(lang, "a_b_hours"), f"a:e:doc:{did}:hours")],
        [(t(lang, "a_b_photo"), f"a:e:doc:{did}:photo_id"), (t(lang, "a_b_doc_svcs"), f"a:ds:{did}")],
        [(t(lang, "a_b_off"), f"a:off:{did}")],
        [(t(lang, "a_b_hide" if d["active"] else "a_b_show"), f"a:dtg:{did}"), (t(lang, "a_delete"), f"a:ddel:{did}")],
        [(t(lang, "all_docs"), "a:dl")],
    )
    return text, markup, d["photo_id"]


@router.callback_query(F.data.startswith("a:d:"))
async def doctor_open(call: CallbackQuery, lang: str) -> None:
    text, markup, photo = await doctor_card(int(call.data.split(":")[2]), lang)
    await show(call, text, markup, photo=photo)


@router.callback_query(F.data.startswith("a:dtg:"))
async def doctor_toggle(call: CallbackQuery, lang: str) -> None:
    did = int(call.data.split(":")[2])
    await db.execute("UPDATE doctors SET active = 1 - active WHERE id = ?", did)
    text, markup, photo = await doctor_card(did, lang)
    await show(call, text, markup, photo=photo)


@router.callback_query(F.data.startswith("a:ds:"))
async def doctor_services(call: CallbackQuery, lang: str) -> None:
    await doctor_services_screen(call, int(call.data.split(":")[2]), lang)


async def doctor_services_screen(call: CallbackQuery, did: int, lang: str) -> None:
    linked = {r["service_id"] for r in await db.fetchall(
        "SELECT service_id FROM doctor_services WHERE doctor_id = ?", did)}
    svcs = await db.fetchall("SELECT s.id, s.name, s.name_uz FROM services s "
                             "LEFT JOIN categories c ON c.id = s.category_id ORDER BY c.sort, c.id, s.name")
    rows = [[(f"{'✅' if s['id'] in linked else '▫️'} {loc(s, 'name', lang)}", f"a:dst:{did}:{s['id']}")] for s in svcs]
    rows.append([(t(lang, "a_done"), f"a:d:{did}")])
    await show(call, t(lang, "a_doc_svcs_title"), kb(*rows))


@router.callback_query(F.data.startswith("a:dst:"))
async def doctor_service_toggle(call: CallbackQuery, lang: str) -> None:
    _, _, did, sid = call.data.split(":")
    if await db.fetchone("SELECT 1 FROM doctor_services WHERE doctor_id = ? AND service_id = ?", int(did), int(sid)):
        await db.execute("DELETE FROM doctor_services WHERE doctor_id = ? AND service_id = ?", int(did), int(sid))
    else:
        await db.execute("INSERT INTO doctor_services VALUES (?, ?)", int(did), int(sid))
    await doctor_services_screen(call, int(did), lang)


async def days_off_screen(call_or_msg, did: int, lang: str) -> None:
    d = await db.fetchone("SELECT name FROM doctors WHERE id = ?", did)
    days = await db.fetchall("SELECT date FROM doctor_days_off WHERE doctor_id = ? AND date >= ? ORDER BY date",
                             did, db.now().strftime("%Y-%m-%d"))
    listing = ", ".join(human_date(r["date"], lang) for r in days) or t(lang, "a_off_none")
    rows = grid([(f"🗑 {r['date'][8:]}.{r['date'][5:7]}", f"a:offd:{did}:{r['date'].replace('-', '')}")
                 for r in days[:30]], 4)
    rows.append([(t(lang, "a_off_add"), f"a:offa:{did}")])
    rows.append([(t(lang, "back"), f"a:d:{did}")])
    await show(call_or_msg, t(lang, "a_off_title", name=h(d["name"] if d else ""), list=listing)[:4000], kb(*rows))


@router.callback_query(F.data.startswith("a:off:"))
async def days_off(call: CallbackQuery, state: FSMContext, lang: str) -> None:
    await state.clear()
    await days_off_screen(call, int(call.data.split(":")[2]), lang)


@router.callback_query(F.data.startswith("a:offd:"))
async def days_off_delete(call: CallbackQuery, lang: str) -> None:
    _, _, did, ymd = call.data.split(":")
    await db.execute("DELETE FROM doctor_days_off WHERE doctor_id = ? AND date = ?", int(did), ymd_to_date(ymd))
    await days_off_screen(call, int(did), lang)


@router.callback_query(F.data.startswith("a:offa:"))
async def days_off_add_start(call: CallbackQuery, state: FSMContext, lang: str) -> None:
    did = int(call.data.split(":")[2])
    await state.set_state(AdminInput.days_off)
    await state.update_data(did=did)
    await show(call, t(lang, "a_off_prompt"), kb([(t(lang, "a_cancel_x"), f"a:off:{did}")]))


def parse_dates(text: str) -> list[str]:
    """'25.12' or '25.12-05.01' (optionally with year) -> list of YYYY-MM-DD; year is the nearest future one."""
    today = db.now().date()

    def one(part: str):
        m = re.fullmatch(r"(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?", part.strip())
        if not m:
            raise ValueError
        day, month = int(m[1]), int(m[2])
        year = int(m[3]) if m[3] else today.year
        if year < 100:
            year += 2000
        d = datetime(year, month, day).date()
        if not m[3] and d < today:
            d = d.replace(year=year + 1)
        return d

    parts = re.split(r"\s*[-–—]\s*", text.strip())
    if len(parts) > 2:
        raise ValueError
    start = one(parts[0])
    end = one(parts[1]) if len(parts) == 2 else start
    if end < start:
        end = end.replace(year=end.year + 1)
    n = (end - start).days + 1
    if n > 60:
        raise ValueError
    return [(start + timedelta(days=i)).isoformat() for i in range(n)]


@router.message(AdminInput.days_off, NOT_MENU)
async def days_off_add(message: Message, state: FSMContext, lang: str) -> None:
    did = (await state.get_data())["did"]
    try:
        dates = parse_dates(message.text or "")
    except ValueError:
        await message.answer("⚠️ " + t(lang, "e_date"))
        return
    await state.clear()
    for date in dates:
        await db.execute("INSERT OR IGNORE INTO doctor_days_off(doctor_id, date) VALUES (?, ?)", did, date)
    marks = ",".join("?" * len(dates))
    busy = await db.scalar(f"SELECT COUNT(*) FROM appointments WHERE doctor_id = ? AND date IN ({marks}) "
                           "AND status IN ('new','confirmed')", did, *dates)
    await message.answer(t(lang, "a_off_added", n=len(dates)) + (t(lang, "a_off_warn", n=busy) if busy else ""))
    await days_off_screen(message, did, lang)


@router.callback_query(F.data.startswith("a:ddel:"))
async def doctor_delete_ask(call: CallbackQuery, lang: str) -> None:
    did = int(call.data.split(":")[2])
    n = await upcoming("doctor_id", did)
    warn = t(lang, "a_warn_doc", n=n) if n else ""
    await show(call, t(lang, "a_del_doc_ask") + warn,
               kb([(t(lang, "a_yes_delete"), f"a:ddel2:{did}"), (t(lang, "a_cancel_btn"), f"a:d:{did}")]))


@router.callback_query(F.data.startswith("a:ddel2:"))
async def doctor_delete(call: CallbackQuery, lang: str) -> None:
    await db.execute("DELETE FROM doctors WHERE id = ?", int(call.data.split(":")[2]))
    await call.answer(t(lang, "a_doc_deleted"))
    await doctors_list(call, lang)


# --------------------------------------------------------------------------- clinic settings
async def settings_screen(lang: str) -> tuple[str, object]:
    s = await db.get_settings()
    lines, buttons = [t(lang, "a_settings_title")], []
    for key in db.SETTING_KEYS:
        label = t(lang, f"set_{key}")
        lines.append(f"<b>{label}:</b> {h(s.get(key, ''))}")
        buttons.append((f"✏️ {label}", f"a:e:set:0:{key}"))
        if key in db.TRANSLATABLE_SETTINGS:
            lines.append(f"<b>{label} 🇺🇿:</b> {uz_or_missing(s.get(f'{key}_uz', ''), lang)}")
            buttons.append((f"✏️ {label} 🇺🇿", f"a:e:set:0:{key}_uz"))
    rows = grid(buttons, 2)
    rows.append(back_home(lang))
    return "\n".join(lines)[:4000], kb(*rows)


@router.callback_query(F.data == "a:set")
async def settings(call: CallbackQuery, lang: str) -> None:
    text, markup = await settings_screen(lang)
    await show(call, text, markup)


# --------------------------------------------------------------------------- info pages
@router.callback_query(F.data == "a:pg")
async def pages_list(call: CallbackQuery, lang: str) -> None:
    pages = await db.fetchall("SELECT id, title, title_uz FROM info_pages ORDER BY id")
    rows = [[(loc(p, "title", lang), f"a:p:{p['id']}")] for p in pages]
    rows.append([(t(lang, "a_add_page"), "a:new:page:0")])
    rows.append(back_home(lang))
    await show(call, t(lang, "a_pages_title"), kb(*rows))


async def page_card(pid: int, lang: str) -> tuple[str, object]:
    p = await db.fetchone("SELECT * FROM info_pages WHERE id = ?", pid)
    if not p:
        return t(lang, "a_page_deleted"), kb([(t(lang, "back"), "a:pg")])
    text = f"<b>{h(p['title'])}</b>\n\n{p['text']}"
    text += t(lang, "a_page_uz", title=uz_or_missing(p["title_uz"], lang), text=p["text_uz"] or t(lang, "a_no_tr"))
    return text[:4000], kb(
        [(t(lang, "a_b_title"), f"a:e:page:{pid}:title"), (t(lang, "a_b_title_uz"), f"a:e:page:{pid}:title_uz")],
        [(t(lang, "a_b_text"), f"a:e:page:{pid}:text"), (t(lang, "a_b_text_uz"), f"a:e:page:{pid}:text_uz")],
        [(t(lang, "a_delete"), f"a:pdel:{pid}")],
        [(t(lang, "back"), "a:pg")],
    )


@router.callback_query(F.data.startswith("a:p:"))
async def page_open(call: CallbackQuery, lang: str) -> None:
    text, markup = await page_card(int(call.data.split(":")[2]), lang)
    await show(call, text, markup)


@router.callback_query(F.data.startswith("a:pdel:"))
async def page_delete(call: CallbackQuery, lang: str) -> None:
    await db.execute("DELETE FROM info_pages WHERE id = ?", int(call.data.split(":")[2]))
    await call.answer(t(lang, "a_page_deleted"))
    await pages_list(call, lang)


# --------------------------------------------------------------------------- generic edit
async def entity_screen(entity: str, eid: int, lang: str) -> tuple[str, object, str | None]:
    if entity == "svc":
        return (*await service_card(eid, lang), None)
    if entity == "doc":
        return await doctor_card(eid, lang)
    if entity == "cat":
        return (*await category_screen(eid, lang), None)
    if entity == "page":
        return (*await page_card(eid, lang), None)
    if entity == "aiset":
        return (*await ai_screen(lang), None)
    return (*await settings_screen(lang), None)


async def current_value(entity: str, eid: int, field: str, lang: str) -> str:
    if entity in ("set", "aiset"):
        return (await db.get_settings()).get(field, "")
    if field == "hours":
        r = await db.fetchone("SELECT work_start, work_end FROM doctors WHERE id = ?", eid)
        return f"{r['work_start']}-{r['work_end']}" if r else ""
    if field in ("photo_id", "text", "text_uz"):
        return ""
    r = await db.fetchone(f"SELECT {field} FROM {TABLES[entity]} WHERE id = ?", eid)
    value = r[0] if r else ""
    return days_text(value, lang) if field == "work_days" else str(value or "")


@router.callback_query(F.data.startswith("a:e:"))
async def edit_start(call: CallbackQuery, state: FSMContext, lang: str) -> None:
    _, _, entity, eid, field = call.data.split(":")
    if entity == "set" and field.removesuffix("_uz") not in db.SETTING_KEYS:
        return
    if entity != "set" and field not in FIELDS[entity]:
        return
    label, kind = field_def(entity, field, lang)
    current = await current_value(entity, int(eid), field, lang)
    await state.set_state(AdminInput.edit)
    await state.update_data(entity=entity, eid=int(eid), field=field)
    text = f"✏️ <b>{label}</b>"
    if current:
        text += t(lang, "a_now", v=h(current)[:1500])
    text += t(lang, "a_send_new_opt" if kind.endswith("_opt") else "a_send_new")
    await show(call, text, kb([(t(lang, "a_cancel_x"), "a:cancel")]))


@router.callback_query(F.data == "a:cancel", StateFilter("*"))
async def edit_cancel(call: CallbackQuery, state: FSMContext, lang: str) -> None:
    data = await state.get_data()
    await state.clear()
    entity, wiz = data.get("entity"), data.get("wiz")
    if entity:
        text, markup, photo = await entity_screen(entity, data["eid"], lang)
        await show(call, text, markup, photo=photo)
    elif wiz == "svc" and data.get("parent"):
        text, markup = await category_screen(data["parent"], lang)
        await show(call, text, markup)
    elif wiz in ("svc", "cat"):
        await svc_categories(call, lang)
    elif wiz == "doc":
        await doctors_list(call, lang)
    elif wiz == "page":
        await pages_list(call, lang)
    else:
        await admin_home(call, state, lang)


async def save_field(entity: str, eid: int, field: str, value) -> None:
    if entity in ("set", "aiset"):
        await db.set_setting(field, str(value))
    elif field == "hours":
        await db.execute("UPDATE doctors SET work_start = ?, work_end = ? WHERE id = ?", value[0], value[1], eid)
    else:
        await db.execute(f"UPDATE {TABLES[entity]} SET {field} = ? WHERE id = ?", value, eid)


@router.message(AdminInput.edit, NOT_MENU)
async def edit_value(message: Message, state: FSMContext, lang: str) -> None:
    data = await state.get_data()
    entity, eid, field = data["entity"], data["eid"], data["field"]
    try:
        value = parse_value(field_def(entity, field, lang)[1], message, lang)
    except ValueError as e:
        await message.answer(f"⚠️ {e}", reply_markup=kb([(t(lang, "a_cancel_x"), "a:cancel")]))
        return
    await save_field(entity, eid, field, value)
    await state.clear()
    await message.answer(t(lang, "a_saved"))
    text, markup, photo = await entity_screen(entity, eid, lang)
    await show(message, text, markup, photo=photo)


# --------------------------------------------------------------------------- creation wizards
async def wizard_prompt(target: Message | CallbackQuery, state: FSMContext, lang: str) -> None:
    data = await state.get_data()
    entity, step = data["wiz"], data["step"]
    label, kind = field_def(entity, WIZARDS[entity][step], lang)
    buttons = [[(t(lang, "skip"), "a:wskip")]] if kind.endswith("_opt") else []
    buttons.append([(t(lang, "a_cancel_x"), "a:cancel")])
    text = t(lang, "a_step", title=t(lang, f"a_w_{entity}"), i=step + 1, n=len(WIZARDS[entity]), label=label)
    await show(target, text, kb(*buttons))


@router.callback_query(F.data.startswith("a:new:"))
async def wizard_start(call: CallbackQuery, state: FSMContext, lang: str) -> None:
    _, _, entity, parent = call.data.split(":")
    if entity not in WIZARDS:
        return
    await state.set_state(AdminInput.wizard)
    await state.update_data(wiz=entity, step=0, values={}, parent=int(parent))
    await wizard_prompt(call, state, lang)


async def wizard_next(target: Message | CallbackQuery, state: FSMContext, value, lang: str) -> None:
    data = await state.get_data()
    entity, step, values = data["wiz"], data["step"], data["values"]
    values[WIZARDS[entity][step]] = value
    if step + 1 < len(WIZARDS[entity]):
        await state.update_data(step=step + 1, values=values)
        await wizard_prompt(target, state, lang)
        return
    await state.clear()
    if entity == "svc":
        values["category_id"] = data["parent"] or None
    if entity == "cat":
        values["sort"] = await db.scalar("SELECT COALESCE(MAX(sort), 0) + 1 FROM categories")
    cols = ", ".join(values)  # column names come from WIZARDS, never from user input
    new_id = await db.execute(f"INSERT INTO {TABLES[entity]} ({cols}) VALUES ({', '.join('?' * len(values))})",
                              *values.values())
    hint = {"svc": t(lang, "a_hint_svc"), "doc": t(lang, "a_hint_doc")}.get(entity, "")
    msg = target.message if isinstance(target, CallbackQuery) else target
    await msg.answer(t(lang, "a_created", title=t(lang, f"a_w_{entity}")) + hint)
    text, markup, photo = await entity_screen(entity, new_id, lang)
    await show(msg, text, markup, photo=photo)


@router.message(AdminInput.wizard, NOT_MENU)
async def wizard_input(message: Message, state: FSMContext, lang: str) -> None:
    data = await state.get_data()
    kind = field_def(data["wiz"], WIZARDS[data["wiz"]][data["step"]], lang)[1]
    try:
        value = parse_value(kind, message, lang)
    except ValueError as e:
        await message.answer(f"⚠️ {e}")
        return
    await wizard_next(message, state, value, lang)


@router.callback_query(AdminInput.wizard, F.data == "a:wskip")
async def wizard_skip(call: CallbackQuery, state: FSMContext, lang: str) -> None:
    data = await state.get_data()
    kind = field_def(data["wiz"], WIZARDS[data["wiz"]][data["step"]], lang)[1]
    await wizard_next(call, state, None if kind == "photo_opt" else "", lang)


# --------------------------------------------------------------------------- broadcast
async def audience() -> tuple[int, int, int]:
    total = await db.scalar("SELECT COUNT(*) FROM users")
    uz = await db.scalar("SELECT COUNT(*) FROM users WHERE lang = 'uz'")
    return total, total - uz, uz


@router.callback_query(F.data == "a:bc")
async def broadcast_start(call: CallbackQuery, state: FSMContext, lang: str) -> None:
    total, ru, uz = await audience()
    await state.set_state(AdminInput.broadcast)
    await show(call, t(lang, "a_bc_title", n=total, ru=ru, uz=uz), kb([(t(lang, "a_cancel_x"), "a:home")]))


@router.message(AdminInput.broadcast, NOT_MENU)
async def broadcast_preview(message: Message, state: FSMContext, lang: str) -> None:
    await state.update_data(chat_id=message.chat.id, message_id=message.message_id)
    total, ru, uz = await audience()
    await message.answer(t(lang, "a_bc_preview"), reply_markup=kb(
        [(t(lang, "a_bc_all", n=total), "a:bc2:all")],
        [(t(lang, "a_bc_ru", n=ru), "a:bc2:ru"), (t(lang, "a_bc_uz", n=uz), "a:bc2:uz")],
        [(t(lang, "a_cancel_x"), "a:home")],
    ))


@router.callback_query(AdminInput.broadcast, F.data.startswith("a:bc2:"))
async def broadcast_send(call: CallbackQuery, state: FSMContext, bot: Bot, lang: str) -> None:
    target = call.data.split(":")[2]
    data = await state.get_data()
    await state.clear()
    await show(call, t(lang, "a_bc_started"))
    if target == "uz":
        rows = await db.fetchall("SELECT user_id FROM users WHERE lang = 'uz'")
    elif target == "ru":
        rows = await db.fetchall("SELECT user_id FROM users WHERE COALESCE(lang, 'ru') != 'uz'")
    else:
        rows = await db.fetchall("SELECT user_id FROM users")
    ok = fail = 0
    for row in rows:
        try:
            await bot.copy_message(row["user_id"], data["chat_id"], data["message_id"])
            ok += 1
        except Exception:
            fail += 1
        await asyncio.sleep(0.05)  # stay within Telegram limits
    await call.message.answer(t(lang, "a_bc_done", ok=ok, fail=fail), reply_markup=kb(back_home(lang)))


# --------------------------------------------------------------------------- AI limits
async def ai_screen(lang: str) -> tuple[str, object]:
    s = await db.get_settings()
    now = db.now()
    on = s.get("ai_on") == "1"
    status_ = t(lang, "a_ai_nokey") if not ai.ai_enabled() else t(lang, "a_ai_on" if on else "a_ai_off")
    month = await db.scalar("SELECT COALESCE(SUM(n), 0) FROM ai_usage WHERE substr(day, 1, 7) = ?", now.strftime("%Y-%m"))
    text = t(lang, "a_ai_title", status=status_, user_limit=s.get("ai_user_limit"), total_limit=s.get("ai_total_limit"),
             today=await db.ai_used(now.strftime("%Y-%m-%d")), month=month)
    return text, kb(
        [(t(lang, "a_ai_toggle_off" if on else "a_ai_toggle_on"), "a:aitg")],
        [(t(lang, "a_ai_b_user"), "a:e:aiset:0:ai_user_limit"), (t(lang, "a_ai_b_total"), "a:e:aiset:0:ai_total_limit")],
        back_home(lang),
    )


@router.callback_query(F.data == "a:ai")
async def ai_settings(call: CallbackQuery, lang: str) -> None:
    text, markup = await ai_screen(lang)
    await show(call, text, markup)


@router.callback_query(F.data == "a:aitg")
async def ai_toggle(call: CallbackQuery, lang: str) -> None:
    on = (await db.get_settings()).get("ai_on") == "1"
    await db.set_setting("ai_on", "0" if on else "1")
    text, markup = await ai_screen(lang)
    await show(call, text, markup)


# --------------------------------------------------------------------------- answering questions
@router.callback_query(F.data.startswith("a:qa:"))
async def reply_start(call: CallbackQuery, state: FSMContext, lang: str) -> None:
    uid = int(call.data.split(":")[2])
    u = await db.fetchone("SELECT full_name FROM users WHERE user_id = ?", uid)
    await state.set_state(AdminInput.reply)
    await state.update_data(reply_to=uid)
    await call.answer()
    await call.message.answer(t(lang, "a_reply_prompt", name=h(u["full_name"] if u else uid)),
                              reply_markup=kb([(t(lang, "a_cancel_x"), "a:home")]))


@router.message(AdminInput.reply, NOT_MENU)
async def reply_send(message: Message, state: FSMContext, bot: Bot, lang: str) -> None:
    uid = (await state.get_data())["reply_to"]
    text = message.html_text if message.text else ""
    if not text:
        await message.answer(t(lang, "e_text"))
        return
    await state.clear()
    p_lang = await db.user_lang(uid) or "ru"
    try:
        await bot.send_message(uid, t(p_lang, "answer_from_clinic", text=text),
                               reply_markup=kb([(t(p_lang, "btn_ask_more"), "ask")], [(t(p_lang, "b_book"), "book")]))
        await message.answer(t(lang, "a_reply_sent"))
    except Exception:
        await message.answer(t(lang, "a_reply_failed"))


# --------------------------------------------------------------------------- admins
@router.callback_query(F.data == "a:ad")
async def admins_list(call: CallbackQuery, state: FSMContext, lang: str) -> None:
    await state.clear()
    extra = await db.fetchall("SELECT a.user_id, u.full_name FROM admins a LEFT JOIN users u ON u.user_id = a.user_id")
    lines = [t(lang, "a_admins_title"), t(lang, "a_main_admins")]
    lines += [f"• <code>{i}</code>" for i in sorted(ADMIN_IDS)] or ["—"]
    lines.append(t(lang, "a_added_admins"))
    lines += [f"• {h(r['full_name'] or '')} <code>{r['user_id']}</code>" for r in extra] or ["—"]
    rows = [[(t(lang, "a_remove", name=r["full_name"] or r["user_id"]), f"a:adel:{r['user_id']}")] for r in extra]
    rows.append([(t(lang, "a_add_admin"), "a:aadd")])
    rows.append(back_home(lang))
    await show(call, "\n".join(lines), kb(*rows))


@router.callback_query(F.data == "a:aadd")
async def admin_add_start(call: CallbackQuery, state: FSMContext, lang: str) -> None:
    await state.set_state(AdminInput.add_admin)
    await show(call, t(lang, "a_add_admin_prompt"), kb([(t(lang, "a_cancel_x"), "a:ad")]))


@router.message(AdminInput.add_admin, NOT_MENU)
async def admin_add(message: Message, state: FSMContext, lang: str) -> None:
    text = (message.text or "").strip()
    if not text.isdigit():
        await message.answer(t(lang, "a_id_digits"))
        return
    await db.execute("INSERT OR IGNORE INTO admins(user_id) VALUES (?)", int(text))
    await state.clear()
    await message.answer(t(lang, "a_admin_added", id=text), reply_markup=kb([(t(lang, "a_to_admins"), "a:ad")]))


@router.callback_query(F.data.startswith("a:adel:"))
async def admin_remove(call: CallbackQuery, state: FSMContext, lang: str) -> None:
    await db.execute("DELETE FROM admins WHERE user_id = ?", int(call.data.split(":")[2]))
    await call.answer(t(lang, "a_admin_removed"))
    await admins_list(call, state, lang)
