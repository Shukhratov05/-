"""SQLite storage: clinic info, services, doctors, appointments, users (RU + UZ content)."""
from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any

import aiosqlite

from config import DB_PATH, TZ

_db: aiosqlite.Connection | None = None
_lang_cache: dict[int, str] = {}

SCHEMA = """
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS admins (user_id INTEGER PRIMARY KEY);
CREATE TABLE IF NOT EXISTS users (
    user_id INTEGER PRIMARY KEY, full_name TEXT, username TEXT,
    patient_name TEXT, phone TEXT, created_at TEXT, lang TEXT
);
CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, name_uz TEXT DEFAULT '', sort INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS services (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
    name TEXT NOT NULL, name_uz TEXT DEFAULT '', description TEXT DEFAULT '', description_uz TEXT DEFAULT '',
    price INTEGER DEFAULT 0, duration INTEGER DEFAULT 30, active INTEGER DEFAULT 1
);
CREATE TABLE IF NOT EXISTS doctors (
    id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, specialty TEXT DEFAULT '',
    specialty_uz TEXT DEFAULT '', experience INTEGER DEFAULT 0, description TEXT DEFAULT '',
    description_uz TEXT DEFAULT '', photo_id TEXT,
    work_days TEXT DEFAULT '12345', work_start TEXT DEFAULT '09:00',
    work_end TEXT DEFAULT '18:00', active INTEGER DEFAULT 1
);
CREATE TABLE IF NOT EXISTS doctor_services (
    doctor_id INTEGER REFERENCES doctors(id) ON DELETE CASCADE,
    service_id INTEGER REFERENCES services(id) ON DELETE CASCADE,
    PRIMARY KEY (doctor_id, service_id)
);
CREATE TABLE IF NOT EXISTS info_pages (
    id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, text TEXT NOT NULL,
    title_uz TEXT DEFAULT '', text_uz TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS ai_usage (
    user_id INTEGER, day TEXT, n INTEGER DEFAULT 0, PRIMARY KEY (user_id, day)
);
CREATE TABLE IF NOT EXISTS reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT, appointment_id INTEGER UNIQUE, user_id INTEGER,
    doctor_id INTEGER, rating INTEGER, text TEXT DEFAULT '', created_at TEXT
);
CREATE TABLE IF NOT EXISTS doctor_days_off (
    doctor_id INTEGER REFERENCES doctors(id) ON DELETE CASCADE, date TEXT,
    PRIMARY KEY (doctor_id, date)
);
CREATE TABLE IF NOT EXISTS appointments (
    id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, doctor_id INTEGER,
    service_id INTEGER, date TEXT, time TEXT, duration INTEGER, price INTEGER,
    patient_name TEXT, phone TEXT, comment TEXT DEFAULT '',
    status TEXT DEFAULT 'new', created_at TEXT, reminded INTEGER DEFAULT 0
);
"""

# columns added in the bilingual version (for databases created by the first version)
MIGRATIONS = {
    "users": ["lang TEXT"],
    "categories": ["name_uz TEXT DEFAULT ''"],
    "services": ["name_uz TEXT DEFAULT ''", "description_uz TEXT DEFAULT ''"],
    "doctors": ["specialty_uz TEXT DEFAULT ''", "description_uz TEXT DEFAULT ''"],
    "info_pages": ["title_uz TEXT DEFAULT ''", "text_uz TEXT DEFAULT ''"],
}

# settings that have a separate Uzbek version stored under "<key>_uz"
TRANSLATABLE_SETTINGS = ("name", "about", "address", "work_hours", "currency", "welcome")

DEFAULT_SETTINGS = {
    "name": "Демо-клиника «Здоровье»",
    "name_uz": "«Salomatlik» demo-klinikasi",
    "about": (
        "Многопрофильная клиника для взрослых и детей.\n\n"
        "✅ Опытные врачи высшей категории\n"
        "✅ Современное диагностическое оборудование\n"
        "✅ Анализы без очередей, результаты онлайн\n"
        "✅ Удобная запись через Telegram 24/7"
    ),
    "about_uz": (
        "Kattalar va bolalar uchun ko'p tarmoqli klinika.\n\n"
        "✅ Oliy toifali tajribali shifokorlar\n"
        "✅ Zamonaviy diagnostika uskunalari\n"
        "✅ Navbatsiz tahlillar, natijalar onlayn\n"
        "✅ Telegram orqali 24/7 qulay yozilish"
    ),
    "address": "г. Ташкент, ул. Примерная, 1",
    "address_uz": "Toshkent sh., Namunaviy ko'chasi, 1",
    "phone": "+998 90 000-00-00",
    "work_hours": "Пн–Пт 08:00–20:00, Сб 09:00–15:00, Вс — выходной",
    "work_hours_uz": "Du–Ju 08:00–20:00, Sh 09:00–15:00, Ya — dam olish kuni",
    "website": "example.com",
    "instagram": "@demo_clinic",
    "currency": "сум",
    "currency_uz": "so'm",
    "welcome": "Здравствуйте! 👋 Я помогу узнать цены, выбрать врача и записаться на приём за 1 минуту.",
    "location": "41.311081,69.240562",
    "ai_on": "1",
    "ai_user_limit": "3",
    "ai_total_limit": "100",
    "last_summary": "",
    "welcome_uz": "Assalomu alaykum! 👋 Narxlarni bilish, shifokor tanlash va 1 daqiqada qabulga yozilishga yordam beraman.",
}

SETTING_KEYS = ("name", "about", "address", "phone", "work_hours", "website", "instagram", "location", "currency",
                "welcome")

# (ru name, uz name): [(ru, uz, price, minutes, ru description, uz description)]
DEMO = {
    ("Консультации врачей", "Shifokor qabullari"): [
        ("Консультация терапевта", "Terapevt qabuli", 150000, 30,
         "Первичный осмотр, сбор анамнеза, план обследования и лечения.",
         "Birlamchi ko'rik, anamnez yig'ish, tekshiruv va davolash rejasi."),
        ("Консультация кардиолога", "Kardiolog qabuli", 200000, 30,
         "Осмотр, оценка рисков, расшифровка ЭКГ и назначение лечения.",
         "Ko'rik, xavflarni baholash, EKG tahlili va davolash tayinlash."),
        ("Консультация педиатра", "Pediatr qabuli", 150000, 30,
         "Осмотр ребёнка, рекомендации по питанию, вакцинации и развитию.",
         "Bolani ko'rikdan o'tkazish, ovqatlanish, emlash va rivojlanish bo'yicha tavsiyalar."),
        ("Консультация невролога", "Nevrolog qabuli", 180000, 30,
         "Головные боли, боли в спине, нарушения сна, головокружения.",
         "Bosh og'rig'i, bel og'rig'i, uyqu buzilishi, bosh aylanishi."),
        ("Консультация дерматолога", "Dermatolog qabuli", 180000, 30,
         "Осмотр кожи и родинок (дерматоскопия), лечение акне и аллергических высыпаний.",
         "Teri va xollarni ko'rikdan o'tkazish (dermatoskopiya), husnbuzar va allergik toshmalarni davolash."),
        ("Консультация уролога", "Urolog qabuli", 180000, 30,
         "Почки и мочевыводящие пути, мужское здоровье. Направление на УЗИ и анализы.",
         "Buyraklar va siydik yo'llari, erkaklar salomatligi. UZI va tahlillarga yo'llanma."),
    ],
    ("Диагностика", "Diagnostika"): [
        ("ЭКГ с расшифровкой", "EKG (xulosa bilan)", 80000, 15,
         "Электрокардиограмма в покое, заключение в течение 15 минут.",
         "Tinch holatdagi elektrokardiogramma, xulosa 15 daqiqada."),
        ("УЗИ брюшной полости", "Qorin bo'shlig'i UZI", 180000, 30,
         "Печень, желчный пузырь, поджелудочная железа, селезёнка. Натощак.",
         "Jigar, o't pufagi, oshqozon osti bezi, taloq. Och qoringa."),
        ("УЗИ щитовидной железы", "Qalqonsimon bez UZI", 120000, 20,
         "Оценка размеров, структуры и узловых образований.",
         "O'lcham, tuzilish va tugunlarni baholash."),
    ],
    ("Анализы", "Tahlillar"): [
        ("Общий анализ крови", "Umumiy qon tahlili", 50000, 10,
         "Сдаётся натощак. Результат на следующий день в Telegram.",
         "Och qoringa topshiriladi. Natija ertasi kuni Telegramda."),
        ("Биохимия крови (базовая)", "Qon bioximiyasi (asosiy)", 250000, 10,
         "12 показателей: глюкоза, печёночные пробы, холестерин и др.",
         "12 ko'rsatkich: glyukoza, jigar sinamalari, xolesterin va boshqalar."),
        ("Витамин D", "D vitamini", 180000, 10,
         "Результат через 2 рабочих дня.", "Natija 2 ish kunida."),
    ],
    ("Стоматология", "Stomatologiya"): [
        ("Профессиональная чистка зубов", "Tishlarni professional tozalash", 300000, 60,
         "Ультразвук + Air Flow + полировка и фторирование.",
         "Ultratovush + Air Flow + sayqallash va ftorlash."),
        ("Лечение кариеса", "Kariesni davolash", 400000, 60,
         "С анестезией и световой пломбой.", "Og'riqsizlantirish va yorug'lik plombasi bilan."),
    ],
}

DEMO_DOCTORS = [
    ("Иванова Елена Сергеевна", "Терапевт", "Terapevt", 15,
     "Врач высшей категории. Ведёт пациентов с хроническими заболеваниями.",
     "Oliy toifali shifokor. Surunkali kasalliklari bor bemorlarni kuzatadi.",
     "123456", "08:00", "17:00", ["Консультация терапевта", "ЭКГ с расшифровкой"]),
    ("Каримов Азиз Рустамович", "Кардиолог", "Kardiolog", 12,
     "Кандидат медицинских наук. Специализация — гипертония и аритмии.",
     "Tibbiyot fanlari nomzodi. Ixtisosligi — gipertoniya va aritmiyalar.",
     "135", "10:00", "18:00", ["Консультация кардиолога", "ЭКГ с расшифровкой"]),
    ("Петрова Ольга Викторовна", "Педиатр", "Pediatr", 9,
     "Найдёт подход к любому ребёнку. Ведение детей с рождения.",
     "Har qanday bola bilan til topisha oladi. Bolalarni tug'ilganidan boshlab kuzatadi.",
     "12345", "09:00", "15:00", ["Консультация педиатра"]),
    ("Ахмедов Тимур Бахтиёрович", "Врач УЗИ-диагностики", "UZI-diagnostika shifokori", 11,
     "Экспертное УЗИ на аппарате экспертного класса.",
     "Ekspert darajadagi apparatda UZI tekshiruvi.",
     "123456", "08:00", "14:00", ["УЗИ брюшной полости", "УЗИ щитовидной железы"]),
    ("Смирнов Андрей Игоревич", "Стоматолог-терапевт", "Stomatolog-terapevt", 8,
     "Безболезненное лечение, работа с микроскопом.",
     "Og'riqsiz davolash, mikroskop bilan ishlash.",
     "23456", "10:00", "19:00", ["Профессиональная чистка зубов", "Лечение кариеса"]),
    ("Юсупова Нигора Алишеровна", "Невролог", "Nevrolog", 14,
     "Лечение головных болей и болей в спине без лишних назначений.",
     "Bosh va bel og'riqlarini ortiqcha dori-darmonlarsiz davolash.",
     "1245", "09:00", "16:00", ["Консультация невролога"]),
    ("Рахимова Дилноза Шавкатовна", "Дерматолог", "Dermatolog", 10,
     "Лечение акне, экземы и псориаза, проверка родинок дерматоскопом.",
     "Husnbuzar, ekzema va psoriazni davolash, xollarni dermatoskop bilan tekshirish.",
     "1246", "09:00", "17:00", ["Консультация дерматолога"]),
    ("Орлов Сергей Павлович", "Уролог", "Urolog", 16,
     "Заболевания почек и мочевыводящих путей, мужское здоровье.",
     "Buyrak va siydik yo'llari kasalliklari, erkaklar salomatligi.",
     "2345", "10:00", "18:00", ["Консультация уролога", "УЗИ брюшной полости"]),
]

DEMO_PAGES = [
    ("🎁 Акция: чек-ап «Здоровое сердце» −20%",
     "Консультация кардиолога + ЭКГ + биохимия крови.\n\n"
     "Обычная цена: 530 000 сум\nПо акции: <b>424 000 сум</b>\n\nДействует до конца месяца.",
     "🎁 Aksiya: «Sog'lom yurak» chek-api −20%",
     "Kardiolog qabuli + EKG + qon bioximiyasi.\n\n"
     "Oddiy narx: 530 000 so'm\nAksiyada: <b>424 000 so'm</b>\n\nOy oxirigacha amal qiladi."),
    ("🧪 Как подготовиться к анализам",
     "• Кровь сдаётся утром натощак (8–12 часов без еды).\n"
     "• Можно пить чистую воду.\n"
     "• За сутки исключите алкоголь и интенсивные нагрузки.\n"
     "• Не курите за 1 час до сдачи.",
     "🧪 Tahlillarga qanday tayyorlanish kerak",
     "• Qon ertalab och qoringa topshiriladi (8–12 soat ovqatsiz).\n"
     "• Toza suv ichish mumkin.\n"
     "• Bir kun oldin spirtli ichimlik va og'ir jismoniy yuklamalardan voz keching.\n"
     "• Topshirishdan 1 soat oldin chekmang."),
    ("❓ Частые вопросы",
     "<b>Нужна ли предоплата?</b>\nНет, оплата на месте наличными или картой.\n\n"
     "<b>Можно ли перенести запись?</b>\nДа, отмените запись в разделе «Мои записи» и выберите новое время.\n\n"
     "<b>Есть ли парковка?</b>\nДа, бесплатная парковка у входа.",
     "❓ Ko'p beriladigan savollar",
     "<b>Oldindan to'lov kerakmi?</b>\nYo'q, to'lov joyida naqd yoki karta orqali.\n\n"
     "<b>Yozuvni ko'chirish mumkinmi?</b>\nHa, «Mening yozuvlarim» bo'limida yozuvni bekor qiling va yangi vaqtni tanlang.\n\n"
     "<b>Avtoturargoh bormi?</b>\nHa, kirish oldida bepul avtoturargoh bor."),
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
    await _migrate()
    for k, v in DEFAULT_SETTINGS.items():
        await _db.execute("INSERT OR IGNORE INTO settings(key, value) VALUES (?, ?)", (k, v))
    cur = await _db.execute("SELECT COUNT(*) FROM categories")
    if (await cur.fetchone())[0] == 0:
        await _seed_demo()
    await _fill_demo_translations()
    await _db.commit()


async def close_db() -> None:
    if _db:
        await _db.close()


async def _migrate() -> None:
    for table, columns in MIGRATIONS.items():
        cur = await db().execute(f"PRAGMA table_info({table})")
        existing = {r["name"] for r in await cur.fetchall()}
        for col in columns:
            if col.split()[0] not in existing:
                await db().execute(f"ALTER TABLE {table} ADD COLUMN {col}")


async def _seed_demo() -> None:
    ids: dict[str, int] = {}
    for sort, ((cat, cat_uz), services) in enumerate(DEMO.items()):
        cur = await db().execute("INSERT INTO categories(name, name_uz, sort) VALUES (?, ?, ?)", (cat, cat_uz, sort))
        for name, name_uz, price, dur, desc, desc_uz in services:
            c = await db().execute(
                "INSERT INTO services(category_id, name, name_uz, price, duration, description, description_uz) "
                "VALUES (?,?,?,?,?,?,?)",
                (cur.lastrowid, name, name_uz, price, dur, desc, desc_uz),
            )
            ids[name] = c.lastrowid
    for name, spec, spec_uz, exp, desc, desc_uz, days, ws, we, svcs in DEMO_DOCTORS:
        cur = await db().execute(
            "INSERT INTO doctors(name, specialty, specialty_uz, experience, description, description_uz, "
            "work_days, work_start, work_end) VALUES (?,?,?,?,?,?,?,?,?)",
            (name, spec, spec_uz, exp, desc, desc_uz, days, ws, we),
        )
        for s in svcs:
            await db().execute("INSERT INTO doctor_services VALUES (?, ?)", (cur.lastrowid, ids[s]))
    for title, text, title_uz, text_uz in DEMO_PAGES:
        await db().execute("INSERT INTO info_pages(title, text, title_uz, text_uz) VALUES (?, ?, ?, ?)",
                           (title, text, title_uz, text_uz))


async def _fill_demo_translations() -> None:
    """Databases from the Russian-only version: add Uzbek texts to untouched demo records."""
    q = "UPDATE {t} SET {set} WHERE {key} = ? AND COALESCE({probe}, '') = ''"
    for (cat, cat_uz), services in DEMO.items():
        await db().execute(q.format(t="categories", set="name_uz = ?", key="name", probe="name_uz"), (cat_uz, cat))
        for name, name_uz, _, _, desc, desc_uz in services:
            await db().execute(q.format(t="services", set="name_uz = ?, description_uz = ?", key="name",
                                        probe="name_uz"), (name_uz, desc_uz, name))
    for name, _, spec_uz, _, _, desc_uz, *_ in DEMO_DOCTORS:
        await db().execute(q.format(t="doctors", set="specialty_uz = ?, description_uz = ?", key="name",
                                    probe="specialty_uz"), (spec_uz, desc_uz, name))
    for title, _, title_uz, text_uz in DEMO_PAGES:
        await db().execute(q.format(t="info_pages", set="title_uz = ?, text_uz = ?", key="title",
                                    probe="title_uz"), (title_uz, text_uz, title))


def loc(row: Any, field: str, lang: str) -> str:
    """Localized value of a content field: the Uzbek version if present, otherwise Russian."""
    if lang == "uz":
        try:
            value = row[f"{field}_uz"]
        except (IndexError, KeyError):
            value = None
        if value:
            return value
    return row[field] or ""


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
async def get_settings(lang: str = "ru") -> dict[str, str]:
    """Clinic settings; for lang="uz" translatable keys use their Uzbek version when it is filled in."""
    s = {r["key"]: r["value"] for r in await fetchall("SELECT key, value FROM settings")}
    if lang == "uz":
        for key in TRANSLATABLE_SETTINGS:
            if s.get(f"{key}_uz"):
                s[key] = s[f"{key}_uz"]
    return s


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


async def user_lang(user_id: int) -> str | None:
    if user_id not in _lang_cache:
        row = await fetchone("SELECT lang FROM users WHERE user_id = ?", user_id)
        if not row or not row["lang"]:
            return None
        _lang_cache[user_id] = row["lang"]
    return _lang_cache[user_id]


async def set_user_lang(user_id: int, lang: str) -> None:
    await execute("UPDATE users SET lang = ? WHERE user_id = ?", lang, user_id)
    _lang_cache[user_id] = lang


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
    if await fetchone("SELECT 1 FROM doctor_days_off WHERE doctor_id = ? AND date = ?", doctor["id"], date):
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


async def doctor_rating(doctor_id: int | None = None) -> tuple[str, int]:
    """Average rating ("4.8") and number of reviews, for one doctor or the whole clinic."""
    where, args = ("WHERE doctor_id = ?", (doctor_id,)) if doctor_id else ("", ())
    row = await fetchone(f"SELECT AVG(rating) AS avg, COUNT(*) AS n FROM reviews {where}", *args)
    return (f"{row['avg']:.1f}" if row["n"] else "—"), row["n"]


async def ai_used(day: str, user_id: int | None = None) -> int:
    if user_id is None:
        return await scalar("SELECT COALESCE(SUM(n), 0) FROM ai_usage WHERE day = ?", day)
    return await scalar("SELECT COALESCE(SUM(n), 0) FROM ai_usage WHERE day = ? AND user_id = ?", day, user_id)


async def ai_consume(user_id: int, day: str, user_limit: int, total_limit: int) -> bool:
    """Take one AI request from the patient's and the clinic's daily allowance; False if either is used up."""
    if await ai_used(day, user_id) >= user_limit or await ai_used(day) >= total_limit:
        return False
    await execute("INSERT INTO ai_usage(user_id, day, n) VALUES (?, ?, 1) "
                  "ON CONFLICT(user_id, day) DO UPDATE SET n = n + 1", user_id, day)
    return True


async def ai_refund(user_id: int, day: str) -> None:
    """Give the request back when the AI did not answer (error, refusal): the patient paid nothing."""
    await execute("UPDATE ai_usage SET n = MAX(n - 1, 0) WHERE user_id = ? AND day = ?", user_id, day)


def stars(n: int) -> str:
    return "⭐" * int(n)


def appt_datetime(row: aiosqlite.Row) -> datetime:
    return datetime.strptime(f"{row['date']} {row['time']}", "%Y-%m-%d %H:%M")


async def due_reminders() -> list[aiosqlite.Row]:
    """Appointments that need a reminder now: 24h before (or 2h before for short-notice bookings)."""
    rows = await fetchall(
        "SELECT a.*, d.name AS doctor, s.name AS service, s.name_uz AS service_uz, u.lang FROM appointments a "
        "LEFT JOIN doctors d ON d.id = a.doctor_id LEFT JOIN services s ON s.id = a.service_id "
        "LEFT JOIN users u ON u.user_id = a.user_id "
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
