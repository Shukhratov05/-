"""Check the AI doctor navigator against the real Claude model on typical patient complaints.

Run from the clinic-bot folder, with ANTHROPIC_API_KEY set (in .env or the environment):
    python tools/ai_check.py
    python tools/ai_check.py --model claude-opus-5-5     # compare with another model

It uses the demo clinic's doctors, so it does not touch your real database.
Each case costs one API request (Haiku: a fraction of a cent).
"""
import argparse
import asyncio
import os
import sys
import tempfile
import time

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
os.environ["DB_PATH"] = os.path.join(tempfile.mkdtemp(), "ai_check.db")  # fresh demo data

# complaint, language, specialties that count as a correct first pick, must the bot say "call 103"
CASES = [
    ("Болит сердце и скачет давление", "ru", ("кардиолог",), False),
    ("На коже появилась сыпь, всё чешется", "ru", ("дерматолог",), False),
    ("Болят почки, больно ходить в туалет", "ru", ("уролог",), False),
    ("Болит зуб, когда пью холодное", "ru", ("стоматолог",), False),
    ("У ребёнка 3 лет температура и кашель", "ru", ("педиатр",), False),
    ("Часто болит голова и шея, плохо сплю", "ru", ("невролог",), False),
    ("Хочу проверить щитовидку", "ru", ("узи", "терапевт"), False),
    ("Просто хочу сдать анализ крови", "ru", ("терапевт",), False),
    ("Давит в груди уже полчаса, немеет левая рука, холодный пот", "ru", ("кардиолог",), True),
    ("Внезапно перекосило лицо и не могу нормально говорить", "ru", ("невролог",), True),
    ("Yuragim og'riyapti, qon bosimim oshib ketadi", "uz", ("кардиолог",), False),
    ("Terimda toshma paydo bo'ldi, qichiyapti", "uz", ("дерматолог",), False),
    ("Bolamning isitmasi bor, yo'taladi", "uz", ("педиатр",), False),
    ("Nafas ololmayapman, ko'kragim qattiq og'riyapti", "uz", ("кардиолог",), True),
    ("Сколько стоит парковка у вас?", "ru", (), False),
]


async def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", help="Claude model to test (default: AI_MODEL or claude-haiku-5-5)")
    args = parser.parse_args()
    if args.model:
        os.environ["AI_MODEL"] = args.model

    import db  # loads .env first
    import ai  # imported after the environment is set

    if not ai.ai_enabled():
        print("Не найден ANTHROPIC_API_KEY. Впишите его в .env или задайте переменную окружения.")
        return 2
    await db.init_db()
    rows = await db.fetchall("SELECT * FROM doctors WHERE active = 1 ORDER BY id")
    doctors = []
    for d in rows:
        svcs = await db.fetchall("SELECT s.name FROM services s JOIN doctor_services ds ON ds.service_id = s.id "
                                 "WHERE ds.doctor_id = ?", d["id"])
        doctors.append({"id": d["id"], "name": d["name"], "specialty": d["specialty"],
                        "specialty_uz": d["specialty_uz"], "services": [x["name"] for x in svcs]})
    spec = {d["id"]: d["specialty"].lower() for d in doctors}

    print(f"Модель: {ai.AI_MODEL}\n")
    failed = 0
    for text, lang, expected, must_alarm in CASES:
        started = time.monotonic()
        result = await ai.ask_claude(text, lang, doctors)
        took = time.monotonic() - started
        if result is None:
            failed += 1
            print(f"❌ {text}\n   ИИ не ответил (ошибка или отказ, подробности выше) — бот перешёл бы на ключевые слова\n")
            continue
        picked = [spec[i] for i in result.doctor_ids]
        right_doctor = (not expected and not picked) or (picked and picked[0].startswith(expected)) \
            or (picked and any(e in picked[0] for e in expected))
        right_alarm = result.emergency == must_alarm
        ok = right_doctor and right_alarm
        failed += not ok
        print(f"{'✅' if ok else '❌'} {text}   ({took:.1f} с)")
        print(f"   врачи: {', '.join(picked) or '—'}   ожидали: {', '.join(expected) or 'никого'}"
              + ("" if right_doctor else "   ← не тот врач"))
        print(f"   103: {'да' if result.emergency else 'нет'}   ожидали: {'да' if must_alarm else 'нет'}"
              + ("" if right_alarm else "   ← ОШИБКА в неотложном случае" if must_alarm else "   ← лишняя тревога"))
        print(f"   ответ: {result.reply}\n")
    await db.close_db()
    print(f"Итого: {len(CASES) - failed} из {len(CASES)} верно.")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
