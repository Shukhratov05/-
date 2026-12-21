"""Shared helpers: formatting, keyboards, admin filter, message rendering."""
from __future__ import annotations

from datetime import datetime
from html import escape

from aiogram.exceptions import TelegramBadRequest
from aiogram.filters import BaseFilter
from aiogram.types import (
    CallbackQuery,
    InlineKeyboardButton,
    InlineKeyboardMarkup,
    KeyboardButton,
    Message,
    ReplyKeyboardMarkup,
)

import db

WEEKDAYS = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"]
MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля",
          "августа", "сентября", "октября", "ноября", "декабря"]

STATUS = {
    "new": "🕓 Ожидает подтверждения",
    "confirmed": "✅ Подтверждена",
    "cancelled": "❌ Отменена",
    "done": "🏁 Приём состоялся",
    "noshow": "🚫 Не пришёл",
}

# Main menu buttons
B_SERVICES = "🩺 Услуги и цены"
B_DOCTORS = "👨‍⚕️ Врачи"
B_BOOK = "📅 Записаться на приём"
B_MY = "🗓 Мои записи"
B_ABOUT = "🏥 О клинике"
B_CONTACTS = "📍 Контакты"
B_INFO = "🎁 Акции и полезное"
B_ADMIN = "⚙️ Админ-панель"
MENU_BUTTONS = {B_SERVICES, B_DOCTORS, B_BOOK, B_MY, B_ABOUT, B_CONTACTS, B_INFO, B_ADMIN}


def h(text: object) -> str:
    return escape(str(text or ""))


def money(value: int, currency: str) -> str:
    return f"{int(value):,}".replace(",", " ") + f" {currency}"


def human_date(date: str) -> str:
    d = datetime.strptime(date, "%Y-%m-%d")
    return f"{WEEKDAYS[d.weekday()]}, {d.day} {MONTHS[d.month - 1]}"


def short_date(d: datetime) -> str:
    return f"{WEEKDAYS[d.weekday()]} {d.day:02d}.{d.month:02d}"


def days_text(days: str) -> str:
    return ", ".join(WEEKDAYS[int(c) - 1] for c in sorted(set(days)) if c in "1234567") or "—"


def years(n: int) -> str:
    n = int(n or 0)
    if n % 10 == 1 and n % 100 != 11:
        word = "год"
    elif n % 10 in (2, 3, 4) and n % 100 not in (12, 13, 14):
        word = "года"
    else:
        word = "лет"
    return f"{n} {word}"


def kb(*rows: list[tuple[str, str]]) -> InlineKeyboardMarkup:
    """kb([("Text", "callback"), ...], [...]) -> inline keyboard. URL buttons: callback starting with http."""
    keyboard = []
    for row in rows:
        keyboard.append([
            InlineKeyboardButton(text=t, url=c) if c.startswith("http") else InlineKeyboardButton(text=t, callback_data=c)
            for t, c in row
        ])
    return InlineKeyboardMarkup(inline_keyboard=keyboard)


def grid(buttons: list[tuple[str, str]], cols: int = 2) -> list[list[tuple[str, str]]]:
    return [buttons[i:i + cols] for i in range(0, len(buttons), cols)]


def main_menu(admin: bool = False) -> ReplyKeyboardMarkup:
    rows = [
        [KeyboardButton(text=B_BOOK)],
        [KeyboardButton(text=B_SERVICES), KeyboardButton(text=B_DOCTORS)],
        [KeyboardButton(text=B_MY), KeyboardButton(text=B_INFO)],
        [KeyboardButton(text=B_ABOUT), KeyboardButton(text=B_CONTACTS)],
    ]
    if admin:
        rows.append([KeyboardButton(text=B_ADMIN)])
    return ReplyKeyboardMarkup(keyboard=rows, resize_keyboard=True, input_field_placeholder="Выберите раздел…")


class IsAdmin(BaseFilter):
    async def __call__(self, event: Message | CallbackQuery) -> bool:
        return await db.is_admin(event.from_user.id)


async def show(event: Message | CallbackQuery, text: str, markup: InlineKeyboardMarkup | None = None,
               photo: str | None = None) -> None:
    """Render a screen: edit the current message in place when possible, otherwise send a new one."""
    if isinstance(event, CallbackQuery):
        msg = event.message
        await event.answer()
        if photo is None and not msg.photo:
            try:
                await msg.edit_text(text, reply_markup=markup)
                return
            except TelegramBadRequest as e:
                if "not modified" in str(e):
                    return
        try:
            await msg.delete()
        except TelegramBadRequest:
            pass
        target = msg
    else:
        target = event
    if photo:
        try:
            await target.answer_photo(photo, caption=text[:1024], reply_markup=markup)
            return
        except TelegramBadRequest:
            pass
    await target.answer(text, reply_markup=markup)
