"""Clinic Telegram bot — entry point."""
import asyncio
import logging
from typing import Any, Awaitable, Callable

from aiogram import BaseMiddleware, Bot, Dispatcher
from aiogram.client.default import DefaultBotProperties
from aiogram.enums import ParseMode
from aiogram.fsm.storage.memory import MemoryStorage
from aiogram.types import BotCommand, TelegramObject

import db
from config import BOT_TOKEN
from db import loc
from handlers import admin, client
from i18n import t
from utils import h, human_date, kb


class LangMiddleware(BaseMiddleware):
    """Puts the user's language ("ru" / "uz") into handler data as `lang`."""

    async def __call__(self, handler: Callable[[TelegramObject, dict[str, Any]], Awaitable[Any]],
                       event: TelegramObject, data: dict[str, Any]) -> Any:
        user = data.get("event_from_user")
        data["lang"] = (await db.user_lang(user.id) if user else None) or "ru"
        return await handler(event, data)


async def reminders_loop(bot: Bot) -> None:
    """Every minute: remind patients about upcoming visits (24h before, or 2h for short-notice bookings)."""
    while True:
        try:
            for r in await db.due_reminders():
                lang = r["lang"] or "ru"
                s = await db.get_settings(lang)
                try:
                    await bot.send_message(
                        r["user_id"],
                        t(lang, "reminder", date=human_date(r["date"], lang), time=r["time"],
                          svc=h(loc(r, "service", lang)), doc=h(r["doctor"]), address=h(s["address"])),
                        reply_markup=kb([(t(lang, "rm_btn_ok"), f"rm:ok:{r['id']}")],
                                        [(t(lang, "rm_btn_no"), f"rm:no:{r['id']}")]),
                    )
                except Exception as e:  # user blocked the bot etc.
                    logging.warning("reminder %s failed: %s", r["id"], e)
                await db.execute("UPDATE appointments SET reminded = 1 WHERE id = ?", r["id"])
            await morning_summary(bot)
        except Exception:
            logging.exception("reminders loop error")
        await asyncio.sleep(60)


MORNING_HOUR = 8


async def morning_summary(bot: Bot) -> None:
    """Once a day after 08:00: today's appointments per doctor for every admin."""
    now = db.now()
    today = now.strftime("%Y-%m-%d")
    if now.hour < MORNING_HOUR or (await db.get_settings()).get("last_summary") == today:
        return
    await db.set_setting("last_summary", today)
    rows = await db.fetchall(
        "SELECT d.name, COUNT(*) AS n, MIN(a.time) AS first FROM appointments a JOIN doctors d ON d.id = a.doctor_id "
        "WHERE a.date = ? AND a.status IN ('new','confirmed') GROUP BY d.id ORDER BY first", today)
    new = await db.scalar("SELECT COUNT(*) FROM appointments WHERE status = 'new' AND date >= ?", today)
    lines = "\n".join(f"👨‍⚕️ {h(r['name'])}: {r['n']} (с {r['first']})" for r in rows)
    for admin_id in await db.all_admin_ids():
        lang = await db.user_lang(admin_id) or "ru"
        text = t(lang, "a_morning", date=human_date(today, lang), n=sum(r["n"] for r in rows), new=new,
                 lines=("\n" + lines.replace("(с ", "(" if lang == "uz" else "(с ")) if lines else "")
        try:
            await bot.send_message(admin_id, text, reply_markup=kb([(t(lang, "a_btn_appts"), "a:ap")]))
        except Exception:
            pass


async def set_commands(bot: Bot) -> None:
    for lang, code in (("ru", None), ("uz", "uz")):
        await bot.set_my_commands(
            [BotCommand(command=c, description=t(lang, f"cmd_{c}")) for c in ("start", "lang", "help", "cancel", "admin")],
            language_code=code,
        )


def build_dispatcher() -> Dispatcher:
    dp = Dispatcher(storage=MemoryStorage())
    dp.message.outer_middleware(LangMiddleware())
    dp.callback_query.outer_middleware(LangMiddleware())
    dp.include_router(admin.router)   # admin first: it only reacts to admins
    dp.include_router(client.router)
    return dp


async def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    if not BOT_TOKEN:
        raise SystemExit("Укажите BOT_TOKEN в файле .env (см. .env.example)")
    await db.init_db()
    bot = Bot(BOT_TOKEN, default=DefaultBotProperties(parse_mode=ParseMode.HTML))
    dp = build_dispatcher()
    await set_commands(bot)
    task = asyncio.create_task(reminders_loop(bot))
    try:
        await dp.start_polling(bot)
    finally:
        task.cancel()
        await db.close_db()


if __name__ == "__main__":
    asyncio.run(main())
