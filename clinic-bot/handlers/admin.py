"""Admin panel: appointments, statistics, editing services / doctors / clinic info, broadcasts, admins."""
from __future__ import annotations

import asyncio
import re
from datetime import timedelta

from aiogram import Bot, F, Router
from aiogram.filters import Command, StateFilter
from aiogram.fsm.context import FSMContext
from aiogram.fsm.state import State, StatesGroup
from aiogram.types import CallbackQuery, Message

import db
from config import ADMIN_IDS
from utils import (
    B_ADMIN, MENU_BUTTONS, STATUS, WEEKDAYS, IsAdmin, days_text, grid, h, human_date, kb, money, show, years,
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


# --------------------------------------------------------------------------- field definitions
# kind: text | text_opt | html | int | photo_opt | days | hours
FIELDS = {
    "svc": {
        "name": ("Название", "text"),
        "price": ("Цена (только число)", "int"),
        "duration": ("Длительность приёма в минутах", "int"),
        "description": ("Описание (или «-», чтобы оставить пустым)", "text_opt"),
    },
    "doc": {
        "name": ("ФИО врача", "text"),
        "specialty": ("Специальность", "text"),
        "experience": ("Стаж в годах (число)", "int"),
        "description": ("Описание врача (или «-»)", "text_opt"),
        "photo_id": ("Фото врача (отправьте фото или «-», чтобы убрать)", "photo_opt"),
        "work_days": ("Рабочие дни, например: <code>пн-пт</code>, <code>пн,ср,пт</code> или <code>1-6</code>", "days"),
        "hours": ("Часы приёма, например: <code>09:00-18:00</code>", "hours"),
    },
    "cat": {"name": ("Название направления", "text")},
    "page": {
        "title": ("Заголовок (можно с эмодзи)", "text"),
        "text": ("Текст страницы (можно использовать жирный/курсив Telegram)", "html"),
    },
    "set": {k: (v, "text") for k, v in db.SETTING_LABELS.items()},
}
TABLES = {"svc": "services", "doc": "doctors", "cat": "categories", "page": "info_pages"}
WIZARDS = {
    "svc": ["name", "price", "duration", "description"],
    "doc": ["name", "specialty", "experience", "description", "photo_id"],
    "cat": ["name"],
    "page": ["title", "text"],
}
DAY_NAMES = {name.lower(): str(i + 1) for i, name in enumerate(WEEKDAYS)}


def parse_value(kind: str, message: Message):
    """Validate admin input; raise ValueError with a hint for the admin."""
    text = (message.text or message.caption or "").strip()
    if kind == "photo_opt":
        if message.photo:
            return message.photo[-1].file_id
        if text in ("-", ""):
            return None
        raise ValueError("Отправьте фотографию или «-».")
    if kind == "html":
        if not (message.text or message.caption):
            raise ValueError("Отправьте текст.")
        return message.html_text
    if not text:
        raise ValueError("Отправьте текст.")
    if kind == "text_opt":
        return "" if text == "-" else text
    if kind == "int":
        digits = re.sub(r"[\s_.,]", "", text)
        if not digits.isdigit():
            raise ValueError("Нужно число, например: 150000")
        return int(digits)
    if kind == "days":
        def day_num(x: str) -> str:
            if x in "1234567" and len(x) == 1:
                return x
            if x[:2] in DAY_NAMES:
                return DAY_NAMES[x[:2]]
            raise ValueError("Не понял дни. Пример: пн-пт, пн,ср,пт или 1-6")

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
            raise ValueError("Укажите хотя бы один день.")
        return "".join(sorted(result))
    if kind == "hours":
        m = re.fullmatch(r"(\d{1,2})[:.](\d{2})\s*[-–—]\s*(\d{1,2})[:.](\d{2})", text)
        if not m:
            raise ValueError("Формат: 09:00-18:00")
        a, b = f"{int(m[1]):02d}:{m[2]}", f"{int(m[3]):02d}:{m[4]}"
        if not ("00:00" <= a < b <= "23:59"):
            raise ValueError("Время начала должно быть раньше окончания.")
        return a, b
    return text[:3500]


# --------------------------------------------------------------------------- home
async def home_screen() -> tuple[str, object]:
    today = db.now().strftime("%Y-%m-%d")
    n_today = await db.scalar("SELECT COUNT(*) FROM appointments WHERE date = ? AND status IN ('new','confirmed')", today)
    n_new = await db.scalar("SELECT COUNT(*) FROM appointments WHERE status = 'new' AND date >= ?", today)
    text = (f"⚙️ <b>Админ-панель</b>\n\n📅 Записей сегодня: <b>{n_today}</b>\n"
            f"🕓 Ожидают подтверждения: <b>{n_new}</b>\n\nВыберите раздел:")
    return text, kb(
        [("📅 Записи", "a:ap"), ("📊 Статистика", "a:st")],
        [("🩺 Услуги и цены", "a:sv"), ("👨‍⚕️ Врачи", "a:dl")],
        [("🏥 О клинике", "a:set"), ("🎁 Акции и страницы", "a:pg")],
        [("📢 Рассылка", "a:bc"), ("👥 Администраторы", "a:ad")],
    )


@router.message(F.text == B_ADMIN, StateFilter("*"))
@router.message(Command("admin"), StateFilter("*"))
async def admin_home_msg(message: Message, state: FSMContext) -> None:
    await state.clear()
    text, markup = await home_screen()
    await message.answer(text, reply_markup=markup)


@router.callback_query(F.data == "a:home", StateFilter("*"))
async def admin_home(call: CallbackQuery, state: FSMContext) -> None:
    await state.clear()
    text, markup = await home_screen()
    await show(call, text, markup)


BACK_HOME = [("🏠 В админ-панель", "a:home")]


# --------------------------------------------------------------------------- appointments
async def appointment_card(aid: int, header: str = "") -> tuple[str, object]:
    r = await db.fetchone(
        "SELECT a.*, d.name AS doctor, s.name AS service, u.username FROM appointments a "
        "LEFT JOIN doctors d ON d.id = a.doctor_id LEFT JOIN services s ON s.id = a.service_id "
        "LEFT JOIN users u ON u.user_id = a.user_id WHERE a.id = ?", aid,
    )
    if not r:
        return "Запись не найдена", kb(BACK_HOME)
    cur = (await db.get_settings())["currency"]
    text = (f"{header}📋 <b>Запись #{r['id']}</b>\n{STATUS.get(r['status'], r['status'])}\n\n"
            f"📆 {human_date(r['date'])}, <b>{r['time']}</b>\n🩺 {h(r['service'])} · {money(r['price'], cur)}\n"
            f"👨‍⚕️ {h(r['doctor'])}\n\n👤 {h(r['patient_name'])}\n📞 {h(r['phone'])}")
    if r["username"]:
        text += f"\n✈️ @{h(r['username'])}"
    if r["comment"]:
        text += f"\n💬 {h(r['comment'])}"
    rows = []
    if r["status"] == "new":
        rows.append([("✅ Подтвердить", f"a:aps:{aid}:confirmed"), ("❌ Отменить", f"a:aps:{aid}:cancelled")])
    elif r["status"] == "confirmed":
        rows.append([("🏁 Пришёл", f"a:aps:{aid}:done"), ("🚫 Не пришёл", f"a:aps:{aid}:noshow")])
        rows.append([("❌ Отменить", f"a:aps:{aid}:cancelled")])
    rows.append([("📅 К списку записей", "a:ap")])
    return text, kb(*rows)


@router.callback_query(F.data == "a:ap")
async def appointments_menu(call: CallbackQuery) -> None:
    now = db.now()
    today, tomorrow = now.strftime("%Y-%m-%d"), (now + timedelta(days=1)).strftime("%Y-%m-%d")
    week = (now + timedelta(days=7)).strftime("%Y-%m-%d")
    q = "SELECT COUNT(*) FROM appointments WHERE status IN ('new','confirmed') AND "
    n_today = await db.scalar(q + "date = ?", today)
    n_tom = await db.scalar(q + "date = ?", tomorrow)
    n_week = await db.scalar(q + "date BETWEEN ? AND ?", today, week)
    n_new = await db.scalar("SELECT COUNT(*) FROM appointments WHERE status = 'new' AND date >= ?", today)
    await show(call, "📅 <b>Записи пациентов</b>", kb(
        [(f"🕓 Ждут подтверждения ({n_new})", "a:apl:new")],
        [(f"Сегодня ({n_today})", "a:apl:today"), (f"Завтра ({n_tom})", "a:apl:tomorrow")],
        [(f"Ближайшие 7 дней ({n_week})", "a:apl:week")],
        BACK_HOME,
    ))


@router.callback_query(F.data.startswith("a:apl:"))
async def appointments_list(call: CallbackQuery) -> None:
    kind = call.data.split(":")[2]
    now = db.now()
    today, tomorrow = now.strftime("%Y-%m-%d"), (now + timedelta(days=1)).strftime("%Y-%m-%d")
    base = ("SELECT a.id, a.date, a.time, a.status, a.patient_name, s.name AS service, d.name AS doctor "
            "FROM appointments a LEFT JOIN services s ON s.id = a.service_id "
            "LEFT JOIN doctors d ON d.id = a.doctor_id WHERE ")
    if kind == "new":
        rows = await db.fetchall(base + "a.status = 'new' AND a.date >= ? ORDER BY a.date, a.time", today)
        title = "🕓 Ждут подтверждения"
    elif kind in ("today", "tomorrow"):
        day = today if kind == "today" else tomorrow
        rows = await db.fetchall(base + "a.status IN ('new','confirmed') AND a.date = ? ORDER BY a.time", day)
        title = f"📆 {human_date(day)}"
    else:
        week = (now + timedelta(days=7)).strftime("%Y-%m-%d")
        rows = await db.fetchall(base + "a.status IN ('new','confirmed') AND a.date BETWEEN ? AND ? "
                                        "ORDER BY a.date, a.time", today, week)
        title = "📆 Ближайшие 7 дней"
    icon = {"new": "🕓", "confirmed": "✅"}
    buttons = [[(f"{icon.get(r['status'], '')} {r['date'][8:]}.{r['date'][5:7]} {r['time']} · "
                 f"{r['patient_name']} · {r['service']}"[:60], f"a:apc:{r['id']}")] for r in rows[:50]]
    buttons.append([("⬅️ Назад", "a:ap")])
    await show(call, f"<b>{title}</b>\n\n" + ("Нажмите на запись, чтобы открыть." if rows else "Записей нет."),
               kb(*buttons))


@router.callback_query(F.data.startswith("a:apc:"))
async def appointment_open(call: CallbackQuery) -> None:
    text, markup = await appointment_card(int(call.data.split(":")[2]))
    await show(call, text, markup)


@router.callback_query(F.data.startswith("a:aps:"))
async def appointment_status(call: CallbackQuery, bot: Bot) -> None:
    _, _, aid, status = call.data.split(":")
    aid = int(aid)
    await db.execute("UPDATE appointments SET status = ? WHERE id = ?", status, aid)
    r = await db.fetchone(
        "SELECT a.*, d.name AS doctor, s.name AS service FROM appointments a "
        "LEFT JOIN doctors d ON d.id = a.doctor_id LEFT JOIN services s ON s.id = a.service_id WHERE a.id = ?", aid,
    )
    notify = {
        "confirmed": f"✅ Ваша запись <b>#{aid}</b> подтверждена!\n\n🩺 {h(r['service'])}\n👨‍⚕️ {h(r['doctor'])}\n"
                     f"📆 {human_date(r['date'])}, <b>{r['time']}</b>\n\nЖдём вас! 🙌",
        "cancelled": f"❌ К сожалению, запись #{aid} на {human_date(r['date'])} {r['time']} отменена клиникой.\n"
                     "Пожалуйста, выберите другое время или позвоните нам.",
    }.get(status)
    if notify and r["user_id"]:
        try:
            await bot.send_message(r["user_id"], notify,
                                   reply_markup=kb([("📅 Записаться", "book")]) if status == "cancelled" else None)
        except Exception:
            pass
    await call.answer("Статус обновлён" + (" — пациент уведомлён" if notify else ""))
    text, markup = await appointment_card(aid)
    await show(call, text, markup)


# --------------------------------------------------------------------------- statistics
@router.callback_query(F.data == "a:st")
async def statistics(call: CallbackQuery) -> None:
    now = db.now()
    month = now.strftime("%Y-%m")
    week_ago = (now - timedelta(days=7)).isoformat()
    cur = (await db.get_settings())["currency"]
    users = await db.scalar("SELECT COUNT(*) FROM users")
    new_users = await db.scalar("SELECT COUNT(*) FROM users WHERE created_at >= ?", week_ago)
    by_status = {r["status"]: r["n"] for r in await db.fetchall(
        "SELECT status, COUNT(*) AS n FROM appointments WHERE substr(date, 1, 7) = ? GROUP BY status", month)}
    total = sum(by_status.values())
    expected = await db.scalar("SELECT COALESCE(SUM(price), 0) FROM appointments WHERE substr(date, 1, 7) = ? "
                               "AND status IN ('new', 'confirmed', 'done')", month)
    earned = await db.scalar("SELECT COALESCE(SUM(price), 0) FROM appointments WHERE substr(date, 1, 7) = ? "
                             "AND status = 'done'", month)
    top_s = await db.fetchall("SELECT s.name, COUNT(*) AS n FROM appointments a JOIN services s ON s.id = a.service_id "
                              "WHERE a.status != 'cancelled' GROUP BY s.id ORDER BY n DESC LIMIT 5")
    top_d = await db.fetchall("SELECT d.name, COUNT(*) AS n FROM appointments a JOIN doctors d ON d.id = a.doctor_id "
                              "WHERE a.status != 'cancelled' GROUP BY d.id ORDER BY n DESC LIMIT 5")
    lines = [
        "📊 <b>Статистика</b>\n",
        f"👥 Пользователей бота: <b>{users}</b> (+{new_users} за 7 дней)\n",
        f"<b>Записи за текущий месяц: {total}</b>",
    ]
    lines += [f"{STATUS[k]}: {by_status.get(k, 0)}" for k in STATUS]
    lines += [f"\n💰 Ожидаемая выручка: <b>{money(expected, cur)}</b>", f"💵 Фактическая (пришли): <b>{money(earned, cur)}</b>"]
    if top_s:
        lines.append("\n🏆 <b>Популярные услуги:</b>")
        lines += [f"{i}. {h(r['name'])} — {r['n']}" for i, r in enumerate(top_s, 1)]
    if top_d:
        lines.append("\n👨‍⚕️ <b>Врачи по числу записей:</b>")
        lines += [f"{i}. {h(r['name'])} — {r['n']}" for i, r in enumerate(top_d, 1)]
    await show(call, "\n".join(lines), kb([("🔄 Обновить", "a:st")], BACK_HOME))


# --------------------------------------------------------------------------- services & categories
@router.callback_query(F.data == "a:sv")
async def svc_categories(call: CallbackQuery) -> None:
    cats = await db.fetchall("SELECT c.id, c.name, COUNT(s.id) AS n FROM categories c "
                             "LEFT JOIN services s ON s.category_id = c.id GROUP BY c.id ORDER BY c.sort, c.id")
    rows = [[(f"📂 {c['name']} ({c['n']})", f"a:sc:{c['id']}")] for c in cats]
    rows.append([("➕ Новое направление", "a:new:cat:0")])
    rows.append(BACK_HOME)
    await show(call, "🩺 <b>Услуги и цены</b>\n\nВыберите направление, чтобы изменить услуги и цены:", kb(*rows))


async def category_screen(cid: int) -> tuple[str, object]:
    c = await db.fetchone("SELECT * FROM categories WHERE id = ?", cid)
    if not c:
        return "Направление удалено", kb([("⬅️ Назад", "a:sv")])
    cur = (await db.get_settings())["currency"]
    svcs = await db.fetchall("SELECT * FROM services WHERE category_id = ? ORDER BY name", cid)
    rows = [[(f"{'' if s['active'] else '🙈 '}{s['name']} · {money(s['price'], cur)}", f"a:s:{s['id']}")] for s in svcs]
    rows.append([("➕ Добавить услугу", f"a:new:svc:{cid}")])
    rows.append([("✏️ Переименовать", f"a:e:cat:{cid}:name"), ("🗑 Удалить", f"a:cdel:{cid}")])
    rows.append([("⬅️ Назад", "a:sv")])
    return f"📂 <b>{h(c['name'])}</b>\n\nУслуг: {len(svcs)}. 🙈 — скрыта от клиентов.", kb(*rows)


@router.callback_query(F.data.startswith("a:sc:"))
async def svc_category(call: CallbackQuery) -> None:
    text, markup = await category_screen(int(call.data.split(":")[2]))
    await show(call, text, markup)


@router.callback_query(F.data.startswith("a:cdel:"))
async def category_delete(call: CallbackQuery) -> None:
    cid = int(call.data.split(":")[2])
    if await db.scalar("SELECT COUNT(*) FROM services WHERE category_id = ?", cid):
        await call.answer("Сначала удалите или перенесите услуги из этого направления.", show_alert=True)
        return
    await db.execute("DELETE FROM categories WHERE id = ?", cid)
    await call.answer("Направление удалено")
    await svc_categories(call)


async def service_card(sid: int) -> tuple[str, object]:
    s = await db.fetchone("SELECT s.*, c.name AS cat FROM services s LEFT JOIN categories c ON c.id = s.category_id "
                          "WHERE s.id = ?", sid)
    if not s:
        return "Услуга удалена", kb([("⬅️ Назад", "a:sv")])
    cur = (await db.get_settings())["currency"]
    docs = await db.fetchall("SELECT d.name FROM doctors d JOIN doctor_services ds ON ds.doctor_id = d.id "
                             "WHERE ds.service_id = ?", sid)
    text = (f"🩺 <b>{h(s['name'])}</b>\n\n📂 Направление: {h(s['cat'] or '—')}\n"
            f"💰 Цена: <b>{money(s['price'], cur)}</b>\n⏱ Длительность: {s['duration']} мин\n"
            f"👁 {'Видна клиентам' if s['active'] else '🙈 Скрыта от клиентов'}\n\n"
            f"📝 {h(s['description']) or '<i>нет описания</i>'}\n\n"
            f"👨‍⚕️ Врачи: {h(', '.join(d['name'] for d in docs)) or '<i>не назначены — запись недоступна</i>'}")
    return text, kb(
        [("✏️ Название", f"a:e:svc:{sid}:name"), ("💰 Цена", f"a:e:svc:{sid}:price")],
        [("⏱ Длительность", f"a:e:svc:{sid}:duration"), ("📝 Описание", f"a:e:svc:{sid}:description")],
        [("📂 Направление", f"a:smv:{sid}"), ("🙈 Скрыть" if s["active"] else "👁 Показать", f"a:stg:{sid}")],
        [("🗑 Удалить услугу", f"a:sdel:{sid}")],
        [("⬅️ Назад", f"a:sc:{s['category_id']}" if s["category_id"] else "a:sv")],
    )


@router.callback_query(F.data.startswith("a:s:"))
async def svc_open(call: CallbackQuery) -> None:
    text, markup = await service_card(int(call.data.split(":")[2]))
    await show(call, text, markup)


@router.callback_query(F.data.startswith("a:stg:"))
async def svc_toggle(call: CallbackQuery) -> None:
    sid = int(call.data.split(":")[2])
    await db.execute("UPDATE services SET active = 1 - active WHERE id = ?", sid)
    text, markup = await service_card(sid)
    await show(call, text, markup)


@router.callback_query(F.data.startswith("a:smv:"))
async def svc_move(call: CallbackQuery) -> None:
    sid = int(call.data.split(":")[2])
    cats = await db.fetchall("SELECT id, name FROM categories ORDER BY sort, id")
    rows = [[(c["name"], f"a:smv2:{sid}:{c['id']}")] for c in cats] + [[("⬅️ Назад", f"a:s:{sid}")]]
    await show(call, "📂 Выберите новое направление для услуги:", kb(*rows))


@router.callback_query(F.data.startswith("a:smv2:"))
async def svc_move_done(call: CallbackQuery) -> None:
    _, _, sid, cid = call.data.split(":")
    await db.execute("UPDATE services SET category_id = ? WHERE id = ?", int(cid), int(sid))
    text, markup = await service_card(int(sid))
    await show(call, text, markup)


async def upcoming(column: str, value: int) -> int:
    return await db.scalar(f"SELECT COUNT(*) FROM appointments WHERE {column} = ? AND date >= ? "
                           "AND status IN ('new','confirmed')", value, db.now().strftime("%Y-%m-%d"))


@router.callback_query(F.data.startswith("a:sdel:"))
async def svc_delete_ask(call: CallbackQuery) -> None:
    sid = int(call.data.split(":")[2])
    n = await upcoming("service_id", sid)
    warn = f"\n\n⚠️ На эту услугу есть {n} предстоящих записей. Лучше нажмите «Скрыть»." if n else ""
    await show(call, f"Удалить услугу безвозвратно?{warn}",
               kb([("🗑 Да, удалить", f"a:sdel2:{sid}"), ("Отмена", f"a:s:{sid}")]))


@router.callback_query(F.data.startswith("a:sdel2:"))
async def svc_delete(call: CallbackQuery) -> None:
    sid = int(call.data.split(":")[2])
    s = await db.fetchone("SELECT category_id FROM services WHERE id = ?", sid)
    await db.execute("DELETE FROM services WHERE id = ?", sid)
    await call.answer("Услуга удалена")
    if s and s["category_id"]:
        text, markup = await category_screen(s["category_id"])
        await show(call, text, markup)
    else:
        await svc_categories(call)


# --------------------------------------------------------------------------- doctors
@router.callback_query(F.data == "a:dl")
async def doctors_list(call: CallbackQuery) -> None:
    docs = await db.fetchall("SELECT id, name, specialty, active FROM doctors ORDER BY name")
    rows = [[(f"{'' if d['active'] else '🙈 '}{d['name']} · {d['specialty']}", f"a:d:{d['id']}")] for d in docs]
    rows.append([("➕ Добавить врача", "a:new:doc:0")])
    rows.append(BACK_HOME)
    await show(call, f"👨‍⚕️ <b>Врачи</b> ({len(docs)})\n\nВыберите врача для редактирования:", kb(*rows))


async def doctor_card(did: int) -> tuple[str, object, str | None]:
    d = await db.fetchone("SELECT * FROM doctors WHERE id = ?", did)
    if not d:
        return "Врач удалён", kb([("⬅️ Назад", "a:dl")]), None
    svcs = await db.fetchall("SELECT s.name FROM services s JOIN doctor_services ds ON ds.service_id = s.id "
                             "WHERE ds.doctor_id = ?", did)
    text = (f"👨‍⚕️ <b>{h(d['name'])}</b>\n<i>{h(d['specialty'])}</i>\n\n🎓 Стаж: {years(d['experience'])}\n"
            f"🗓 Дни: {days_text(d['work_days'])}\n🕘 Часы: {d['work_start']}–{d['work_end']}\n"
            f"👁 {'Виден клиентам' if d['active'] else '🙈 Скрыт от клиентов'}\n"
            f"📷 Фото: {'есть' if d['photo_id'] else 'нет'}\n\n📝 {h(d['description']) or '—'}\n\n"
            f"🩺 Услуги: {h(', '.join(s['name'] for s in svcs)) or '<i>не назначены — запись недоступна</i>'}")
    markup = kb(
        [("✏️ ФИО", f"a:e:doc:{did}:name"), ("🎓 Специальность", f"a:e:doc:{did}:specialty")],
        [("📆 Стаж", f"a:e:doc:{did}:experience"), ("📝 Описание", f"a:e:doc:{did}:description")],
        [("🗓 Рабочие дни", f"a:e:doc:{did}:work_days"), ("🕘 Часы приёма", f"a:e:doc:{did}:hours")],
        [("📷 Фото", f"a:e:doc:{did}:photo_id"), ("🩺 Услуги врача", f"a:ds:{did}")],
        [("🙈 Скрыть" if d["active"] else "👁 Показать", f"a:dtg:{did}"), ("🗑 Удалить", f"a:ddel:{did}")],
        [("⬅️ Все врачи", "a:dl")],
    )
    return text, markup, d["photo_id"]


@router.callback_query(F.data.startswith("a:d:"))
async def doctor_open(call: CallbackQuery) -> None:
    text, markup, photo = await doctor_card(int(call.data.split(":")[2]))
    await show(call, text, markup, photo=photo)


@router.callback_query(F.data.startswith("a:dtg:"))
async def doctor_toggle(call: CallbackQuery) -> None:
    did = int(call.data.split(":")[2])
    await db.execute("UPDATE doctors SET active = 1 - active WHERE id = ?", did)
    text, markup, photo = await doctor_card(did)
    await show(call, text, markup, photo=photo)


@router.callback_query(F.data.startswith("a:ds:"))
async def doctor_services(call: CallbackQuery) -> None:
    await doctor_services_screen(call, int(call.data.split(":")[2]))


async def doctor_services_screen(call: CallbackQuery, did: int) -> None:
    linked = {r["service_id"] for r in await db.fetchall(
        "SELECT service_id FROM doctor_services WHERE doctor_id = ?", did)}
    svcs = await db.fetchall("SELECT s.id, s.name FROM services s LEFT JOIN categories c ON c.id = s.category_id "
                             "ORDER BY c.sort, c.id, s.name")
    rows = [[(f"{'✅' if s['id'] in linked else '▫️'} {s['name']}", f"a:dst:{did}:{s['id']}")] for s in svcs]
    rows.append([("✔️ Готово", f"a:d:{did}")])
    await show(call, "🩺 <b>Какие услуги оказывает врач?</b>\n\nНажимайте, чтобы включить ✅ или выключить ▫️:",
               kb(*rows))


@router.callback_query(F.data.startswith("a:dst:"))
async def doctor_service_toggle(call: CallbackQuery) -> None:
    _, _, did, sid = call.data.split(":")
    if await db.fetchone("SELECT 1 FROM doctor_services WHERE doctor_id = ? AND service_id = ?", int(did), int(sid)):
        await db.execute("DELETE FROM doctor_services WHERE doctor_id = ? AND service_id = ?", int(did), int(sid))
    else:
        await db.execute("INSERT INTO doctor_services VALUES (?, ?)", int(did), int(sid))
    await doctor_services_screen(call, int(did))


@router.callback_query(F.data.startswith("a:ddel:"))
async def doctor_delete_ask(call: CallbackQuery) -> None:
    did = int(call.data.split(":")[2])
    n = await upcoming("doctor_id", did)
    warn = f"\n\n⚠️ К врачу есть {n} предстоящих записей. Лучше нажмите «Скрыть»." if n else ""
    await show(call, f"Удалить врача безвозвратно?{warn}",
               kb([("🗑 Да, удалить", f"a:ddel2:{did}"), ("Отмена", f"a:d:{did}")]))


@router.callback_query(F.data.startswith("a:ddel2:"))
async def doctor_delete(call: CallbackQuery) -> None:
    await db.execute("DELETE FROM doctors WHERE id = ?", int(call.data.split(":")[2]))
    await call.answer("Врач удалён")
    await doctors_list(call)


# --------------------------------------------------------------------------- clinic settings
async def settings_screen() -> tuple[str, object]:
    s = await db.get_settings()
    lines = ["🏥 <b>Информация о клинике</b>\n"]
    lines += [f"<b>{label}:</b> {h(s.get(key, ''))}" for key, label in db.SETTING_LABELS.items()]
    buttons = [(f"✏️ {label}", f"a:e:set:0:{key}") for key, label in db.SETTING_LABELS.items()]
    return "\n".join(lines)[:4000], kb(*grid(buttons, 2), BACK_HOME)


@router.callback_query(F.data == "a:set")
async def settings(call: CallbackQuery) -> None:
    text, markup = await settings_screen()
    await show(call, text, markup)


# --------------------------------------------------------------------------- info pages
@router.callback_query(F.data == "a:pg")
async def pages_list(call: CallbackQuery) -> None:
    pages = await db.fetchall("SELECT id, title FROM info_pages ORDER BY id")
    rows = [[(p["title"], f"a:p:{p['id']}")] for p in pages]
    rows.append([("➕ Добавить страницу", "a:new:page:0")])
    rows.append(BACK_HOME)
    await show(call, "🎁 <b>Акции и полезная информация</b>\n\nАкции, подготовка к анализам, FAQ, вакансии — "
                     "всё, что увидят клиенты в разделе «🎁 Акции и полезное».", kb(*rows))


async def page_card(pid: int) -> tuple[str, object]:
    p = await db.fetchone("SELECT * FROM info_pages WHERE id = ?", pid)
    if not p:
        return "Страница удалена", kb([("⬅️ Назад", "a:pg")])
    return f"<b>{h(p['title'])}</b>\n\n{p['text']}", kb(
        [("✏️ Заголовок", f"a:e:page:{pid}:title"), ("📝 Текст", f"a:e:page:{pid}:text")],
        [("🗑 Удалить", f"a:pdel:{pid}")],
        [("⬅️ Назад", "a:pg")],
    )


@router.callback_query(F.data.startswith("a:p:"))
async def page_open(call: CallbackQuery) -> None:
    text, markup = await page_card(int(call.data.split(":")[2]))
    await show(call, text, markup)


@router.callback_query(F.data.startswith("a:pdel:"))
async def page_delete(call: CallbackQuery) -> None:
    await db.execute("DELETE FROM info_pages WHERE id = ?", int(call.data.split(":")[2]))
    await call.answer("Страница удалена")
    await pages_list(call)


# --------------------------------------------------------------------------- generic edit
async def entity_screen(entity: str, eid: int) -> tuple[str, object, str | None]:
    if entity == "svc":
        return (*await service_card(eid), None)
    if entity == "doc":
        return await doctor_card(eid)
    if entity == "cat":
        return (*await category_screen(eid), None)
    if entity == "page":
        return (*await page_card(eid), None)
    return (*await settings_screen(), None)


async def current_value(entity: str, eid: int, field: str) -> str:
    if entity == "set":
        return (await db.get_settings()).get(field, "")
    if field == "hours":
        r = await db.fetchone("SELECT work_start, work_end FROM doctors WHERE id = ?", eid)
        return f"{r['work_start']}-{r['work_end']}" if r else ""
    if field == "photo_id":
        return ""
    r = await db.fetchone(f"SELECT {field} FROM {TABLES[entity]} WHERE id = ?", eid)
    value = r[0] if r else ""
    return days_text(value) if field == "work_days" else str(value or "")


@router.callback_query(F.data.startswith("a:e:"))
async def edit_start(call: CallbackQuery, state: FSMContext) -> None:
    _, _, entity, eid, field = call.data.split(":")
    label, _ = FIELDS[entity][field]
    current = await current_value(entity, int(eid), field)
    await state.set_state(AdminInput.edit)
    await state.update_data(entity=entity, eid=int(eid), field=field)
    text = f"✏️ <b>{label}</b>"
    if current and field != "text":
        text += f"\n\nСейчас: <code>{h(current)[:1500]}</code>"
    text += "\n\nОтправьте новое значение:"
    await show(call, text, kb([("✖️ Отмена", "a:cancel")]))


@router.callback_query(F.data == "a:cancel", StateFilter("*"))
async def edit_cancel(call: CallbackQuery, state: FSMContext) -> None:
    data = await state.get_data()
    await state.clear()
    entity, wiz = data.get("entity"), data.get("wiz")
    if entity:
        text, markup, photo = await entity_screen(entity, data["eid"])
        await show(call, text, markup, photo=photo)
    elif wiz == "svc" and data.get("parent"):
        text, markup = await category_screen(data["parent"])
        await show(call, text, markup)
    elif wiz in ("svc", "cat"):
        await svc_categories(call)
    elif wiz == "doc":
        await doctors_list(call)
    elif wiz == "page":
        await pages_list(call)
    else:
        await admin_home(call, state)


async def save_field(entity: str, eid: int, field: str, value) -> None:
    if entity == "set":
        await db.set_setting(field, value)
    elif field == "hours":
        await db.execute("UPDATE doctors SET work_start = ?, work_end = ? WHERE id = ?", value[0], value[1], eid)
    else:
        await db.execute(f"UPDATE {TABLES[entity]} SET {field} = ? WHERE id = ?", value, eid)


@router.message(AdminInput.edit, NOT_MENU)
async def edit_value(message: Message, state: FSMContext) -> None:
    data = await state.get_data()
    entity, eid, field = data["entity"], data["eid"], data["field"]
    try:
        value = parse_value(FIELDS[entity][field][1], message)
    except ValueError as e:
        await message.answer(f"⚠️ {e}", reply_markup=kb([("✖️ Отмена", "a:cancel")]))
        return
    await save_field(entity, eid, field, value)
    await state.clear()
    await message.answer("✅ Сохранено! Клиенты уже видят изменения.")
    text, markup, photo = await entity_screen(entity, eid)
    await show(message, text, markup, photo=photo)


# --------------------------------------------------------------------------- creation wizards
WIZARD_TITLES = {"svc": "Новая услуга", "doc": "Новый врач", "cat": "Новое направление", "page": "Новая страница"}


async def wizard_prompt(target: Message | CallbackQuery, state: FSMContext) -> None:
    data = await state.get_data()
    entity, step = data["wiz"], data["step"]
    field = WIZARDS[entity][step]
    label, kind = FIELDS[entity][field]
    buttons = [[("➡️ Пропустить", "a:wskip")]] if kind in ("text_opt", "photo_opt") else []
    buttons.append([("✖️ Отмена", "a:cancel")])
    text = f"➕ <b>{WIZARD_TITLES[entity]}</b> · шаг {step + 1} из {len(WIZARDS[entity])}\n\n{label}:"
    await show(target, text, kb(*buttons))


@router.callback_query(F.data.startswith("a:new:"))
async def wizard_start(call: CallbackQuery, state: FSMContext) -> None:
    _, _, entity, parent = call.data.split(":")
    await state.set_state(AdminInput.wizard)
    await state.update_data(wiz=entity, step=0, values={}, parent=int(parent))
    await wizard_prompt(call, state)


async def wizard_next(target: Message | CallbackQuery, state: FSMContext, value) -> None:
    data = await state.get_data()
    entity, step, values = data["wiz"], data["step"], data["values"]
    values[WIZARDS[entity][step]] = value
    if step + 1 < len(WIZARDS[entity]):
        await state.update_data(step=step + 1, values=values)
        await wizard_prompt(target, state)
        return
    await state.clear()
    if entity == "svc":
        values["category_id"] = data["parent"] or None
    if entity == "cat":
        values["sort"] = (await db.scalar("SELECT COALESCE(MAX(sort), 0) + 1 FROM categories"))
    cols = ", ".join(values)
    new_id = await db.execute(f"INSERT INTO {TABLES[entity]} ({cols}) VALUES ({', '.join('?' * len(values))})",
                              *values.values())
    hint = {
        "svc": "\n\n👉 Не забудьте назначить врачей: «Врачи» → врач → «🩺 Услуги врача».",
        "doc": "\n\n👉 Теперь отметьте услуги врача и проверьте график (по умолчанию Пн–Пт 09:00–18:00).",
    }.get(entity, "")
    msg = target.message if isinstance(target, CallbackQuery) else target
    await msg.answer(f"✅ Готово! {WIZARD_TITLES[entity]} добавлен(а).{hint}")
    text, markup, photo = await entity_screen(entity, new_id)
    await show(msg, text, markup, photo=photo)


@router.message(AdminInput.wizard, NOT_MENU)
async def wizard_input(message: Message, state: FSMContext) -> None:
    data = await state.get_data()
    field = WIZARDS[data["wiz"]][data["step"]]
    try:
        value = parse_value(FIELDS[data["wiz"]][field][1], message)
    except ValueError as e:
        await message.answer(f"⚠️ {e}")
        return
    await wizard_next(message, state, value)


@router.callback_query(AdminInput.wizard, F.data == "a:wskip")
async def wizard_skip(call: CallbackQuery, state: FSMContext) -> None:
    data = await state.get_data()
    kind = FIELDS[data["wiz"]][WIZARDS[data["wiz"]][data["step"]]][1]
    await wizard_next(call, state, None if kind == "photo_opt" else "")


# --------------------------------------------------------------------------- broadcast
@router.callback_query(F.data == "a:bc")
async def broadcast_start(call: CallbackQuery, state: FSMContext) -> None:
    users = await db.scalar("SELECT COUNT(*) FROM users")
    await state.set_state(AdminInput.broadcast)
    await show(call, f"📢 <b>Рассылка</b>\n\nПолучателей: <b>{users}</b>\n\n"
                     "Отправьте сообщение для рассылки: текст, фото с подписью, видео — как есть.\n"
                     "Например, об акции или новом враче.", kb([("✖️ Отмена", "a:home")]))


@router.message(AdminInput.broadcast, NOT_MENU)
async def broadcast_preview(message: Message, state: FSMContext) -> None:
    await state.update_data(chat_id=message.chat.id, message_id=message.message_id)
    await message.answer("👆 Так увидят сообщение клиенты. Отправить всем?",
                         reply_markup=kb([("🚀 Отправить", "a:bc2")], [("✖️ Отмена", "a:home")]))


@router.callback_query(AdminInput.broadcast, F.data == "a:bc2")
async def broadcast_send(call: CallbackQuery, state: FSMContext, bot: Bot) -> None:
    data = await state.get_data()
    await state.clear()
    await show(call, "⏳ Рассылка запущена…")
    ok = fail = 0
    for row in await db.fetchall("SELECT user_id FROM users"):
        try:
            await bot.copy_message(row["user_id"], data["chat_id"], data["message_id"])
            ok += 1
        except Exception:
            fail += 1
        await asyncio.sleep(0.05)  # stay within Telegram limits
    await call.message.answer(f"✅ Рассылка завершена.\nДоставлено: {ok}\nНе доставлено: {fail}",
                              reply_markup=kb(BACK_HOME))


# --------------------------------------------------------------------------- admins
@router.callback_query(F.data == "a:ad")
async def admins_list(call: CallbackQuery) -> None:
    extra = await db.fetchall("SELECT a.user_id, u.full_name, u.username FROM admins a "
                              "LEFT JOIN users u ON u.user_id = a.user_id")
    lines = ["👥 <b>Администраторы</b>\n", "<b>Главные</b> (из настроек сервера):"]
    lines += [f"• <code>{i}</code>" for i in sorted(ADMIN_IDS)] or ["—"]
    lines.append("\n<b>Добавленные:</b>")
    lines += [f"• {h(r['full_name'] or '')} <code>{r['user_id']}</code>" for r in extra] or ["—"]
    rows = [[(f"🗑 Убрать {r['full_name'] or r['user_id']}", f"a:adel:{r['user_id']}")] for r in extra]
    rows.append([("➕ Добавить администратора", "a:aadd")])
    rows.append(BACK_HOME)
    await show(call, "\n".join(lines), kb(*rows))


@router.callback_query(F.data == "a:aadd")
async def admin_add_start(call: CallbackQuery, state: FSMContext) -> None:
    await state.set_state(AdminInput.add_admin)
    await show(call, "Отправьте <b>Telegram ID</b> нового администратора (число).\n\n"
                     "Человек может узнать свой ID у бота @userinfobot. Он должен хотя бы раз нажать /start в этом боте.",
               kb([("✖️ Отмена", "a:ad")]))


@router.message(AdminInput.add_admin, NOT_MENU)
async def admin_add(message: Message, state: FSMContext) -> None:
    text = (message.text or "").strip()
    if not text.isdigit():
        await message.answer("ID должен состоять только из цифр.")
        return
    await db.execute("INSERT OR IGNORE INTO admins(user_id) VALUES (?)", int(text))
    await state.clear()
    await message.answer(f"✅ Пользователь <code>{text}</code> теперь администратор. "
                         "Пусть нажмёт /start, чтобы увидеть кнопку «⚙️ Админ-панель».",
                         reply_markup=kb([("👥 К списку", "a:ad")]))


@router.callback_query(F.data.startswith("a:adel:"))
async def admin_remove(call: CallbackQuery) -> None:
    await db.execute("DELETE FROM admins WHERE user_id = ?", int(call.data.split(":")[2]))
    await call.answer("Администратор удалён")
    await admins_list(call)
