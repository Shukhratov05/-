"""Client side: language choice, catalog of services, doctors, clinic info and online booking."""
from __future__ import annotations

import re
from datetime import timedelta

from aiogram import Bot, F, Router
from aiogram.filters import Command, CommandStart, StateFilter
from aiogram.fsm.context import FSMContext
from aiogram.fsm.state import State, StatesGroup
from aiogram.types import CallbackQuery, KeyboardButton, Message, ReplyKeyboardMarkup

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


class Booking(StatesGroup):
    name = State()
    phone = State()
    comment = State()
    confirm = State()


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


@router.message(menu("b_contacts"), StateFilter("*"))
async def contacts(message: Message, state: FSMContext, lang: str) -> None:
    await state.clear()
    await message.answer(await contacts_text(lang), reply_markup=kb([(t(lang, "b_book"), "book")]))


@router.callback_query(F.data == "contacts")
async def contacts_cb(call: CallbackQuery, lang: str) -> None:
    await show(call, await contacts_text(lang), kb([(t(lang, "b_book"), "book")]))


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
    rows = []
    if svcs:
        rows.append([(t(lang, "btn_book_doc"), f"bd:{did}")])
    rows.append([(t(lang, "all_docs"), "docs")])
    await show(call, text, kb(*rows), photo=d["photo_id"])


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
    return kb([(t(lang, "by_service"), "cats")], [(t(lang, "by_doctor"), "docs")])


@router.message(menu("b_book"), StateFilter("*"))
async def book_msg(message: Message, state: FSMContext, lang: str) -> None:
    await state.clear()
    await message.answer(t(lang, "book_start"), reply_markup=book_start_kb(lang))


@router.callback_query(F.data == "book")
async def book_cb(call: CallbackQuery, state: FSMContext, lang: str) -> None:
    await state.clear()
    await show(call, t(lang, "book_start"), book_start_kb(lang))


@router.callback_query(F.data.startswith("bs:"))
async def book_service(call: CallbackQuery, lang: str) -> None:
    """Service chosen -> choose doctor (skip if only one)."""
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
async def book_doctor(call: CallbackQuery, lang: str) -> None:
    """Doctor chosen -> choose service (skip if only one)."""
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
async def book_dates(call: CallbackQuery, lang: str) -> None:
    _, sid, did = call.data.split(":")
    await dates_screen(call, int(sid), int(did), lang)


async def dates_screen(call: CallbackQuery, sid: int, did: int, lang: str) -> None:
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
    rows.append([(t(lang, "back"), f"svc:{sid}")])
    text = (f"👨‍⚕️ {h(doctor['name'])}\n🩺 {h(loc(service, 'name', lang))}\n\n"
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
async def book_time_chosen(call: CallbackQuery, state: FSMContext, lang: str) -> None:
    _, sid, did, ymd, hm = call.data.split(":")
    await state.update_data(sid=int(sid), did=int(did), date=f"{ymd[:4]}-{ymd[4:6]}-{ymd[6:]}",
                            time=f"{hm[:2]}:{hm[2:]}", comment="")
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
        return t(lang, "no_upcoming"), kb([(t(lang, "b_book"), "book")])
    lines, buttons = [t(lang, "my_title")], []
    for r in rows:
        lines.append(f"<b>#{r['id']}</b> · {human_date(r['date'], lang)}, <b>{r['time']}</b>\n"
                     f"🩺 {h(loc(r, 'service', lang))}\n👨‍⚕️ {h(r['doctor'])}\n{status(lang, r['status'])}\n")
        buttons.append([(t(lang, "btn_cancel_n", id=r["id"]), f"myc:{r['id']}")])
    buttons.append([(t(lang, "btn_new_booking"), "book")])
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
    await notify_admins(bot, "adm_patient_cancelled", id=aid, date=r["date"], time=r["time"],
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
        await notify_admins(bot, "adm_rm_ok", id=r["id"], date=r["date"], time=r["time"])
    else:
        await db.execute("UPDATE appointments SET status = 'cancelled' WHERE id = ?", r["id"])
        await show(call, t(lang, "rm_no"), kb([(t(lang, "btn_book_again"), "book")]))
        await notify_admins(bot, "adm_rm_no", id=r["id"], date=r["date"], time=r["time"])


@router.message(StateFilter(None))
async def fallback(message: Message, lang: str) -> None:
    await message.answer(t(lang, "fallback"), reply_markup=main_menu(lang, await db.is_admin(message.from_user.id)))
