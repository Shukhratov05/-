import os
from zoneinfo import ZoneInfo

from dotenv import load_dotenv

load_dotenv()

BOT_TOKEN = os.getenv("BOT_TOKEN", "")
ADMIN_IDS = {
    int(x) for x in os.getenv("ADMIN_IDS", "").replace(" ", "").split(",") if x.strip().isdigit()
}
TZ = ZoneInfo(os.getenv("TIMEZONE", "Asia/Tashkent"))
DB_PATH = os.getenv("DB_PATH", "clinic.db")
SLOT_MINUTES = int(os.getenv("SLOT_MINUTES", "30"))
BOOKING_DAYS = int(os.getenv("BOOKING_DAYS", "14"))
# Демо-режим для показа клиентам: любой пользователь видит админ-панель и получает уведомления о своих записях
DEMO_MODE = os.getenv("DEMO_MODE", "0").lower() in ("1", "true", "yes")
