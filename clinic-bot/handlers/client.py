"""Client side: catalog of services, doctors, clinic info and online booking."""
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
from utils import (
    B_ABOUT, B_BOOK, B_CONTACTS, B_DOCTORS, B_INFO, B_MY, B_SERVICES, MENU_BUTTONS, STATUS,
    days_text, grid, h, human_date, kb, main_menu, money, short_date, show, years,
)

router = Router(name="client")


class Booking(StatesGroup):
    name = State()
    phone = State()
    comment = State()
    confirm = State()


# ---------------------------------------------------------------- start & menu
@router.message(CommandStart())
async def cmd_start(message: Message, state: FSMContext) -> None:
    await state.clear()
    u = message.from_user
    await db.upsert_user(u.id, u.full_name, u.username)
    s = await db.get_settings()
    admin = await db.is_admin(u.id)
    text = f"<b>{h(s['name'])}</b>\n\n{h(s['welcome'])}\n\nВыберите нужный раздел в меню ниже 👇"
    if admin:
        text += "\n\n<i>Вы администратор — управление ботом в разделе «⚙️ Админ-панель».</i>"
    await message.answer(text, reply_markup=main_menu(admin))


@router.message(Command("cancel"))
async def cmd_cancel(message: Message, state: FSMContext) -> None:
    await state.clear()
    await message.answer("Действие отменено.", reply_markup=main_menu(await db.is_admin(message.from_user.id)))


@router.message(Command("help"))
async def cmd_help(message: Message) -> None:
    await message.answer(
        "ℹ️ <b>Как пользоваться ботом</b>\n\n"
        "• <b>Услуги и цены</b> — прайс-лист по направлениям\n"
        "• <b>Врачи</b> — специалисты, опыт и график\n"
        "• <b>Записаться</b> — выберите услугу или врача, дату и время\n"
        "• <b>Мои записи</b> — просмотр и отмена записей\n\n"
        "Команды: /start — главное меню, /cancel — отменить действие"
    )


# ---------------------------------------------------------------- about & contacts
@router.message(F.text == B_ABOUT, StateFilter("*"))
async def about(message: Message, state: FSMContext) -> None:
    await state.clear()
    s = await db.get_settings()
    docs = await db.scalar("SELECT COUNT(*) FROM doctors WHERE active = 1")
    svcs = await db.scalar("SELECT COUNT(*) FROM services WHERE active = 1")
    await message.answer(
        f"🏥 <b>{h(s['name'])}</b>\n\n{h(s['about'])}\n\n"
        f"👨‍⚕️ Врачей: <b>{docs}</b>   🩺 Услуг: <b>{svcs}</b>\n"
        f"🕘 {h(s['work_hours'])}",
        reply_markup=kb([("📅 Записаться на приём", "book")], [("📍 Контакты и адрес", "contacts")]),
    )


async def contacts_text() -> str:
    s = await db.get_settings()
    lines = [f"📍 <b>Контакты</b>\n", f"🏠 Адрес: {h(s['address'])}", f"📞 Телефон: {h(s['phone'])}",
             f"🕘 Режим работы: {h(s['work_hours'])}"]
    if s.get("website"):
        lines.append(f"🌐 Сайт: {h(s['website'])}")
    if s.get("instagram"):
        lines.append(f"📸 Instagram: {h(s['instagram'])}")
    return "\n".join(lines)


@router.message(F.text == B_CONTACTS, StateFilter("*"))
async def contacts(message: Message, state: FSMContext) -> None:
    await state.clear()
    await message.answer(await contacts_text(), reply_markup=kb([("📅 Записаться на приём", "book")]))


@router.callback_query(F.data == "contacts")
async def contacts_cb(call: CallbackQuery) -> None:
    await show(call, await contacts_text(), kb([("📅 Записаться на приём", "book")]))


# ---------------------------------------------------------------- services
async def categories_screen() -> tuple[str, object]:
    cats = await db.fetchall(
        "SELECT c.id, c.name, COUNT(s.id) AS n FROM categories c "
        "JOIN services s ON s.category_id = c.id AND s.active = 1 GROUP BY c.id ORDER BY c.sort, c.id"
    )
    buttons = [[(f"{c['name']} ({c['n']})", f"cat:{c['id']}")] for c in cats]
    buttons.append([("🔎 Весь прайс-лист", "price")])
    return "🩺 <b>Услуги и цены</b>\n\nВыберите направление:", kb(*buttons)


@router.message(F.text == B_SERVICES, StateFilter("*"))
async def services_msg(message: Message, state: FSMContext) -> None:
    await state.clear()
    text, markup = await categories_screen()
    await message.answer(text, reply_markup=markup)


@router.callback_query(F.data == "cats")
async def services_cb(call: CallbackQuery) -> None:
    text, markup = await categories_screen()
    await show(call, text, markup)


@router.callback_query(F.data == "price")
async def price_list(call: CallbackQuery) -> None:
    cur = (await db.get_settings())["currency"]
    rows = await db.fetchall(
        "SELECT s.name, s.price, c.name AS cat FROM services s LEFT JOIN categories c ON c.id = s.category_id "
        "WHERE s.active = 1 ORDER BY c.sort, c.id, s.name"
    )
    lines, last = ["📋 <b>Прайс-лист</b>"], None
    for r in rows:
        if r["cat"] != last:
            lines.append(f"\n<b>{h(r['cat'] or 'Другое')}</b>")
            last = r["cat"]
        lines.append(f"• {h(r['name'])} — <b>{money(r['price'], cur)}</b>")
    await show(call, "\n".join(lines)[:4000], kb([("📅 Записаться", "book")], [("⬅️ Назад", "cats")]))


@router.callback_query(F.data.startswith("cat:"))
async def category(call: CallbackQuery) -> None:
    cid = int(call.data.split(":")[1])
    cat = await db.fetchone("SELECT name FROM categories WHERE id = ?", cid)
    cur = (await db.get_settings())["currency"]
    svcs = await db.fetchall("SELECT * FROM services WHERE category_id = ? AND active = 1 ORDER BY name", cid)
    if not cat or not svcs:
        await call.answer("Раздел пуст", show_alert=True)
        return
    buttons = [[(f"{s['name']} · {money(s['price'], cur)}", f"svc:{s['id']}")] for s in svcs]
    buttons.append([("⬅️ Все направления", "cats")])
    await show(call, f"🩺 <b>{h(cat['name'])}</b>\n\nВыберите услугу, чтобы увидеть подробности и записаться:",
               kb(*buttons))


@router.callback_query(F.data.startswith("svc:"))
async def service_card(call: CallbackQuery) -> None:
    sid = int(call.data.split(":")[1])
    s = await db.fetchone("SELECT * FROM services WHERE id = ? AND active = 1", sid)
    if not s:
        await call.answer("Услуга недоступна", show_alert=True)
        return
    cur = (await db.get_settings())["currency"]
    doctors = await db.fetchall(
        "SELECT d.name, d.specialty FROM doctors d JOIN doctor_services ds ON ds.doctor_id = d.id "
        "WHERE ds.service_id = ? AND d.active = 1", sid,
    )
    text = (f"🩺 <b>{h(s['name'])}</b>\n\n{h(s['description'])}\n\n"
            f"💰 Стоимость: <b>{money(s['price'], cur)}</b>\n⏱ Длительность: ~{s['duration']} мин")
    if doctors:
        text += "\n\n👨‍⚕️ <b>Выполняют:</b>\n" + "\n".join(f"• {h(d['name'])} — {h(d['specialty'])}" for d in doctors)
    rows = []
    if doctors:
        rows.append([("📅 Записаться на эту услугу", f"bs:{sid}")])
    rows.append([("⬅️ Назад", f"cat:{s['category_id']}" if s["category_id"] else "cats")])
    await show(call, text, kb(*rows))


# ---------------------------------------------------------------- doctors
async def doctors_screen() -> tuple[str, object]:
    docs = await db.fetchall("SELECT id, name, specialty FROM doctors WHERE active = 1 ORDER BY specialty, name")
    buttons = [[(f"{d['specialty']} · {d['name']}", f"doc:{d['id']}")] for d in docs]
    return "👨‍⚕️ <b>Наши врачи</b>\n\nВыберите специалиста:", kb(*buttons)


@router.message(F.text == B_DOCTORS, StateFilter("*"))
async def doctors_msg(message: Message, state: FSMContext) -> None:
    await state.clear()
    text, markup = await doctors_screen()
    await message.answer(text, reply_markup=markup)


@router.callback_query(F.data == "docs")
async def doctors_cb(call: CallbackQuery) -> None:
    text, markup = await doctors_screen()
    await show(call, text, markup)


@router.callback_query(F.data.startswith("doc:"))
async def doctor_card(call: CallbackQuery) -> None:
    did = int(call.data.split(":")[1])
    d = await db.fetchone("SELECT * FROM doctors WHERE id = ? AND active = 1", did)
    if not d:
        await call.answer("Врач недоступен", show_alert=True)
        return
    cur = (await db.get_settings())["currency"]
    svcs = await db.fetchall(
        "SELECT s.name, s.price FROM services s JOIN doctor_services ds ON ds.service_id = s.id "
        "WHERE ds.doctor_id = ? AND s.active = 1", did,
    )
    text = (f"👨‍⚕️ <b>{h(d['name'])}</b>\n<i>{h(d['specialty'])}</i>\n\n"
            f"🎓 Стаж: {years(d['experience'])}\n"
            f"🗓 Приём: {days_text(d['work_days'])}, {d['work_start']}–{d['work_end']}")
    if d["description"]:
        text += f"\n\n{h(d['description'])}"
    if svcs:
        text += "\n\n💰 <b>Услуги и цены:</b>\n" + "\n".join(f"• {h(s['name'])} — {money(s['price'], cur)}" for s in svcs)
    rows = []
    if svcs:
        rows.append([("📅 Записаться к врачу", f"bd:{did}")])
    rows.append([("⬅️ Все врачи", "docs")])
    await show(call, text, kb(*rows), photo=d["photo_id"])


# ---------------------------------------------------------------- info pages
@router.message(F.text == B_INFO, StateFilter("*"))
async def pages_msg(message: Message, state: FSMContext) -> None:
    await state.clear()
    pages = await db.fetchall("SELECT id, title FROM info_pages ORDER BY id")
    if not pages:
        await message.answer("Пока здесь пусто 🙂")
        return
    await message.answer("🎁 <b>Акции и полезная информация</b>",
                         reply_markup=kb(*[[(p["title"], f"page:{p['id']}")] for p in pages]))


@router.callback_query(F.data == "pages")
async def pages_cb(call: CallbackQuery) -> None:
    pages = await db.fetchall("SELECT id, title FROM info_pages ORDER BY id")
    await show(call, "🎁 <b>Акции и полезная информация</b>",
               kb(*[[(p["title"], f"page:{p['id']}")] for p in pages]))


@router.callback_query(F.data.startswith("page:"))
async def page(call: CallbackQuery) -> None:
    p = await db.fetchone("SELECT * FROM info_pages WHERE id = ?", int(call.data.split(":")[1]))
    if not p:
        await call.answer("Страница удалена", show_alert=True)
        return
    # page text is written by clinic admins and may contain Telegram HTML formatting
    await show(call, f"<b>{h(p['title'])}</b>\n\n{p['text']}",
               kb([("📅 Записаться", "book")], [("⬅️ Назад", "pages")]))


# ================================================================ BOOKING
@router.message(F.text == B_BOOK, StateFilter("*"))
async def book_msg(message: Message, state: FSMContext) -> None:
    await state.clear()
    await message.answer("📅 <b>Запись на приём</b>\n\nКак удобнее выбрать?", reply_markup=book_start_kb())


def book_start_kb():
    return kb([("🩺 По услуге", "cats")], [("👨‍⚕️ По врачу", "docs")])


@router.callback_query(F.data == "book")
async def book_cb(call: CallbackQuery, state: FSMContext) -> None:
    await state.clear()
    await show(call, "📅 <b>Запись на приём</b>\n\nКак удобнее выбрать?", book_start_kb())


@router.callback_query(F.data.startswith("bs:"))
async def book_service(call: CallbackQuery) -> None:
    """Service chosen -> choose doctor (skip if only one)."""
    sid = int(call.data.split(":")[1])
    doctors = await db.fetchall(
        "SELECT d.* FROM doctors d JOIN doctor_services ds ON ds.doctor_id = d.id "
        "WHERE ds.service_id = ? AND d.active = 1 ORDER BY d.name", sid,
    )
    if not doctors:
        await call.answer("Нет доступных врачей", show_alert=True)
        return
    if len(doctors) == 1:
        await dates_screen(call, sid, doctors[0]["id"])
        return
    rows = [[(f"{d['name']} ({d['specialty']})", f"bk:{sid}:{d['id']}")] for d in doctors]
    rows.append([("⬅️ Назад", f"svc:{sid}")])
    await show(call, "👨‍⚕️ Выберите врача:", kb(*rows))


@router.callback_query(F.data.startswith("bd:"))
async def book_doctor(call: CallbackQuery) -> None:
    """Doctor chosen -> choose service (skip if only one)."""
    did = int(call.data.split(":")[1])
    cur = (await db.get_settings())["currency"]
    svcs = await db.fetchall(
        "SELECT s.* FROM services s JOIN doctor_services ds ON ds.service_id = s.id "
        "WHERE ds.doctor_id = ? AND s.active = 1 ORDER BY s.name", did,
    )
    if not svcs:
        await call.answer("У врача нет доступных услуг", show_alert=True)
        return
    if len(svcs) == 1:
        await dates_screen(call, svcs[0]["id"], did)
        return
    rows = [[(f"{s['name']} · {money(s['price'], cur)}", f"bk:{s['id']}:{did}")] for s in svcs]
    rows.append([("⬅️ Назад", f"doc:{did}")])
    await show(call, "🩺 Выберите услугу:", kb(*rows))


@router.callback_query(F.data.startswith("bk:"))
async def book_dates(call: CallbackQuery) -> None:
    _, sid, did = call.data.split(":")
    await dates_screen(call, int(sid), int(did))


async def dates_screen(call: CallbackQuery, sid: int, did: int) -> None:
    doctor = await db.fetchone("SELECT * FROM doctors WHERE id = ?", did)
    service = await db.fetchone("SELECT * FROM services WHERE id = ?", sid)
    if not doctor or not service:
        await call.answer("Недоступно", show_alert=True)
        return
    today = db.now()
    buttons = []
    for i in range(BOOKING_DAYS):
        day = today + timedelta(days=i)
        date = day.strftime("%Y-%m-%d")
        n = len(await db.free_slots(doctor, date, service["duration"], SLOT_MINUTES))
        if n:
            label = "Сегодня" if i == 0 else "Завтра" if i == 1 else short_date(day)
            buttons.append((f"{label} · {n}", f"bt:{sid}:{did}:{day:%Y%m%d}"))
    rows = grid(buttons, 3)
    rows.append([("⬅️ Назад", f"svc:{sid}")])
    text = (f"👨‍⚕️ {h(doctor['name'])}\n🩺 {h(service['name'])}\n\n"
            + ("📆 Выберите дату (число — свободные окна):" if buttons
               else "😔 Свободного времени на ближайшие дни нет. Позвоните нам — постараемся помочь."))
    await show(call, text, kb(*rows))


@router.callback_query(F.data.startswith("bt:"))
async def book_times(call: CallbackQuery) -> None:
    _, sid, did, ymd = call.data.split(":")
    date = f"{ymd[:4]}-{ymd[4:6]}-{ymd[6:]}"
    doctor = await db.fetchone("SELECT * FROM doctors WHERE id = ?", int(did))
    service = await db.fetchone("SELECT * FROM services WHERE id = ?", int(sid))
    slots = await db.free_slots(doctor, date, service["duration"], SLOT_MINUTES)
    rows = grid([(t, f"bx:{sid}:{did}:{ymd}:{t.replace(':', '')}") for t in slots], 4)
    rows.append([("⬅️ Другая дата", f"bk:{sid}:{did}")])
    await show(call, f"👨‍⚕️ {h(doctor['name'])}\n🩺 {h(service['name'])}\n📆 {human_date(date)}\n\n🕘 Выберите время:",
               kb(*rows))


@router.callback_query(F.data.startswith("bx:"))
async def book_time_chosen(call: CallbackQuery, state: FSMContext) -> None:
    _, sid, did, ymd, hm = call.data.split(":")
    await state.update_data(sid=int(sid), did=int(did), date=f"{ymd[:4]}-{ymd[4:6]}-{ymd[6:]}",
                            time=f"{hm[:2]}:{hm[2:]}", comment="")
    user = await db.fetchone("SELECT patient_name, phone FROM users WHERE user_id = ?", call.from_user.id)
    if user and user["patient_name"] and user["phone"]:
        await state.update_data(name=user["patient_name"], phone=user["phone"])
        await show(call, f"Записать на ваши данные?\n\n👤 {h(user['patient_name'])}\n📞 {h(user['phone'])}",
                   kb([("✅ Да, всё верно", "bq:saved")], [("✏️ Указать другие данные", "bq:new")]))
        return
    await ask_name(call)
    await state.set_state(Booking.name)


async def ask_name(call: CallbackQuery) -> None:
    await show(call, "👤 Напишите <b>имя и фамилию</b> пациента:")


@router.callback_query(F.data == "bq:new")
async def book_new_data(call: CallbackQuery, state: FSMContext) -> None:
    await ask_name(call)
    await state.set_state(Booking.name)


@router.callback_query(F.data == "bq:saved")
async def book_saved_data(call: CallbackQuery, state: FSMContext) -> None:
    await call.answer()
    await ask_comment(call.message, state)


@router.message(Booking.name, F.text, ~F.text.in_(MENU_BUTTONS))
async def book_name(message: Message, state: FSMContext) -> None:
    name = message.text.strip()
    if len(name) < 2 or len(name) > 80:
        await message.answer("Пожалуйста, введите корректное имя.")
        return
    await state.update_data(name=name)
    await state.set_state(Booking.phone)
    await message.answer(
        "📞 Отправьте номер телефона кнопкой ниже или напишите вручную:",
        reply_markup=ReplyKeyboardMarkup(
            keyboard=[[KeyboardButton(text="📱 Отправить мой номер", request_contact=True)]],
            resize_keyboard=True, one_time_keyboard=True,
        ),
    )


@router.message(Booking.phone, F.contact | (F.text & ~F.text.in_(MENU_BUTTONS)))
async def book_phone(message: Message, state: FSMContext) -> None:
    phone = message.contact.phone_number if message.contact else message.text.strip()
    digits = re.sub(r"\D", "", phone)
    if not 9 <= len(digits) <= 15:
        await message.answer("Номер не похож на телефон. Пример: +998 90 123-45-67")
        return
    phone = "+" + digits if not phone.startswith("+") and len(digits) > 9 else phone
    await state.update_data(phone=phone)
    await message.answer("Спасибо!", reply_markup=main_menu(await db.is_admin(message.from_user.id)))
    await ask_comment(message, state)


async def ask_comment(message: Message, state: FSMContext) -> None:
    await state.set_state(Booking.comment)
    await message.answer("💬 Опишите кратко жалобы или пожелания (необязательно):",
                         reply_markup=kb([("➡️ Пропустить", "bq:skip")]))


@router.callback_query(Booking.comment, F.data == "bq:skip")
async def book_skip_comment(call: CallbackQuery, state: FSMContext) -> None:
    await call.answer()
    await call.message.edit_reply_markup(reply_markup=None)
    await book_summary(call.message, state)


@router.message(Booking.comment, F.text, ~F.text.in_(MENU_BUTTONS))
async def book_comment(message: Message, state: FSMContext) -> None:
    await state.update_data(comment=message.text.strip()[:500])
    await book_summary(message, state)


async def book_summary(message: Message, state: FSMContext) -> None:
    data = await state.get_data()
    d = await db.fetchone("SELECT name, specialty FROM doctors WHERE id = ?", data["did"])
    s = await db.fetchone("SELECT name, price FROM services WHERE id = ?", data["sid"])
    cur = (await db.get_settings())["currency"]
    await state.set_state(Booking.confirm)
    text = (
        "📝 <b>Проверьте запись</b>\n\n"
        f"🩺 {h(s['name'])}\n👨‍⚕️ {h(d['name'])} ({h(d['specialty'])})\n"
        f"📆 {human_date(data['date'])}, <b>{data['time']}</b>\n💰 {money(s['price'], cur)}\n\n"
        f"👤 {h(data['name'])}\n📞 {h(data['phone'])}"
    )
    if data.get("comment"):
        text += f"\n💬 {h(data['comment'])}"
    await message.answer(text, reply_markup=kb([("✅ Подтвердить запись", "bc:ok")], [("❌ Отмена", "bc:no")]))


@router.callback_query(Booking.confirm, F.data == "bc:no")
async def book_abort(call: CallbackQuery, state: FSMContext) -> None:
    await state.clear()
    await show(call, "Запись отменена. Вы можете записаться в любое время 🙂", book_start_kb())


@router.callback_query(Booking.confirm, F.data == "bc:ok")
async def book_confirm(call: CallbackQuery, state: FSMContext, bot: Bot) -> None:
    data = await state.get_data()
    doctor = await db.fetchone("SELECT * FROM doctors WHERE id = ?", data["did"])
    service = await db.fetchone("SELECT * FROM services WHERE id = ?", data["sid"])
    slots = await db.free_slots(doctor, data["date"], service["duration"], SLOT_MINUTES)
    if data["time"] not in slots:
        await state.clear()
        await show(call, "😔 К сожалению, это время только что заняли. Выберите другое:",
                   kb([("📆 Выбрать другое время", f"bk:{service['id']}:{doctor['id']}")]))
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
    s = await db.get_settings()
    await show(
        call,
        f"🎉 <b>Вы записаны!</b> Номер записи: #{aid}\n\n"
        f"🩺 {h(service['name'])}\n👨‍⚕️ {h(doctor['name'])}\n📆 {human_date(data['date'])}, <b>{data['time']}</b>\n"
        f"🏠 {h(s['address'])}\n\n"
        "Администратор подтвердит запись, а мы напомним о визите заранее 🔔",
        kb([("🗓 Мои записи", "my")]),
    )
    # notify clinic admins
    from handlers.admin import appointment_card  # local import to avoid cycle
    text, markup = await appointment_card(aid, header="🔔 <b>Новая запись!</b>\n\n")
    recipients = await db.all_admin_ids()
    if DEMO_MODE:  # on a demo, show the visitor what the clinic's administrator receives
        recipients.add(call.from_user.id)
        text = "<i>👀 Демо: так администратор клиники видит новую запись</i>\n\n" + text
    for admin_id in recipients:
        try:
            await bot.send_message(admin_id, text, reply_markup=markup)
        except Exception:
            pass


# ---------------------------------------------------------------- my appointments
async def my_screen(user_id: int) -> tuple[str, object]:
    today = db.now().strftime("%Y-%m-%d")
    rows = await db.fetchall(
        "SELECT a.*, d.name AS doctor, s.name AS service FROM appointments a "
        "LEFT JOIN doctors d ON d.id = a.doctor_id LEFT JOIN services s ON s.id = a.service_id "
        "WHERE a.user_id = ? AND a.date >= ? AND a.status IN ('new','confirmed') ORDER BY a.date, a.time",
        user_id, today,
    )
    if not rows:
        return "🗓 У вас нет предстоящих записей.", kb([("📅 Записаться на приём", "book")])
    lines, buttons = ["🗓 <b>Ваши предстоящие записи</b>\n"], []
    for r in rows:
        lines.append(f"<b>#{r['id']}</b> · {human_date(r['date'])}, <b>{r['time']}</b>\n"
                     f"🩺 {h(r['service'])}\n👨‍⚕️ {h(r['doctor'])}\n{STATUS[r['status']]}\n")
        buttons.append([(f"❌ Отменить #{r['id']}", f"myc:{r['id']}")])
    buttons.append([("📅 Новая запись", "book")])
    return "\n".join(lines), kb(*buttons)


@router.message(F.text == B_MY, StateFilter("*"))
async def my_msg(message: Message, state: FSMContext) -> None:
    await state.clear()
    text, markup = await my_screen(message.from_user.id)
    await message.answer(text, reply_markup=markup)


@router.callback_query(F.data == "my")
async def my_cb(call: CallbackQuery) -> None:
    text, markup = await my_screen(call.from_user.id)
    await show(call, text, markup)


@router.callback_query(F.data.startswith("myc:"))
async def my_cancel_ask(call: CallbackQuery) -> None:
    aid = int(call.data.split(":")[1])
    await show(call, f"Точно отменить запись #{aid}?",
               kb([("Да, отменить", f"myc2:{aid}"), ("Нет", "my")]))


@router.callback_query(F.data.startswith("myc2:"))
async def my_cancel(call: CallbackQuery, bot: Bot) -> None:
    aid = int(call.data.split(":")[1])
    r = await db.fetchone("SELECT * FROM appointments WHERE id = ? AND user_id = ?", aid, call.from_user.id)
    if not r or r["status"] not in ("new", "confirmed"):
        await call.answer("Запись не найдена", show_alert=True)
        return
    await db.execute("UPDATE appointments SET status = 'cancelled' WHERE id = ?", aid)
    await call.answer("Запись отменена")
    text, markup = await my_screen(call.from_user.id)
    await show(call, "✅ Запись отменена.\n\n" + text, markup)
    for admin_id in await db.all_admin_ids():
        try:
            await bot.send_message(admin_id, f"⚠️ Пациент отменил запись #{aid}: "
                                             f"{human_date(r['date'])} {r['time']}, {h(r['patient_name'])}")
        except Exception:
            pass


@router.callback_query(F.data.startswith("rm:"))
async def reminder_answer(call: CallbackQuery, bot: Bot) -> None:
    """Patient's answer to a reminder: rm:ok:<id> / rm:no:<id>."""
    _, answer, aid = call.data.split(":")
    r = await db.fetchone("SELECT * FROM appointments WHERE id = ? AND user_id = ?", int(aid), call.from_user.id)
    if not r or r["status"] not in ("new", "confirmed"):
        await call.answer("Запись уже неактуальна", show_alert=True)
        return
    if answer == "ok":
        await db.execute("UPDATE appointments SET status = 'confirmed' WHERE id = ?", r["id"])
        await show(call, f"Отлично! Ждём вас {human_date(r['date'])} в {r['time']} 🙌")
        note = f"✅ Пациент подтвердил визит по записи #{r['id']} ({human_date(r['date'])} {r['time']})"
    else:
        await db.execute("UPDATE appointments SET status = 'cancelled' WHERE id = ?", r["id"])
        await show(call, "Запись отменена. Будем рады видеть вас в другой раз!", kb([("📅 Записаться снова", "book")]))
        note = f"⚠️ Пациент отменил запись #{r['id']} после напоминания ({human_date(r['date'])} {r['time']})"
    for admin_id in await db.all_admin_ids():
        try:
            await bot.send_message(admin_id, note)
        except Exception:
            pass


@router.message(StateFilter(None))
async def fallback(message: Message) -> None:
    await message.answer("Выберите раздел в меню ниже 👇",
                         reply_markup=main_menu(await db.is_admin(message.from_user.id)))

