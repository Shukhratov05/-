"""Clinic Telegram bot — entry point."""
import asyncio
import logging

from aiogram import Bot, Dispatcher
from aiogram.client.default import DefaultBotProperties
from aiogram.enums import ParseMode
from aiogram.fsm.storage.memory import MemoryStorage
from aiogram.types import BotCommand

import db
from config import BOT_TOKEN
from handlers import admin, client
from utils import h, human_date, kb


async def reminders_loop(bot: Bot) -> None:
    """Every minute: remind patients about upcoming visits (24h before, or 2h for short-notice bookings)."""
    while True:
        try:
            settings = await db.get_settings()
            for r in await db.due_reminders():
                try:
                    await bot.send_message(
                        r["user_id"],
                        f"🔔 <b>Напоминание о приёме</b>\n\n📆 {human_date(r['date'])}, <b>{r['time']}</b>\n"
                        f"🩺 {h(r['service'])}\n👨‍⚕️ {h(r['doctor'])}\n🏠 {h(settings['address'])}\n\n"
                        "Вы придёте?",
                        reply_markup=kb([("✅ Да, приду", f"rm:ok:{r['id']}")],
                                        [("❌ Не смогу, отменить", f"rm:no:{r['id']}")]),
                    )
                except Exception as e:  # user blocked the bot etc.
                    logging.warning("reminder %s failed: %s", r["id"], e)
                await db.execute("UPDATE appointments SET reminded = 1 WHERE id = ?", r["id"])
        except Exception:
            logging.exception("reminders loop error")
        await asyncio.sleep(60)


async def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    if not BOT_TOKEN:
        raise SystemExit("Укажите BOT_TOKEN в файле .env (см. .env.example)")
    await db.init_db()
    bot = Bot(BOT_TOKEN, default=DefaultBotProperties(parse_mode=ParseMode.HTML))
    dp = Dispatcher(storage=MemoryStorage())
    dp.include_router(admin.router)   # admin first: it only reacts to admins
    dp.include_router(client.router)
    await bot.set_my_commands([
        BotCommand(command="start", description="Главное меню"),
        BotCommand(command="help", description="Как пользоваться ботом"),
        BotCommand(command="cancel", description="Отменить действие"),
        BotCommand(command="admin", description="Админ-панель (для клиники)"),
    ])
    task = asyncio.create_task(reminders_loop(bot))
    try:
        await dp.start_polling(bot)
    finally:
        task.cancel()
        await db.close_db()


if __name__ == "__main__":
    asyncio.run(main())
