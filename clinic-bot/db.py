"""SQLite storage: clinic info, services, doctors, appointments, users."""
from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any

import aiosqlite

from config import DB_PATH, TZ

_db: aiosqlite.Connection | None = None

SCHEMA = """
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS admins (user_id INTEGER PRIMARY KEY);
CREATE TABLE IF NOT EXISTS users (
    user_id INTEGER PRIMARY KEY, full_name TEXT, username TEXT,
    patient_name TEXT, phone TEXT, created_at TEXT
);
CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, sort INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS services (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
    name TEXT NOT NULL, description TEXT DEFAULT '', price INTEGER DEFAULT 0,
    duration INTEGER DEFAULT 30, active INTEGER DEFAULT 1
);
CREATE TABLE IF NOT EXISTS doctors (
    id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, specialty TEXT DEFAULT '',
    experience INTEGER DEFAULT 0, description TEXT DEFAULT '', photo_id TEXT,
    work_days TEXT DEFAULT '12345', work_start TEXT DEFAULT '09:00',
    work_end TEXT DEFAULT '18:00', active INTEGER DEFAULT 1
);
CREATE TABLE IF NOT EXISTS doctor_services (
    doctor_id INTEGER REFERENCES doctors(id) ON DELETE CASCADE,
    service_id INTEGER REFERENCES services(id) ON DELETE CASCADE,
    PRIMARY KEY (doctor_id, service_id)
);
CREATE TABLE IF NOT EXISTS info_pages (
    id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, text TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS appointments (
    id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, doctor_id INTEGER,
    service_id INTEGER, date TEXT, time TEXT, duration INTEGER, price INTEGER,
    patient_name TEXT, phone TEXT, comment TEXT DEFAULT '',
    status TEXT DEFAULT 'new', created_at TEXT, reminded INTEGER DEFAULT 0
);
"""

DEFAULT_SETTINGS = {
    "name": "Демо-клиника «Здоровье»",
    "about": (
        "Многопрофильная клиника для взрослых и детей.\n\n"
        "✅ Опытные врачи высшей категории\n"
        "✅ Современное диагностическое оборудование\n"
        "✅ Анализы без очередей, результаты онлайн\n"
        "✅ Удобная запись через Telegram 24/7"
    ),
    "address": "г. Ташкент, ул. Примерная, 1",
    "phone": "+998 90 000-00-00",
    "work_hours": "Пн–Пт 08:00–20:00, Сб 09:00–15:00, Вс — выходной",
    "website": "example.com",
    "instagram": "@demo_clinic",
    "currency": "сум",
    "welcome": "Здравствуйте! 👋 Я помогу узнать цены, выбрать врача и записаться на приём за 1 минуту.",
}

SETTING_LABELS = {
    "name": "Название",
    "about": "Описание",
    "address": "Адрес",
    "phone": "Телефон",
    "work_hours": "Режим работы",
    "website": "Сайт",
    "instagram": "Instagram",
    "currency": "Валюта",
    "welcome": "Приветствие",
}

DEMO = {
    "Консультации врачей": [
        ("Консультация терапевта", 150000, 30, "Первичный осмотр, сбор анамнеза, план обследования и лечения."),
        ("Консультация кардиолога", 200000, 30, "Осмотр, оценка рисков, расшифровка ЭКГ и назначение лечения."),
        ("Консультация педиатра", 150000, 30, "Осмотр ребёнка, рекомендации по питанию, вакцинации и развитию."),
        ("Консультация невролога", 180000, 30, "Головные боли, боли в спине, нарушения сна, головокружения."),
    ],
    "Диагностика": [
        ("ЭКГ с расшифровкой", 80000, 15, "Электрокардиограмма в покое, заключение в течение 15 минут."),
        ("УЗИ брюшной полости", 180000, 30, "Печень, желчный пузырь, поджелудочная железа, селезёнка. Натощак."),
        ("УЗИ щитовидной железы", 120000, 20, "Оценка размеров, структуры и узловых образований."),
    ],
    "Анализы": [
        ("Общий анализ крови", 50000, 10, "Сдаётся натощак. Результат на следующий день в Telegram."),
        ("Биохимия крови (базовая)", 250000, 10, "12 показателей: глюкоза, печёночные пробы, холестерин и др."),
        ("Витамин D", 180000, 10, "Результат через 2 рабочих дня."),
    ],
    "Стоматология": [
        ("Профессиональная чистка зубов", 300000, 60, "Ультразвук + Air Flow + полировка и фторирование."),
        ("Лечение кариеса", 400000, 60, "С анестезией и световой пломбой."),
    ],
}

DEMO_DOCTORS = [
    ("Иванова Елена Сергеевна", "Терапевт", 15,
     "Врач высшей категории. Ведёт пациентов с хроническими заболеваниями.",
     "123456", "08:00", "17:00", ["Консультация терапевта", "ЭКГ с расшифровкой"]),
    ("Каримов Азиз Рустамович", "Кардиолог", 12,
     "Кандидат медицинских наук. Специализация — гипертония и аритмии.",
     "135", "10:00", "18:00", ["Консультация кардиолога", "ЭКГ с расшифровкой"]),
    ("Петрова Ольга Викторовна", "Педиатр", 9,
     "Найдёт подход к любому ребёнку. Ведение детей с рождения.",
     "12345", "09:00", "15:00", ["Консультация педиатра"]),
    ("Ахмедов Тимур Бахтиёрович", "Врач УЗИ-диагностики", 11,
     "Экспертное УЗИ на аппарате экспертного класса.",
     "123456", "08:00", "14:00", ["УЗИ брюшной полости", "УЗИ щитовидной железы"]),
    ("Смирнов Андрей Игоревич", "Стоматолог-терапевт", 8,
     "Безболезненное лечение, работа с микроскопом.",
     "23456", "10:00", "19:00", ["Профессиональная чистка зубов", "Лечение кариеса"]),
    ("Юсупова Нигора Алишеровна", "Невролог", 14,
     "Лечение головных болей и болей в спине без лишних назначений.",
     "1245", "09:00", "16:00", ["Консультация невролога"]),
]

DEMO_PAGES = [
    ("🎁 Акция: чек-ап «Здоровое сердце» −20%",
     "Консультация кардиолога + ЭКГ + биохимия крови.\n\n"
     "Обычная цена: 530 000 сум\nПо акции: <b>424 000 сум</b>\n\nДействует до конца месяца."),
    ("🧪 Как подготовиться к анализам",
     "• Кровь сдаётся утром натощак (8–12 часов без еды).\n"
     "• Можно пить чистую воду.\n"
     "• За сутки исключите алкоголь и интенсивные нагрузки.\n"
     "• Не курите за 1 час до сдачи."),
    ("❓ Частые вопросы",
     "<b>Нужна ли предоплата?</b>\nНет, оплата на месте наличными или картой.\n\n"
     "<b>Можно ли перенести запись?</b>\nДа, отмените запись в разделе «Мои записи» и выберите новое время.\n\n"
     "<b>Есть ли парковка?</b>\nДа, бесплатная парковка у входа."),
]


def db() -> aiosqlite.Connection:
    assert _db is not None, "DB is not initialised"
    return _db


async def init_db() -> None:
    global _db
    _db = await aiosqlite.connect(DB_PATH)
    _db.row_factory = aiosqlite.Row
    await _db.execute("PRAGMA foreign_keys = ON")
    await _db.executescript(SCHEMA)
    for k, v in DEFAULT_SETTINGS.items():
        await _db.execute("INSERT OR IGNORE INTO settings(key, value) VALUES (?, ?)", (k, v))
    cur = await _db.execute("SELECT COUNT(*) FROM categories")
    if (await cur.fetchone())[0] == 0:
        await _seed_demo()
    await _db.commit()


async def close_db() -> None:
    if _db:
        await _db.close()


async def _seed_demo() -> None:
    ids: dict[str, int] = {}
    for sort, (cat, services) in enumerate(DEMO.items()):
        cur = await db().execute("INSERT INTO categories(name, sort) VALUES (?, ?)", (cat, sort))
        for name, price, dur, desc in services:
            c = await db().execute(
                "INSERT INTO services(category_id, name, price, duration, description) VALUES (?,?,?,?,?)",
                (cur.lastrowid, name, price, dur, desc),
            )
            ids[name] = c.lastrowid
    for name, spec, exp, desc, days, ws, we, svcs in DEMO_DOCTORS:
        cur = await db().execute(
            "INSERT INTO doctors(name, specialty, experience, description, work_days, work_start, work_end)"
            " VALUES (?,?,?,?,?,?,?)",
            (name, spec, exp, desc, days, ws, we),
        )
        for s in svcs:
            await db().execute("INSERT INTO doctor_services VALUES (?, ?)", (cur.lastrowid, ids[s]))
    for title, text in DEMO_PAGES:
        await db().execute("INSERT INTO info_pages(title, text) VALUES (?, ?)", (title, text))


# ---------- generic helpers ----------
async def fetchall(sql: str, *args: Any) -> list[aiosqlite.Row]:
    cur = await db().execute(sql, args)
    return list(await cur.fetchall())


async def fetchone(sql: str, *args: Any) -> aiosqlite.Row | None:
    cur = await db().execute(sql, args)
    return await cur.fetchone()


async def execute(sql: str, *args: Any) -> int:
    cur = await db().execute(sql, args)
    await db().commit()
    return cur.lastrowid


async def scalar(sql: str, *args: Any) -> Any:
    row = await fetchone(sql, *args)
    return row[0] if row else None


# ---------- settings ----------
async def get_settings() -> dict[str, str]:
    return {r["key"]: r["value"] for r in await fetchall("SELECT key, value FROM settings")}


async def set_setting(key: str, value: str) -> None:
    await execute("INSERT OR REPLACE INTO settings(key, value) VALUES (?, ?)", key, value)


# ---------- admins ----------
async def is_admin(user_id: int) -> bool:
    from config import ADMIN_IDS, DEMO_MODE

    if DEMO_MODE or user_id in ADMIN_IDS:
        return True
    return await fetchone("SELECT 1 FROM admins WHERE user_id = ?", user_id) is not None


async def all_admin_ids() -> set[int]:
    from config import ADMIN_IDS

    rows = await fetchall("SELECT user_id FROM admins")
    return set(ADMIN_IDS) | {r["user_id"] for r in rows}


# ---------- users ----------
async def upsert_user(user_id: int, full_name: str, username: str | None) -> None:
    await execute(
        "INSERT INTO users(user_id, full_name, username, created_at) VALUES (?,?,?,?) "
        "ON CONFLICT(user_id) DO UPDATE SET full_name = excluded.full_name, username = excluded.username",
        user_id, full_name, username, now().isoformat(timespec="seconds"),
    )


async def save_patient(user_id: int, name: str, phone: str) -> None:
    await execute("UPDATE users SET patient_name = ?, phone = ? WHERE user_id = ?", name, phone, user_id)


# ---------- time & slots ----------
def now() -> datetime:
    return datetime.now(TZ).replace(tzinfo=None)


def _m(hhmm: str) -> int:
    h, m = hhmm.split(":")
    return int(h) * 60 + int(m)


async def free_slots(doctor: aiosqlite.Row, date: str, duration: int, step: int) -> list[str]:
    """Free start times (HH:MM) for a doctor on a date, for a service of given duration."""
    day = datetime.strptime(date, "%Y-%m-%d")
    if str(day.isoweekday()) not in (doctor["work_days"] or ""):
        return []
    busy = [
        (_m(r["time"]), _m(r["time"]) + r["duration"])
        for r in await fetchall(
            "SELECT time, duration FROM appointments WHERE doctor_id = ? AND date = ? "
            "AND status IN ('new', 'confirmed')",
            doctor["id"], date,
        )
    ]
    start, end = _m(doctor["work_start"]), _m(doctor["work_end"])
    current = now()
    min_start = -1
    if day.date() == current.date():
        min_start = current.hour * 60 + current.minute + 30  # не раньше чем через 30 минут
    elif day.date() < current.date():
        return []
    slots = []
    t = start
    while t + duration <= end:
        if t >= min_start and all(t + duration <= b0 or t >= b1 for b0, b1 in busy):
            slots.append(f"{t // 60:02d}:{t % 60:02d}")
        t += step
    return slots


def appt_datetime(row: aiosqlite.Row) -> datetime:
    return datetime.strptime(f"{row['date']} {row['time']}", "%Y-%m-%d %H:%M")


async def due_reminders() -> list[aiosqlite.Row]:
    """Appointments that need a reminder now: 24h before (or 2h before for short-notice bookings)."""
    rows = await fetchall(
        "SELECT a.*, d.name AS doctor, s.name AS service FROM appointments a "
        "LEFT JOIN doctors d ON d.id = a.doctor_id LEFT JOIN services s ON s.id = a.service_id "
        "WHERE a.status IN ('new', 'confirmed') AND a.reminded = 0"
    )
    result, cur = [], now()
    for r in rows:
        at = appt_datetime(r)
        created = datetime.fromisoformat(r["created_at"])
        lead = at - created
        if lead > timedelta(hours=26):
            remind_at = at - timedelta(hours=24)
        elif lead > timedelta(hours=3):
            remind_at = at - timedelta(hours=2)
        else:
            continue
        if remind_at <= cur < at:
            result.append(r)
    return result
