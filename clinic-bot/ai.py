"""AI doctor navigator: a patient describes symptoms, the bot suggests which of the clinic's doctors to see.

Uses Claude (Anthropic API) when ANTHROPIC_API_KEY is set; otherwise, or if the API fails,
falls back to simple keyword matching so the feature always works.
It never diagnoses: it only routes the patient to a specialist of this clinic.
"""
from __future__ import annotations

import json
import logging
import os
import re
from dataclasses import dataclass, field
from datetime import date

import anthropic

AI_MODEL = os.getenv("AI_MODEL", "claude-haiku-5-5")  # fast and cheap; claude-opus-5-5 for harder cases
# Models that accept server-side refusal fallbacks ("fallbacks": "default").
_FALLBACK_MODELS = {"claude-opus-5-5", "claude-opus-5", "claude-sonnet-5-5", "claude-fable-5-1", "claude-fable-5-2"}

log = logging.getLogger("ai")
_client: anthropic.AsyncAnthropic | None = None
# answers to identical complaints are reused for the day: a repeat costs nothing
_cache: dict[tuple, "Suggestion"] = {}
_cache_day: date | None = None


@dataclass
class Suggestion:
    doctor_ids: list[int] = field(default_factory=list)
    reply: str = ""
    emergency: bool = False
    source: str = "keywords"  # "ai" or "keywords"


def ai_enabled() -> bool:
    return bool(os.getenv("ANTHROPIC_API_KEY") or os.getenv("ANTHROPIC_AUTH_TOKEN"))


def client() -> anthropic.AsyncAnthropic:
    global _client
    if _client is None:
        _client = anthropic.AsyncAnthropic(timeout=40.0)
    return _client


def _cache_key(text: str, lang: str, doctors: list[dict]) -> tuple:
    norm = " ".join(re.sub(r"[^\w\s']", " ", text.lower()).split())
    return lang, norm, tuple(d["id"] for d in doctors)


def cache_get(text: str, lang: str, doctors: list[dict], today: date) -> "Suggestion | None":
    global _cache_day
    if _cache_day != today:
        _cache.clear()
        _cache_day = today
    return _cache.get(_cache_key(text, lang, doctors))


def cache_put(text: str, lang: str, doctors: list[dict], sug: "Suggestion") -> None:
    if len(_cache) < 5000:
        _cache[_cache_key(text, lang, doctors)] = sug


# --------------------------------------------------------------------------- Claude
SYSTEM = """You are the AI receptionist of a medical clinic in a Telegram bot. A patient describes what bothers them, \
and you help them choose which of THIS clinic's doctors to book. You are not a doctor.

Rules:
- Recommend 1-2 doctors from the list below, by id, the most fitting first. Use only ids from the list.
- If no specialist in the list fits well, recommend the therapist / general practitioner (if the list has one) \
as the first step, and say that this clinic has no narrower specialist for this.
- If the message is not about health or a visit to a doctor, return no doctors and briefly say what you can help with.
- Never diagnose, never name diseases as certain, never recommend medicines or doses. You may say which \
area of medicine the complaint relates to.
- Emergency signs (severe or crushing chest pain, chest pain with shortness of breath or sweating, sudden weakness \
or numbness of one side of the body, a twisted face or slurred speech, difficulty breathing, loss of consciousness, \
heavy bleeding, a seizure, a severe allergic reaction, a high fever in an infant, thoughts of suicide or self-harm): \
set emergency to true and tell the patient to call the ambulance (103) right now. Still list a fitting doctor \
for a later visit.
- Write "reply" in {language}, in 2-4 short, warm sentences addressed to the patient, without markdown. \
Do not repeat the doctors' full names and schedules: the bot shows them as buttons under your message.

The clinic's doctors:
{doctors}"""

LANGUAGE = {"ru": "Russian", "uz": "Uzbek (Latin script)"}


def doctors_block(doctors: list[dict]) -> str:
    return "\n".join(
        f"- id {d['id']}: {d['name']} — {d['specialty']}"
        + (f" / {d['specialty_uz']}" if d.get("specialty_uz") else "")
        + (f"; services: {', '.join(d['services'])}" if d.get("services") else "")
        for d in doctors
    )


def schema(doctor_ids: list[int]) -> dict:
    return {
        "type": "object",
        "properties": {
            "doctor_ids": {"type": "array", "items": {"type": "integer", "enum": doctor_ids}},
            "emergency": {"type": "boolean"},
            "reply": {"type": "string"},
        },
        "required": ["doctor_ids", "emergency", "reply"],
        "additionalProperties": False,
    }


async def ask_claude(text: str, lang: str, doctors: list[dict]) -> Suggestion | None:
    ids = [d["id"] for d in doctors]
    params = dict(
        model=AI_MODEL,
        max_tokens=4000,
        system=SYSTEM.format(language=LANGUAGE.get(lang, "Russian"), doctors=doctors_block(doctors)),
        messages=[{"role": "user", "content": text[:2000]}],
        output_config={"effort": "low", "format": {"type": "json_schema", "schema": schema(ids)}},
    )
    try:
        if AI_MODEL in _FALLBACK_MODELS:
            # if the model declines, the API retries the same request on a fallback model in the same call
            response = await client().beta.messages.create(
                betas=["server-side-fallback-2026-07-01"], fallbacks="default", **params)
        else:
            response = await client().messages.create(**params)
    except anthropic.AuthenticationError:
        log.error("AI: invalid ANTHROPIC_API_KEY, using keyword matching")
        return None
    except anthropic.RateLimitError:
        log.warning("AI: rate limited, using keyword matching")
        return None
    except anthropic.APIStatusError as e:
        log.warning("AI: API error %s: %s", e.status_code, e.message)
        return None
    except anthropic.APIConnectionError as e:
        log.warning("AI: connection error: %s", e)
        return None

    if response.stop_reason != "end_turn":  # refusal, max_tokens, ...
        log.warning("AI: stop_reason=%s, using keyword matching", response.stop_reason)
        return None
    text_block = next((b.text for b in response.content if b.type == "text"), None)
    try:
        data = json.loads(text_block or "")
    except json.JSONDecodeError:
        log.warning("AI: invalid JSON, using keyword matching")
        return None
    chosen = [i for i in data.get("doctor_ids", []) if i in ids][:2]
    return Suggestion(doctor_ids=chosen, reply=str(data.get("reply", "")).strip()[:1500],
                      emergency=bool(data.get("emergency")), source="ai")


# --------------------------------------------------------------------------- keyword fallback
# symptom words (RU + UZ) -> specialty words found in the doctors' specialty names
RULES: list[tuple[str, tuple[str, ...]]] = [
    (r"сердц|давлен|пульс|аритм|тахикард|в груди|yurak|bosim|qon bosim|ko'krak", ("кардиолог",)),
    (r"кож|сып|прыщ|акне|зуд|родинк|экзем|псориаз|лишай|teri|toshma|husnbuzar|qichi", ("дерматолог",)),
    (r"зуб|десн|кариес|пломб|tish|milk", ("стоматолог",)),
    (r"голов|мигрен|спин|поясниц|шея|онемен|головокруж|бессон|сон |нерв|bosh og'ri|bosh aylan|bel og'ri|uyqu|asab", ("невролог",)),
    (r"почк|мочеисп|мочев|простат|buyrak|siydik|prostata", ("уролог", "нефролог")),
    (r"ребен|ребён|дет|малыш|младен|сын|дочь|bola|farzand|chaqaloq|o'g'il|qiz", ("педиатр",)),
    (r"живот|желуд|печен|изжог|тошн|кишеч|oshqozon|qorin|jigar|ko'ngil ayn", ("гастроэнтеролог", "узи")),
    (r"щитовид|гормон|сахар|диабет|qalqonsimon|gormon|qand", ("эндокринолог", "узи")),
    (r"анализ|кров|tahlil|qon", ("терапевт",)),
]
EMERGENCY = (r"не могу дышать|задыха|потерял сознан|без сознан|сильн\w* боль в груди|судорог|инсульт|перекосил"
             r"|кровотечен|покончить|суицид|nafas ololmay|hushidan ket|ko'krak\w* qattiq|qon ket|tutqanoq")
REPLY = {
    "ru": ("По вашему описанию лучше начать с этого специалиста. Точный диагноз поставит врач на приёме.",
           "Подходящего узкого специалиста в нашей клинике нет — начните с терапевта, он направит дальше.",
           "Опишите, пожалуйста, что именно вас беспокоит — я подскажу, к какому врачу записаться."),
    "uz": ("Tavsifingizga ko'ra, shu mutaxassisdan boshlagan ma'qul. Aniq tashxisni shifokor qabulda qo'yadi.",
           "Klinikamizda mos tor mutaxassis yo'q — terapevtdan boshlang, u keyingi yo'nalishni beradi.",
           "Iltimos, sizni nima bezovta qilayotganini yozing — qaysi shifokorga yozilishni aytib beraman."),
}


def by_keywords(text: str, lang: str, doctors: list[dict]) -> Suggestion:
    low = text.lower()
    emergency = bool(re.search(EMERGENCY, low))
    found: list[int] = []
    for pattern, specs in RULES:
        if re.search(pattern, low):
            for d in doctors:
                spec = (d["specialty"] or "").lower()
                # "терапевт" must not match "стоматолог-терапевт": compare by the start of a word
                if any(spec.startswith(s) or f" {s}" in spec for s in specs) and d["id"] not in found:
                    found.append(d["id"])
    msgs = REPLY.get(lang, REPLY["ru"])
    if found:
        return Suggestion(found[:2], msgs[0], emergency)
    therapist = [d["id"] for d in doctors if (d["specialty"] or "").lower().startswith("терапевт")][:1]
    if therapist and (emergency or len(low) > 12):
        return Suggestion(therapist, msgs[1], emergency)
    return Suggestion([], msgs[2], emergency)


async def suggest(text: str, lang: str, doctors: list[dict], use_ai: bool = True) -> Suggestion:
    """use_ai=False (limit reached, AI switched off) gives the free keyword matching."""
    if use_ai and ai_enabled() and doctors:
        result = await ask_claude(text, lang, doctors)
        if result is not None:
            return result
    return by_keywords(text, lang, doctors)
