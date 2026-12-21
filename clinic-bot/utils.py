"""Shared helpers: formatting, keyboards, admin filter, message rendering."""
from __future__ import annotations

from datetime import datetime
from html import escape

from aiogram import F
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
from i18n import MONTHS, WEEKDAYS, both, t

MENU_KEYS = ("b_services", "b_doctors", "b_book", "b_my", "b_about", "b_contacts", "b_info", "b_lang", "b_admin",
             "b_ask", "b_ai")
MENU_BUTTONS = set().union(*(both(k) for k in MENU_KEYS))
STATUSES = ("new", "confirmed", "cancelled", "done", "noshow")


def menu(key: str):
    """Filter for a main-menu button in any language."""
    return F.text.in_(both(key))


def status(lang: str, value: str) -> str:
    return t(lang, f"st_{value}") if value in STATUSES else value


def h(text: object) -> str:
    return escape(str(text or ""), quote=False)


def money(value: int, currency: str) -> str:
    return f"{int(value or 0):,}".replace(",", " ") + f" {currency}"


def human_date(date: str, lang: str = "ru") -> str:
    d = datetime.strptime(date, "%Y-%m-%d")
    wd = WEEKDAYS[lang if lang == "uz" else "ru"][d.weekday()]
    if lang == "uz":
        return f"{wd}, {d.day}-{MONTHS['uz'][d.month - 1]}"
    return f"{wd}, {d.day} {MONTHS['ru'][d.month - 1]}"


def short_date(d: datetime, lang: str = "ru") -> str:
    return f"{WEEKDAYS[lang if lang == 'uz' else 'ru'][d.weekday()]} {d.day:02d}.{d.month:02d}"


def days_text(days: str, lang: str = "ru") -> str:
    names = WEEKDAYS[lang if lang == "uz" else "ru"]
    return ", ".join(names[int(c) - 1] for c in sorted(set(days or "")) if c in "1234567") or "—"


def years(n: int, lang: str = "ru") -> str:
    n = int(n or 0)
    if lang == "uz":
        return f"{n} yil"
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
            InlineKeyboardButton(text=t_, url=c) if c.startswith("http") else InlineKeyboardButton(text=t_, callback_data=c)
            for t_, c in row
        ])
    return InlineKeyboardMarkup(inline_keyboard=keyboard)


def grid(buttons: list[tuple[str, str]], cols: int = 2) -> list[list[tuple[str, str]]]:
    return [buttons[i:i + cols] for i in range(0, len(buttons), cols)]


def lang_kb() -> InlineKeyboardMarkup:
    return kb([("🇷🇺 Русский", "lang:ru"), ("🇺🇿 O'zbekcha", "lang:uz")])


def main_menu(lang: str, admin: bool = False) -> ReplyKeyboardMarkup:
    b = lambda key: KeyboardButton(text=t(lang, key))  # noqa: E731
    rows = [
        [b("b_book")],
        [b("b_ai")],
        [b("b_services"), b("b_doctors")],
        [b("b_my"), b("b_ask")],
        [b("b_info"), b("b_contacts")],
        [b("b_about"), b("b_lang")],
    ] + ([[b("b_admin")]] if admin else [])
    return ReplyKeyboardMarkup(keyboard=rows, resize_keyboard=True, input_field_placeholder=t(lang, "placeholder"))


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
