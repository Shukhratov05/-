"""Client side: language choice, catalog of services, doctors, clinic info and online booking."""
from __future__ import annotations

import re
from datetime import timedelta

from aiogram import Bot, F, Router
from aiogram.filters import Command, CommandStart, StateFilter
from aiogram.fsm.context import FSMContext
from aiogram.fsm.state import State, StatesGroup
from aiogram.types import CallbackQuery, KeyboardButton, Message, ReplyKeyboardMarkup

import ai
import db
from config import BOOKING_DAYS, DEMO_MODE, SLOT_MINUTES
from db import loc
from i18n import t
from utils import (
    MENU_BUTTONS, days_text, grid, h, human_date, kb, lang_kb, main_menu, menu, money, short_date, show,
    status, years,
)

router = Router(name="client")
NOT_MENU = ~F.text.in_(MENU_BUTTONS)


class Ask(StatesGroup):
    text = State()


class AiPick(StatesGroup):
    text = State()


class Review(StatesGroup):
    text = State()


class Booking(StatesGroup):
    name = State()
    phone = State()
    comment = State()
    confirm = State()


def dm(date: str) -> str:
    """2026-12-24 -> 24.12"""
    return f"{date[8:10]}.{date[5:7]}"


async def notify_admins(bot: Bot, key: str, **params) -> None:
    """Send a short notice to every admin in the admin's own language."""
    for admin_id in await db.all_admin_ids():
        try:
            await bot.send_message(admin_id, t(await db.user_lang(admin_id) or "ru", key, **params))
        except Exception:
            pass


# ---------------------------------------------------------------- start, language, menu
async def send_welcome(message: Message, user_id: int, lang: str) -> None:
    s = await db.get_settings(lang)
    admin = await db.is_admin(user_id)
    text = t(lang, "start", name=h(s["name"]), welcome=h(s["welcome"]))
    if admin:
        text += t(lang, "start_admin", btn=t(lang, "b_admin"))
    await message.answer(text, reply_markup=main_menu(lang, admin))


@router.message(CommandStart())
async def cmd_start(message: Message, state: FSMContext) -> None:
    await state.clear()
    u = message.from_user
    await db.upsert_user(u.id, u.full_name, u.username)
    lang = await db.user_lang(u.id)
    if not lang:
        await message.answer(t("ru", "choose_lang"), reply_markup=lang_kb())
        return
    await send_welcome(message, u.id, lang)


@router.message(Command("lang"), StateFilter("*"))
@router.message(menu("b_lang"), StateFilter("*"))
async def cmd_lang(message: Message, state: FSMContext) -> None:
    await state.clear()
    await message.answer(t("ru", "choose_lang"), reply_markup=lang_kb())


@router.callback_query(F.data.startswith("lang:"))
async def set_lang(call: CallbackQuery, state: FSMContext) -> None:
    await state.clear()
    lang = call.data.split(":")[1]
    u = call.from_user
    await db.upsert_user(u.id, u.full_name, u.username)
    await db.set_user_lang(u.id, lang)
    await show(call, t(lang, "lang_set"))
    await send_welcome(call.message, u.id, lang)


@router.message(Command("cancel"))
async def cmd_cancel(message: Message, state: FSMContext, lang: str) -> None:
    await state.clear()
    await message.answer(t(lang, "cancelled"), reply_markup=main_menu(lang, await db.is_admin(message.from_user.id)))


@router.message(Command("help"))
async def cmd_help(message: Message, lang: str) -> None:
    await message.answer(t(lang, "help"))


# ---------------------------------------------------------------- about & contacts
@router.message(menu("b_about"), StateFilter("*"))
async def about(message: Message, state: FSMContext, lang: str) -> None:
    await state.clear()
    s = await db.get_settings(lang)
    docs = await db.scalar("SELECT COUNT(*) FROM doctors WHERE active = 1")
    svcs = await db.scalar("SELECT COUNT(*) FROM services WHERE active = 1")
    await message.answer(
        t(lang, "about", name=h(s["name"]), about=h(s["about"]), docs=docs, svcs=svcs, hours=h(s["work_hours"])),
        reply_markup=kb([(t(lang, "b_book"), "book")], [(t(lang, "btn_contacts"), "contacts")]),
    )


async def contacts_text(lang: str) -> str:
    s = await db.get_settings(lang)
    lines = [t(lang, "contacts_title"), t(lang, "c_address", v=h(s["address"])), t(lang, "c_phone", v=h(s["phone"])),
             t(lang, "c_hours", v=h(s["work_hours"]))]
    if s.get("website"):
        lines.append(t(lang, "c_site", v=h(s["website"])))
    if s.get("instagram"):
        lines.append(t(lang, "c_instagram", v=h(s["instagram"])))
    return "\n".join(lines)


def contacts_kb(lang: str):
    return kb([(t(lang, "btn_map"), "map")], [(t(lang, "b_book"), "book")], [(t(lang, "b_ask"), "ask")])


@router.message(menu("b_contacts"), StateFilter("*"))
async def contacts(message: Message, state: FSMContext, lang: str) -> None:
    await state.clear()
    await message.answer(await contacts_text(lang), reply_markup=contacts_kb(lang))


@router.callback_query(F.data == "contacts")
async def contacts_cb(call: CallbackQuery, lang: str) -> None:
    await show(call, await contacts_text(lang), contacts_kb(lang))


@router.callback_query(F.data == "map")
async def clinic_map(call: CallbackQuery, lang: str) -> None:
    s = await db.get_settings(lang)
    try:
        lat, lon = (float(x) for x in s.get("location", "").split(","))
    except ValueError:
        await call.answer(t(lang, "no_location"), show_alert=True)
        return
    await call.answer()
    await call.message.answer_venue(latitude=lat, longitude=lon, title=s["name"], address=s["address"])


# ---------------------------------------------------------------- ask the clinic
@router.message(menu("b_ask"), StateFilter("*"))
async def ask_msg(message: Message, state: FSMContext, lang: str) -> None:
    await state.set_state(Ask.text)
    await message.answer(t(lang, "ask_prompt"))


@router.callback_query(F.data == "ask")
async def ask_cb(call: CallbackQuery, state: FSMContext, lang: str) -> None:
    await state.set_state(Ask.text)
    await call.answer()
    await call.message.answer(t(lang, "ask_prompt"))


@router.message(Ask.text, NOT_MENU)
async def ask_text(message: Message, state: FSMContext, bot: Bot, lang: str) -> None:
    text = (message.text or message.caption or "").strip()
    if not text:
        await message.answer(t(lang, "ask_prompt"))
        return
    await state.clear()
    u = message.from_user
    for admin_id in await db.all_admin_ids():
        a_lang = await db.user_lang(admin_id) or "ru"
        try:
            await bot.send_message(admin_id, t(
                a_lang, "adm_question", name=h(u.full_name), username=f" (@{h(u.username)})" if u.username else "",
                plang="🇺🇿 O'zbekcha" if lang == "uz" else "🇷🇺 Русский", text=h(text[:3000])),
                reply_markup=kb([(t(a_lang, "a_reply"), f"a:qa:{u.id}")]))
        except Exception:
            pass
    await message.answer(t(lang, "ask_sent"))


# ---------------------------------------------------------------- services
async def categories_screen(lang: str) -> tuple[str, object]:
    cats = await db.fetchall(
        "SELECT c.id, c.name, c.name_uz, COUNT(s.id) AS n FROM categories c "
        "JOIN services s ON s.category_id = c.id AND s.active = 1 GROUP BY c.id ORDER BY c.sort, c.id"
    )
    buttons = [[(f"{loc(c, 'name', lang)} ({c['n']})", f"cat:{c['id']}")] for c in cats]
    buttons.append([(t(lang, "btn_price"), "price")])
    return t(lang, "cats_title"), kb(*buttons)


@router.message(menu("b_services"), StateFilter("*"))
async def services_msg(message: Message, state: FSMContext, lang: str) -> None:
    await state.clear()
    text, markup = await categories_screen(lang)
    await message.answer(text, reply_markup=markup)


@router.callback_query(F.data == "cats")
async def services_cb(call: CallbackQuery, lang: str) -> None:
    text, markup = await categories_screen(lang)
    await show(call, text, markup)


@router.callback_query(F.data == "price")
async def price_list(call: CallbackQuery, lang: str) -> None:
    cur = (await db.get_settings(lang))["currency"]
    rows = await db.fetchall(
        "SELECT s.name, s.name_uz, s.price, c.id AS cid, c.name AS cat, c.name_uz AS cat_uz FROM services s "
        "LEFT JOIN categories c ON c.id = s.category_id WHERE s.active = 1 ORDER BY c.sort, c.id, s.name"
    )
    lines, last = [t(lang, "price_title")], -1
    for r in rows:
        if r["cid"] != last:
            cat = (r["cat_uz"] if lang == "uz" and r["cat_uz"] else r["cat"]) or t(lang, "other")
            lines.append(f"\n<b>{h(cat)}</b>")
            last = r["cid"]
        lines.append(f"• {h(loc(r, 'name', lang))} — <b>{money(r['price'], cur)}</b>")
    await show(call, "\n".join(lines)[:4000],
               kb([(t(lang, "btn_book_short"), "book")], [(t(lang, "back"), "cats")]))


@router.callback_query(F.data.startswith("cat:"))
async def category(call: CallbackQuery, lang: str) -> None:
    cid = int(call.data.split(":")[1])
    cat = await db.fetchone("SELECT name, name_uz FROM categories WHERE id = ?", cid)
    cur = (await db.get_settings(lang))["currency"]
    svcs = await db.fetchall("SELECT * FROM services WHERE category_id = ? AND active = 1 ORDER BY name", cid)
    if not cat or not svcs:
        await call.answer(t(lang, "empty_section"), show_alert=True)
        return
    buttons = [[(f"{loc(s, 'name', lang)} · {money(s['price'], cur)}", f"svc:{s['id']}")] for s in svcs]
    buttons.append([(t(lang, "all_cats"), "cats")])
    await show(call, t(lang, "cat_title", name=h(loc(cat, "name", lang))), kb(*buttons))


@router.callback_query(F.data.startswith("svc:"))
async def service_card(call: CallbackQuery, lang: str) -> None:
    sid = int(call.data.split(":")[1])
    s = await db.fetchone("SELECT * FROM services WHERE id = ? AND active = 1", sid)
    if not s:
        await call.answer(t(lang, "svc_unavailable"), show_alert=True)
        return
    cur = (await db.get_settings(lang))["currency"]
    doctors = await db.fetchall(
        "SELECT d.name, d.specialty, d.specialty_uz FROM doctors d JOIN doctor_services ds ON ds.doctor_id = d.id "
        "WHERE ds.service_id = ? AND d.active = 1", sid,
    )
    text = t(lang, "svc_card", name=h(loc(s, "name", lang)), desc=h(loc(s, "description", lang)),
             price=money(s["price"], cur), dur=s["duration"])
    if doctors:
        text += t(lang, "svc_doctors") + "\n".join(
            f"• {h(d['name'])} — {h(loc(d, 'specialty', lang))}" for d in doctors)
    rows = []
    if doctors:
        rows.append([(t(lang, "btn_book_svc"), f"bs:{sid}")])
    rows.append([(t(lang, "back"), f"cat:{s['category_id']}" if s["category_id"] else "cats")])
    await show(call, text, kb(*rows))


# ---------------------------------------------------------------- doctors
async def doctors_screen(lang: str) -> tuple[str, object]:
    docs = await db.fetchall("SELECT id, name, specialty, specialty_uz FROM doctors WHERE active = 1 "
                             "ORDER BY specialty, name")
    buttons = [[(f"{loc(d, 'specialty', lang)} · {d['name']}", f"doc:{d['id']}")] for d in docs]
    return t(lang, "docs_title"), kb(*buttons)


@router.message(menu("b_doctors"), StateFilter("*"))
async def doctors_msg(message: Message, state: FSMContext, lang: str) -> None:
    await state.clear()
    text, markup = await doctors_screen(lang)
    await message.answer(text, reply_markup=markup)


@router.callback_query(F.data == "docs")
async def doctors_cb(call: CallbackQuery, lang: str) -> None:
    text, markup = await doctors_screen(lang)
    await show(call, text, markup)


@router.callback_query(F.data.startswith("doc:"))
async def doctor_card(call: CallbackQuery, lang: str) -> None:
    did = int(call.data.split(":")[1])
    d = await db.fetchone("SELECT * FROM doctors WHERE id = ? AND active = 1", did)
    if not d:
        await call.answer(t(lang, "doc_unavailable"), show_alert=True)
        return
    cur = (await db.get_settings(lang))["currency"]
    svcs = await db.fetchall(
        "SELECT s.name, s.name_uz, s.price FROM services s JOIN doctor_services ds ON ds.service_id = s.id "
        "WHERE ds.doctor_id = ? AND s.active = 1", did,
    )
    text = t(lang, "doc_card", name=h(d["name"]), spec=h(loc(d, "specialty", lang)), exp=years(d["experience"], lang),
             days=days_text(d["work_days"], lang), start=d["work_start"], end=d["work_end"])
    if loc(d, "description", lang):
        text += f"\n\n{h(loc(d, 'description', lang))}"
    if svcs:
        text += t(lang, "doc_services") + "\n".join(
            f"• {h(loc(s, 'name', lang))} — {money(s['price'], cur)}" for s in svcs)
    avg, n = await db.doctor_rating(did)
    if n:
        text = text.replace("</i>\n", "</i>" + t(lang, "rating_line", avg=avg, n=n) + "\n", 1)
    rows = []
    if svcs:
        rows.append([(t(lang, "btn_book_doc"), f"bd:{did}")])
    if n:
        rows.append([(t(lang, "btn_reviews", n=n), f"rvl:{did}")])
    rows.append([(t(lang, "all_docs"), "docs")])
    await show(call, text, kb(*rows), photo=d["photo_id"])


@router.callback_query(F.data.startswith("rvl:"))
async def doctor_reviews(call: CallbackQuery, lang: str) -> None:
    did = int(call.data.split(":")[1])
    d = await db.fetchone("SELECT name FROM doctors WHERE id = ?", did)
    avg, n = await db.doctor_rating(did)
    rows = await db.fetchall("SELECT r.rating, r.text, r.created_at, u.patient_name FROM reviews r "
                             "LEFT JOIN users u ON u.user_id = r.user_id WHERE r.doctor_id = ? "
                             "ORDER BY r.id DESC LIMIT 10", did)
    lines = [t(lang, "reviews_title", doc=h(d["name"] if d else ""), avg=avg, n=n)]
    for r in rows:
        first = (r["patient_name"] or "").split(" ")[0]
        lines.append(f"{db.stars(r['rating'])} <b>{h(first)}</b> · {r['created_at'][8:10]}.{r['created_at'][5:7]}\n"
                     f"{h(r['text']) or t(lang, 'no_text')}\n")
    await show(call, "\n".join(lines)[:4000], kb([(t(lang, "btn_book_doc"), f"bd:{did}")], [(t(lang, "back"), f"doc:{did}")]))


# ---------------------------------------------------------------- reviews after a visit
@router.callback_query(F.data.startswith("rv:"))
async def review_rate(call: CallbackQuery, state: FSMContext, bot: Bot, lang: str) -> None:
    _, aid, rating = call.data.split(":")
    aid, rating = int(aid), max(1, min(5, int(rating)))
    a = await db.fetchone("SELECT * FROM appointments WHERE id = ? AND user_id = ?", aid, call.from_user.id)
    if not a or await db.fetchone("SELECT 1 FROM reviews WHERE appointment_id = ?", aid):
        await call.answer(t(lang, "rv_already"), show_alert=True)
        return
    await db.execute("INSERT INTO reviews(appointment_id, user_id, doctor_id, rating, created_at) VALUES (?,?,?,?,?)",
                     aid, call.from_user.id, a["doctor_id"], rating, db.now().isoformat(timespec="seconds"))
    await state.set_state(Review.text)
    await state.update_data(review_aid=aid)
    await show(call, t(lang, "rv_text_ask", stars=db.stars(rating)), kb([(t(lang, "skip"), "rvskip")]))
    if rating <= 3:  # warn the clinic immediately, without waiting for the text
        await notify_review(bot, aid)


async def notify_review(bot: Bot, aid: int) -> None:
    r = await db.fetchone(
        "SELECT r.rating, r.text, a.id, a.patient_name, a.phone, d.name AS doctor FROM reviews r "
        "JOIN appointments a ON a.id = r.appointment_id LEFT JOIN doctors d ON d.id = a.doctor_id "
        "WHERE r.appointment_id = ?", aid)
    if not r:
        return
    for admin_id in await db.all_admin_ids():
        a_lang = await db.user_lang(admin_id) or "ru"
        text = t(a_lang, "adm_review", stars=db.stars(r["rating"]), id=r["id"], doc=h(r["doctor"]),
                 name=h(r["patient_name"]), text=h(r["text"]) or t(a_lang, "no_text"))
        if r["rating"] <= 3:
            text = t(a_lang, "adm_low_rating", phone=h(r["phone"])) + text
        try:
            await bot.send_message(admin_id, text)
        except Exception:
            pass


@router.callback_query(Review.text, F.data == "rvskip")
async def review_skip(call: CallbackQuery, state: FSMContext, bot: Bot, lang: str) -> None:
    data = await state.get_data()
    await state.clear()
    await show(call, t(lang, "rv_thanks"))
    rating = await db.scalar("SELECT rating FROM reviews WHERE appointment_id = ?", data.get("review_aid"))
    if rating and rating > 3:
        await notify_review(bot, data["review_aid"])


@router.message(Review.text, F.text, NOT_MENU)
async def review_text(message: Message, state: FSMContext, bot: Bot, lang: str) -> None:
    data = await state.get_data()
    await state.clear()
    await db.execute("UPDATE reviews SET text = ? WHERE appointment_id = ?", message.text.strip()[:1000],
                     data.get("review_aid"))
    await message.answer(t(lang, "rv_thanks"))
    await notify_review(bot, data.get("review_aid"))


# ---------------------------------------------------------------- info pages
async def pages_kb(lang: str):
    pages = await db.fetchall("SELECT id, title, title_uz FROM info_pages ORDER BY id")
    return pages, kb(*[[(loc(p, "title", lang), f"page:{p['id']}")] for p in pages])


@router.message(menu("b_info"), StateFilter("*"))
async def pages_msg(message: Message, state: FSMContext, lang: str) -> None:
    await state.clear()
    pages, markup = await pages_kb(lang)
    if not pages:
        await message.answer(t(lang, "pages_empty"))
        return
    await message.answer(t(lang, "pages_title"), reply_markup=markup)


@router.callback_query(F.data == "pages")
async def pages_cb(call: CallbackQuery, lang: str) -> None:
    _, markup = await pages_kb(lang)
    await show(call, t(lang, "pages_title"), markup)


@router.callback_query(F.data.startswith("page:"))
async def page(call: CallbackQuery, lang: str) -> None:
    p = await db.fetchone("SELECT * FROM info_pages WHERE id = ?", int(call.data.split(":")[1]))
    if not p:
        await call.answer(t(lang, "page_deleted"), show_alert=True)
        return
    # page text is written by clinic admins and may contain Telegram HTML formatting
    await show(call, f"<b>{h(loc(p, 'title', lang))}</b>\n\n{loc(p, 'text', lang)}",
               kb([(t(lang, "btn_book_short"), "book")], [(t(lang, "back"), "pages")]))


# ================================================================ BOOKING
def book_start_kb(lang: str):
    return kb([(t(lang, "by_service"), "cats")], [(t(lang, "by_doctor"), "docs")], [(t(lang, "by_ai"), "ai")])


# ---------------------------------------------------------------- AI doctor navigator
@router.message(menu("b_ai"), StateFilter("*"))
async def ai_msg(message: Message, state: FSMContext, lang: str) -> None:
    await state.set_state(AiPick.text)
    await message.answer(t(lang, "ai_prompt"))


@router.callback_query(F.data == "ai")
async def ai_cb(call: CallbackQuery, state: FSMContext, lang: str) -> None:
    await state.set_state(AiPick.text)
    await show(call, t(lang, "ai_prompt"))


def short_name(full: str) -> str:
    """Каримов Азиз Рустамович -> Каримов А.Р."""
    parts = full.split()
    return parts[0] + (" " + "".join(p[0] + "." for p in parts[1:3]) if len(parts) > 1 else "")


@router.message(AiPick.text, F.text, NOT_MENU)
async def ai_text(message: Message, bot: Bot, lang: str) -> None:
    rows = await db.fetchall("SELECT * FROM doctors WHERE active = 1 ORDER BY id")
    doctors = []
    for d in rows:
        svcs = await db.fetchall("SELECT s.name FROM services s JOIN doctor_services ds ON ds.service_id = s.id "
                                 "WHERE ds.doctor_id = ? AND s.active = 1", d["id"])
        doctors.append({"id": d["id"], "name": d["name"], "specialty": d["specialty"],
                        "specialty_uz": d["specialty_uz"], "services": [x["name"] for x in svcs]})
    complaint, uid = message.text.strip(), message.from_user.id
    today = db.now().date()
    day = today.isoformat()
    settings = await db.get_settings()
    ai_available = ai.ai_enabled() and settings.get("ai_on") == "1"
    user_limit = int(settings.get("ai_user_limit") or 0)
    limited = False
    sug = ai.cache_get(complaint, lang, doctors, today) if ai_available else None  # repeats are free
    if sug is None:
        use_ai = ai_available and await db.ai_consume(uid, day, user_limit, int(settings.get("ai_total_limit") or 0))
        limited = ai_available and not use_ai
        if use_ai:
            await bot.send_chat_action(message.chat.id, "typing")
        wait = await message.answer(t(lang, "ai_thinking"))
        sug = await ai.suggest(complaint, lang, doctors, use_ai=use_ai)
        if sug.source == "ai":
            ai.cache_put(complaint, lang, doctors, sug)
        elif use_ai:
            await db.ai_refund(uid, day)  # the AI did not answer: don't count it
    else:
        wait = await message.answer(t(lang, "ai_thinking"))
    text = (t(lang, "ai_emergency") if sug.emergency else "") + h(sug.reply)
    buttons = []
    if sug.doctor_ids:
        by_id = {d["id"]: d for d in rows}
        lines = []
        for did in sug.doctor_ids:
            d = by_id[did]
            avg, n = await db.doctor_rating(did)
            lines.append(f"• <b>{h(loc(d, 'specialty', lang))}</b> — {h(d['name'])}" + (f" · ⭐ {avg}" if n else ""))
            buttons.append([(f"📅 {loc(d, 'specialty', lang)} · {short_name(d['name'])}", f"bd:{did}")])
        text += t(lang, "ai_doctors") + "\n".join(lines) + t(lang, "ai_disclaimer")
    if limited:
        text += t(lang, "ai_limit_note")
    elif ai_available:
        text += t(lang, "ai_left", n=max(user_limit - await db.ai_used(day, uid), 0))
    buttons.append([(t(lang, "ai_again"), "ai"), (t(lang, "b_doctors"), "docs")])
    try:
        await wait.edit_text(text, reply_markup=kb(*buttons))
    except Exception:
        await message.answer(text, reply_markup=kb(*buttons))


@router.message(menu("b_book"), StateFilter("*"))
async def book_msg(message: Message, state: FSMContext, lang: str) -> None:
    await state.clear()
    await message.answer(t(lang, "book_start"), reply_markup=book_start_kb(lang))


@router.callback_query(F.data == "book")
async def book_cb(call: CallbackQuery, state: FSMContext, lang: str) -> None:
    await state.clear()
    await show(call, t(lang, "book_start"), book_start_kb(lang))


@router.callback_query(F.data.startswith("bs:"))
async def book_service(call: CallbackQuery, state: FSMContext, lang: str) -> None:
    """Service chosen -> choose doctor (skip if only one)."""
    await state.update_data(resched=None)
    sid = int(call.data.split(":")[1])
    doctors = await db.fetchall(
        "SELECT d.* FROM doctors d JOIN doctor_services ds ON ds.doctor_id = d.id "
        "WHERE ds.service_id = ? AND d.active = 1 ORDER BY d.name", sid,
    )
    if not doctors:
        await call.answer(t(lang, "no_doctors"), show_alert=True)
        return
    if len(doctors) == 1:
        await dates_screen(call, sid, doctors[0]["id"], lang)
        return
    rows = [[(f"{d['name']} ({loc(d, 'specialty', lang)})", f"bk:{sid}:{d['id']}")] for d in doctors]
    rows.append([(t(lang, "back"), f"svc:{sid}")])
    await show(call, t(lang, "choose_doctor"), kb(*rows))


@router.callback_query(F.data.startswith("bd:"))
async def book_doctor(call: CallbackQuery, state: FSMContext, lang: str) -> None:
    """Doctor chosen -> choose service (skip if only one)."""
    await state.update_data(resched=None)
    did = int(call.data.split(":")[1])
    cur = (await db.get_settings(lang))["currency"]
    svcs = await db.fetchall(
        "SELECT s.* FROM services s JOIN doctor_services ds ON ds.service_id = s.id "
        "WHERE ds.doctor_id = ? AND s.active = 1 ORDER BY s.name", did,
    )
    if not svcs:
        await call.answer(t(lang, "no_services"), show_alert=True)
        return
    if len(svcs) == 1:
        await dates_screen(call, svcs[0]["id"], did, lang)
        return
    rows = [[(f"{loc(s, 'name', lang)} · {money(s['price'], cur)}", f"bk:{s['id']}:{did}")] for s in svcs]
    rows.append([(t(lang, "back"), f"doc:{did}")])
    await show(call, t(lang, "choose_service"), kb(*rows))


@router.callback_query(F.data.startswith("bk:"))
async def book_dates(call: CallbackQuery, state: FSMContext, lang: str) -> None:
    _, sid, did = call.data.split(":")
    resched = (await state.get_data()).get("resched")
    await dates_screen(call, int(sid), int(did), lang, t(lang, "resched_title", id=resched) if resched else "")


async def dates_screen(call: CallbackQuery, sid: int, did: int, lang: str, header: str = "") -> None:
    doctor = await db.fetchone("SELECT * FROM doctors WHERE id = ?", did)
    service = await db.fetchone("SELECT * FROM services WHERE id = ?", sid)
    if not doctor or not service:
        await call.answer(t(lang, "unavailable"), show_alert=True)
        return
    today = db.now()
    buttons = []
    for i in range(BOOKING_DAYS):
        day = today + timedelta(days=i)
        n = len(await db.free_slots(doctor, day.strftime("%Y-%m-%d"), service["duration"], SLOT_MINUTES))
        if n:
            label = t(lang, "today") if i == 0 else t(lang, "tomorrow") if i == 1 else short_date(day, lang)
            buttons.append((f"{label} · {n}", f"bt:{sid}:{did}:{day:%Y%m%d}"))
    rows = grid(buttons, 3)
    rows.append([(t(lang, "back"), "my" if header else f"svc:{sid}")])
    text = header + (f"👨‍⚕️ {h(doctor['name'])}\n🩺 {h(loc(service, 'name', lang))}\n\n"
            + t(lang, "choose_date" if buttons else "no_dates"))
    await show(call, text, kb(*rows))


@router.callback_query(F.data.startswith("bt:"))
async def book_times(call: CallbackQuery, lang: str) -> None:
    _, sid, did, ymd = call.data.split(":")
    date = f"{ymd[:4]}-{ymd[4:6]}-{ymd[6:]}"
    doctor = await db.fetchone("SELECT * FROM doctors WHERE id = ?", int(did))
    service = await db.fetchone("SELECT * FROM services WHERE id = ?", int(sid))
    if not doctor or not service:
        await call.answer(t(lang, "unavailable"), show_alert=True)
        return
    slots = await db.free_slots(doctor, date, service["duration"], SLOT_MINUTES)
    rows = grid([(x, f"bx:{sid}:{did}:{ymd}:{x.replace(':', '')}") for x in slots], 4)
    rows.append([(t(lang, "other_date"), f"bk:{sid}:{did}")])
    await show(call, f"👨‍⚕️ {h(doctor['name'])}\n🩺 {h(loc(service, 'name', lang))}\n📆 {human_date(date, lang)}\n\n"
                     + t(lang, "choose_time"), kb(*rows))


@router.callback_query(F.data.startswith("bx:"))
async def book_time_chosen(call: CallbackQuery, state: FSMContext, bot: Bot, lang: str) -> None:
    _, sid, did, ymd, hm = call.data.split(":")
    date, time = f"{ymd[:4]}-{ymd[4:6]}-{ymd[6:]}", f"{hm[:2]}:{hm[2:]}"
    resched = (await state.get_data()).get("resched")
    if resched:
        await reschedule(call, state, bot, lang, resched, date, time)
        return
    await state.update_data(sid=int(sid), did=int(did), date=date, time=time, comment="")
    user = await db.fetchone("SELECT patient_name, phone FROM users WHERE user_id = ?", call.from_user.id)
    if user and user["patient_name"] and user["phone"]:
        await state.update_data(name=user["patient_name"], phone=user["phone"])
        await show(call, t(lang, "use_saved", name=h(user["patient_name"]), phone=h(user["phone"])),
                   kb([(t(lang, "yes_correct"), "bq:saved")], [(t(lang, "other_data"), "bq:new")]))
        return
    await state.set_state(Booking.name)
    await show(call, t(lang, "ask_name"))


@router.callback_query(F.data == "bq:new")
async def book_new_data(call: CallbackQuery, state: FSMContext, lang: str) -> None:
    await state.set_state(Booking.name)
    await show(call, t(lang, "ask_name"))


@router.callback_query(F.data == "bq:saved")
async def book_saved_data(call: CallbackQuery, state: FSMContext, lang: str) -> None:
    await call.answer()
    await ask_comment(call.message, state, lang)


@router.message(Booking.name, F.text, NOT_MENU)
async def book_name(message: Message, state: FSMContext, lang: str) -> None:
    name = message.text.strip()
    if len(name) < 2 or len(name) > 80:
        await message.answer(t(lang, "bad_name"))
        return
    await state.update_data(name=name)
    await state.set_state(Booking.phone)
    await message.answer(
        t(lang, "ask_phone"),
        reply_markup=ReplyKeyboardMarkup(
            keyboard=[[KeyboardButton(text=t(lang, "send_phone"), request_contact=True)]],
            resize_keyboard=True, one_time_keyboard=True,
        ),
    )


@router.message(Booking.phone, F.contact | (F.text & NOT_MENU))
async def book_phone(message: Message, state: FSMContext, lang: str) -> None:
    phone = message.contact.phone_number if message.contact else message.text.strip()
    digits = re.sub(r"\D", "", phone)
    if not 9 <= len(digits) <= 15:
        await message.answer(t(lang, "bad_phone"))
        return
    phone = "+" + digits if not phone.startswith("+") and len(digits) > 9 else phone
    await state.update_data(phone=phone)
    await message.answer(t(lang, "thanks"), reply_markup=main_menu(lang, await db.is_admin(message.from_user.id)))
    await ask_comment(message, state, lang)


async def ask_comment(message: Message, state: FSMContext, lang: str) -> None:
    await state.set_state(Booking.comment)
    await message.answer(t(lang, "ask_comment"), reply_markup=kb([(t(lang, "skip"), "bq:skip")]))


@router.callback_query(Booking.comment, F.data == "bq:skip")
async def book_skip_comment(call: CallbackQuery, state: FSMContext, lang: str) -> None:
    await call.answer()
    await call.message.edit_reply_markup(reply_markup=None)
    await book_summary(call.message, state, lang)


@router.message(Booking.comment, F.text, NOT_MENU)
async def book_comment(message: Message, state: FSMContext, lang: str) -> None:
    await state.update_data(comment=message.text.strip()[:500])
    await book_summary(message, state, lang)


async def book_summary(message: Message, state: FSMContext, lang: str) -> None:
    data = await state.get_data()
    d = await db.fetchone("SELECT name, specialty, specialty_uz FROM doctors WHERE id = ?", data["did"])
    s = await db.fetchone("SELECT name, name_uz, price FROM services WHERE id = ?", data["sid"])
    cur = (await db.get_settings(lang))["currency"]
    await state.set_state(Booking.confirm)
    text = (
        t(lang, "summary")
        + f"🩺 {h(loc(s, 'name', lang))}\n👨‍⚕️ {h(d['name'])} ({h(loc(d, 'specialty', lang))})\n"
        f"📆 {human_date(data['date'], lang)}, <b>{data['time']}</b>\n💰 {money(s['price'], cur)}\n\n"
        f"👤 {h(data['name'])}\n📞 {h(data['phone'])}"
    )
    if data.get("comment"):
        text += f"\n💬 {h(data['comment'])}"
    await message.answer(text, reply_markup=kb([(t(lang, "btn_confirm"), "bc:ok")], [(t(lang, "btn_abort"), "bc:no")]))


@router.callback_query(Booking.confirm, F.data == "bc:no")
async def book_abort(call: CallbackQuery, state: FSMContext, lang: str) -> None:
    await state.clear()
    await show(call, t(lang, "aborted"), book_start_kb(lang))


@router.callback_query(Booking.confirm, F.data == "bc:ok")
async def book_confirm(call: CallbackQuery, state: FSMContext, bot: Bot, lang: str) -> None:
    data = await state.get_data()
    doctor = await db.fetchone("SELECT * FROM doctors WHERE id = ?", data["did"])
    service = await db.fetchone("SELECT * FROM services WHERE id = ?", data["sid"])
    slots = await db.free_slots(doctor, data["date"], service["duration"], SLOT_MINUTES)
    if data["time"] not in slots:
        await state.clear()
        await show(call, t(lang, "slot_taken"),
                   kb([(t(lang, "btn_other_time"), f"bk:{service['id']}:{doctor['id']}")]))
        return
    aid = await db.execute(
        "INSERT INTO appointments(user_id, doctor_id, service_id, date, time, duration, price, "
        "patient_name, phone, comment, status, created_at) VALUES (?,?,?,?,?,?,?,?,?,?, 'new', ?)",
        call.from_user.id, doctor["id"], service["id"], data["date"], data["time"], service["duration"],
        service["price"], data["name"], data["phone"], data.get("comment", ""),
        db.now().isoformat(timespec="seconds"),
    )
    await db.save_patient(call.from_user.id, data["name"], data["phone"])
    await state.clear()
    s = await db.get_settings(lang)
    await show(call, t(lang, "booked", id=aid, svc=h(loc(service, "name", lang)), doc=h(doctor["name"]),
                       date=human_date(data["date"], lang), time=data["time"], address=h(s["address"])),
               kb([(t(lang, "b_my"), "my")]))
    # notify clinic admins, each in their own language
    from handlers.admin import appointment_card  # local import to avoid cycle
    recipients = await db.all_admin_ids()
    if DEMO_MODE:  # on a demo, show the visitor what the clinic's administrator receives
        recipients.add(call.from_user.id)
    for admin_id in recipients:
        a_lang = await db.user_lang(admin_id) or "ru"
        header = t(a_lang, "adm_new_booking")
        if DEMO_MODE and admin_id == call.from_user.id:
            header = t(a_lang, "demo_admin_view") + header
        text, markup = await appointment_card(aid, a_lang, header=header)
        try:
            await bot.send_message(admin_id, text, reply_markup=markup)
        except Exception:
            pass


# ---------------------------------------------------------------- my appointments
async def my_screen(user_id: int, lang: str) -> tuple[str, object]:
    today = db.now().strftime("%Y-%m-%d")
    rows = await db.fetchall(
        "SELECT a.*, d.name AS doctor, s.name AS service, s.name_uz AS service_uz FROM appointments a "
        "LEFT JOIN doctors d ON d.id = a.doctor_id LEFT JOIN services s ON s.id = a.service_id "
        "WHERE a.user_id = ? AND a.date >= ? AND a.status IN ('new','confirmed') ORDER BY a.date, a.time",
        user_id, today,
    )
    if not rows:
        return t(lang, "no_upcoming"), kb([(t(lang, "b_book"), "book")], [(t(lang, "btn_history"), "hist")])
    lines, buttons = [t(lang, "my_title")], []
    for r in rows:
        lines.append(f"<b>#{r['id']}</b> · {human_date(r['date'], lang)}, <b>{r['time']}</b>\n"
                     f"🩺 {h(loc(r, 'service', lang))}\n👨‍⚕️ {h(r['doctor'])}\n{status(lang, r['status'])}\n")
        buttons.append([(t(lang, "btn_move_n", id=r["id"]), f"mv:{r['id']}"),
                        (t(lang, "btn_cancel_n", id=r["id"]), f"myc:{r['id']}")])
    buttons.append([(t(lang, "btn_new_booking"), "book")])
    buttons.append([(t(lang, "btn_history"), "hist")])
    return "\n".join(lines), kb(*buttons)


@router.message(menu("b_my"), StateFilter("*"))
async def my_msg(message: Message, state: FSMContext, lang: str) -> None:
    await state.clear()
    text, markup = await my_screen(message.from_user.id, lang)
    await message.answer(text, reply_markup=markup)


@router.callback_query(F.data == "my")
async def my_cb(call: CallbackQuery, lang: str) -> None:
    text, markup = await my_screen(call.from_user.id, lang)
    await show(call, text, markup)


@router.callback_query(F.data == "hist")
async def history(call: CallbackQuery, lang: str) -> None:
    rows = await db.fetchall(
        "SELECT a.*, d.name AS doctor, s.name AS service, s.name_uz AS service_uz, r.rating FROM appointments a "
        "LEFT JOIN doctors d ON d.id = a.doctor_id LEFT JOIN services s ON s.id = a.service_id "
        "LEFT JOIN reviews r ON r.appointment_id = a.id WHERE a.user_id = ? "
        "AND (a.date < ? OR a.status IN ('done', 'noshow', 'cancelled')) ORDER BY a.date DESC, a.time DESC LIMIT 15",
        call.from_user.id, db.now().strftime("%Y-%m-%d"),
    )
    if not rows:
        await show(call, t(lang, "history_empty"), kb([(t(lang, "back"), "my")]))
        return
    lines = [t(lang, "history_title")]
    for r in rows:
        line = (f"{human_date(r['date'], lang)}, {r['time']} · {status(lang, r['status'])}\n"
                f"🩺 {h(loc(r, 'service', lang))} · 👨‍⚕️ {h(r['doctor'])}")
        if r["rating"]:
            line += f"\n{db.stars(r['rating'])}"
        lines.append(line + "\n")
    await show(call, "\n".join(lines)[:4000], kb([(t(lang, "btn_new_booking"), "book")], [(t(lang, "back"), "my")]))


@router.callback_query(F.data.startswith("mv:"))
async def move_start(call: CallbackQuery, state: FSMContext, lang: str) -> None:
    aid = int(call.data.split(":")[1])
    r = await db.fetchone("SELECT * FROM appointments WHERE id = ? AND user_id = ? AND status IN ('new','confirmed')",
                          aid, call.from_user.id)
    if not r:
        await call.answer(t(lang, "not_found"), show_alert=True)
        return
    await state.clear()
    await state.update_data(resched=aid)
    await dates_screen(call, r["service_id"], r["doctor_id"], lang, t(lang, "resched_title", id=aid))


async def reschedule(call: CallbackQuery, state: FSMContext, bot: Bot, lang: str, aid: int, date: str,
                     time: str) -> None:
    await state.clear()
    r = await db.fetchone("SELECT * FROM appointments WHERE id = ? AND user_id = ? AND status IN ('new','confirmed')",
                          aid, call.from_user.id)
    doctor = await db.fetchone("SELECT * FROM doctors WHERE id = ?", r["doctor_id"]) if r else None
    if not r or not doctor:
        await call.answer(t(lang, "not_found"), show_alert=True)
        return
    if time not in await db.free_slots(doctor, date, r["duration"], SLOT_MINUTES):
        await show(call, t(lang, "slot_taken"), kb([(t(lang, "btn_other_time"), f"mv:{aid}")]))
        return
    await db.execute("UPDATE appointments SET date = ?, time = ?, status = 'new', reminded = 0, created_at = ? "
                     "WHERE id = ?", date, time, db.now().isoformat(timespec="seconds"), aid)
    await show(call, t(lang, "rescheduled", id=aid, date=human_date(date, lang), time=time), kb([(t(lang, "b_my"), "my")]))
    await notify_admins(bot, "adm_rescheduled", id=aid, old=f"{dm(r['date'])} {r['time']}", new=f"{dm(date)} {time}",
                        name=h(r["patient_name"]))


@router.callback_query(F.data.startswith("myc:"))
async def my_cancel_ask(call: CallbackQuery, lang: str) -> None:
    aid = int(call.data.split(":")[1])
    await show(call, t(lang, "cancel_ask", id=aid),
               kb([(t(lang, "yes_cancel"), f"myc2:{aid}"), (t(lang, "no"), "my")]))


@router.callback_query(F.data.startswith("myc2:"))
async def my_cancel(call: CallbackQuery, bot: Bot, lang: str) -> None:
    aid = int(call.data.split(":")[1])
    r = await db.fetchone("SELECT * FROM appointments WHERE id = ? AND user_id = ?", aid, call.from_user.id)
    if not r or r["status"] not in ("new", "confirmed"):
        await call.answer(t(lang, "not_found"), show_alert=True)
        return
    await db.execute("UPDATE appointments SET status = 'cancelled' WHERE id = ?", aid)
    await call.answer(t(lang, "cancelled_ok"))
    text, markup = await my_screen(call.from_user.id, lang)
    await show(call, t(lang, "cancelled_prefix") + text, markup)
    await notify_admins(bot, "adm_patient_cancelled", id=aid, date=dm(r["date"]), time=r["time"],
                        name=h(r["patient_name"]))


@router.callback_query(F.data.startswith("rm:"))
async def reminder_answer(call: CallbackQuery, bot: Bot, lang: str) -> None:
    """Patient's answer to a reminder: rm:ok:<id> / rm:no:<id>."""
    _, answer, aid = call.data.split(":")
    r = await db.fetchone("SELECT * FROM appointments WHERE id = ? AND user_id = ?", int(aid), call.from_user.id)
    if not r or r["status"] not in ("new", "confirmed"):
        await call.answer(t(lang, "not_actual"), show_alert=True)
        return
    if answer == "ok":
        await db.execute("UPDATE appointments SET status = 'confirmed' WHERE id = ?", r["id"])
        await show(call, t(lang, "rm_ok", date=human_date(r["date"], lang), time=r["time"]))
        await notify_admins(bot, "adm_rm_ok", id=r["id"], date=dm(r["date"]), time=r["time"])
    else:
        await db.execute("UPDATE appointments SET status = 'cancelled' WHERE id = ?", r["id"])
        await show(call, t(lang, "rm_no"), kb([(t(lang, "btn_book_again"), "book")]))
        await notify_admins(bot, "adm_rm_no", id=r["id"], date=dm(r["date"]), time=r["time"])


@router.message(StateFilter(None))
async def fallback(message: Message, lang: str) -> None:
    await message.answer(t(lang, "fallback"), reply_markup=main_menu(lang, await db.is_admin(message.from_user.id)))
