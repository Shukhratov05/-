"""Interface texts in Russian and Uzbek (Latin script). Usage: t(lang, "key", **params)."""
from __future__ import annotations

LANGS = ("ru", "uz")

T: dict[str, tuple[str, str]] = {
    # ------------------------------------------------------------------ language
    "choose_lang": ("🌐 Выберите язык / Tilni tanlang:", "🌐 Выберите язык / Tilni tanlang:"),
    "lang_set": ("✅ Язык: Русский", "✅ Til: O'zbekcha"),

    # ------------------------------------------------------------------ main menu
    "b_book": ("📅 Записаться на приём", "📅 Qabulga yozilish"),
    "b_services": ("🩺 Услуги и цены", "🩺 Xizmatlar va narxlar"),
    "b_doctors": ("👨‍⚕️ Врачи", "👨‍⚕️ Shifokorlar"),
    "b_my": ("🗓 Мои записи", "🗓 Mening yozuvlarim"),
    "b_info": ("🎁 Акции и полезное", "🎁 Aksiyalar va foydali"),
    "b_about": ("🏥 О клинике", "🏥 Klinika haqida"),
    "b_contacts": ("📍 Контакты", "📍 Kontaktlar"),
    "b_lang": ("🌐 Язык / Til", "🌐 Til / Язык"),
    "b_admin": ("⚙️ Админ-панель", "⚙️ Admin panel"),
    "placeholder": ("Выберите раздел…", "Bo'limni tanlang…"),

    # ------------------------------------------------------------------ common
    "start": ("<b>{name}</b>\n\n{welcome}\n\nВыберите нужный раздел в меню ниже 👇",
              "<b>{name}</b>\n\n{welcome}\n\nQuyidagi menyudan kerakli bo'limni tanlang 👇"),
    "start_admin": ("\n\n<i>Вы администратор — управление ботом в разделе «{btn}».</i>",
                    "\n\n<i>Siz administratorsiz — botni boshqarish «{btn}» bo'limida.</i>"),
    "cancelled": ("Действие отменено.", "Amal bekor qilindi."),
    "help": ("ℹ️ <b>Как пользоваться ботом</b>\n\n"
             "• <b>Услуги и цены</b> — прайс-лист по направлениям\n"
             "• <b>Врачи</b> — специалисты, опыт и график\n"
             "• <b>Записаться</b> — выберите услугу или врача, дату и время\n"
             "• <b>Мои записи</b> — просмотр и отмена записей\n\n"
             "Команды: /start — главное меню, /lang — язык, /cancel — отменить действие",
             "ℹ️ <b>Botdan qanday foydalanish</b>\n\n"
             "• <b>Xizmatlar va narxlar</b> — yo'nalishlar bo'yicha narxlar\n"
             "• <b>Shifokorlar</b> — mutaxassislar, tajriba va ish jadvali\n"
             "• <b>Yozilish</b> — xizmat yoki shifokorni, sana va vaqtni tanlang\n"
             "• <b>Mening yozuvlarim</b> — yozuvlarni ko'rish va bekor qilish\n\n"
             "Buyruqlar: /start — bosh menyu, /lang — til, /cancel — amalni bekor qilish"),
    "fallback": ("Выберите раздел в меню ниже 👇", "Quyidagi menyudan bo'limni tanlang 👇"),
    "back": ("⬅️ Назад", "⬅️ Orqaga"),
    "unavailable": ("Недоступно", "Mavjud emas"),
    "minutes": ("мин", "daqiqa"),
    "today": ("Сегодня", "Bugun"),
    "tomorrow": ("Завтра", "Ertaga"),
    "no": ("Нет", "Yo'q"),

    # ------------------------------------------------------------------ about / contacts
    "about": ("🏥 <b>{name}</b>\n\n{about}\n\n👨‍⚕️ Врачей: <b>{docs}</b>   🩺 Услуг: <b>{svcs}</b>\n🕘 {hours}",
              "🏥 <b>{name}</b>\n\n{about}\n\n👨‍⚕️ Shifokorlar: <b>{docs}</b>   🩺 Xizmatlar: <b>{svcs}</b>\n🕘 {hours}"),
    "btn_contacts": ("📍 Контакты и адрес", "📍 Kontaktlar va manzil"),
    "btn_book_short": ("📅 Записаться", "📅 Yozilish"),
    "contacts_title": ("📍 <b>Контакты</b>\n", "📍 <b>Kontaktlar</b>\n"),
    "c_address": ("🏠 Адрес: {v}", "🏠 Manzil: {v}"),
    "c_phone": ("📞 Телефон: {v}", "📞 Telefon: {v}"),
    "c_hours": ("🕘 Режим работы: {v}", "🕘 Ish vaqti: {v}"),
    "c_site": ("🌐 Сайт: {v}", "🌐 Sayt: {v}"),
    "c_instagram": ("📸 Instagram: {v}", "📸 Instagram: {v}"),

    # ------------------------------------------------------------------ services
    "cats_title": ("🩺 <b>Услуги и цены</b>\n\nВыберите направление:",
                   "🩺 <b>Xizmatlar va narxlar</b>\n\nYo'nalishni tanlang:"),
    "btn_price": ("🔎 Весь прайс-лист", "🔎 To'liq narxlar ro'yxati"),
    "price_title": ("📋 <b>Прайс-лист</b>", "📋 <b>Narxlar ro'yxati</b>"),
    "other": ("Другое", "Boshqa"),
    "all_cats": ("⬅️ Все направления", "⬅️ Barcha yo'nalishlar"),
    "empty_section": ("Раздел пуст", "Bo'lim bo'sh"),
    "cat_title": ("🩺 <b>{name}</b>\n\nВыберите услугу, чтобы увидеть подробности и записаться:",
                  "🩺 <b>{name}</b>\n\nTafsilotlarni ko'rish va yozilish uchun xizmatni tanlang:"),
    "svc_unavailable": ("Услуга недоступна", "Xizmat mavjud emas"),
    "svc_card": ("🩺 <b>{name}</b>\n\n{desc}\n\n💰 Стоимость: <b>{price}</b>\n⏱ Длительность: ~{dur} мин",
                 "🩺 <b>{name}</b>\n\n{desc}\n\n💰 Narxi: <b>{price}</b>\n⏱ Davomiyligi: ~{dur} daqiqa"),
    "svc_doctors": ("\n\n👨‍⚕️ <b>Выполняют:</b>\n", "\n\n👨‍⚕️ <b>Bajaradi:</b>\n"),
    "btn_book_svc": ("📅 Записаться на эту услугу", "📅 Ushbu xizmatga yozilish"),

    # ------------------------------------------------------------------ doctors
    "docs_title": ("👨‍⚕️ <b>Наши врачи</b>\n\nВыберите специалиста:",
                   "👨‍⚕️ <b>Bizning shifokorlar</b>\n\nMutaxassisni tanlang:"),
    "doc_unavailable": ("Врач недоступен", "Shifokor mavjud emas"),
    "doc_card": ("👨‍⚕️ <b>{name}</b>\n<i>{spec}</i>\n\n🎓 Стаж: {exp}\n🗓 Приём: {days}, {start}–{end}",
                 "👨‍⚕️ <b>{name}</b>\n<i>{spec}</i>\n\n🎓 Tajriba: {exp}\n🗓 Qabul: {days}, {start}–{end}"),
    "doc_services": ("\n\n💰 <b>Услуги и цены:</b>\n", "\n\n💰 <b>Xizmatlar va narxlar:</b>\n"),
    "btn_book_doc": ("📅 Записаться к врачу", "📅 Shifokorga yozilish"),
    "all_docs": ("⬅️ Все врачи", "⬅️ Barcha shifokorlar"),

    # ------------------------------------------------------------------ info pages
    "pages_title": ("🎁 <b>Акции и полезная информация</b>", "🎁 <b>Aksiyalar va foydali ma'lumotlar</b>"),
    "pages_empty": ("Пока здесь пусто 🙂", "Hozircha bu yerda bo'sh 🙂"),
    "page_deleted": ("Страница удалена", "Sahifa o'chirilgan"),

    # ------------------------------------------------------------------ booking
    "book_start": ("📅 <b>Запись на приём</b>\n\nКак удобнее выбрать?",
                   "📅 <b>Qabulga yozilish</b>\n\nQanday tanlash qulay?"),
    "by_service": ("🩺 По услуге", "🩺 Xizmat bo'yicha"),
    "by_doctor": ("👨‍⚕️ По врачу", "👨‍⚕️ Shifokor bo'yicha"),
    "no_doctors": ("Нет доступных врачей", "Mavjud shifokorlar yo'q"),
    "choose_doctor": ("👨‍⚕️ Выберите врача:", "👨‍⚕️ Shifokorni tanlang:"),
    "no_services": ("У врача нет доступных услуг", "Shifokorda mavjud xizmatlar yo'q"),
    "choose_service": ("🩺 Выберите услугу:", "🩺 Xizmatni tanlang:"),
    "choose_date": ("📆 Выберите дату (число — свободные окна):",
                    "📆 Sanani tanlang (raqam — bo'sh vaqtlar soni):"),
    "no_dates": ("😔 Свободного времени на ближайшие дни нет. Позвоните нам — постараемся помочь.",
                 "😔 Yaqin kunlarda bo'sh vaqt yo'q. Bizga qo'ng'iroq qiling — yordam berishga harakat qilamiz."),
    "choose_time": ("🕘 Выберите время:", "🕘 Vaqtni tanlang:"),
    "other_date": ("⬅️ Другая дата", "⬅️ Boshqa sana"),
    "use_saved": ("Записать на ваши данные?\n\n👤 {name}\n📞 {phone}",
                  "Sizning ma'lumotlaringiz bilan yozilsinmi?\n\n👤 {name}\n📞 {phone}"),
    "yes_correct": ("✅ Да, всё верно", "✅ Ha, hammasi to'g'ri"),
    "other_data": ("✏️ Указать другие данные", "✏️ Boshqa ma'lumot kiritish"),
    "ask_name": ("👤 Напишите <b>имя и фамилию</b> пациента:", "👤 Bemorning <b>ism va familiyasini</b> yozing:"),
    "bad_name": ("Пожалуйста, введите корректное имя.", "Iltimos, to'g'ri ism kiriting."),
    "ask_phone": ("📞 Отправьте номер телефона кнопкой ниже или напишите вручную:",
                  "📞 Telefon raqamingizni quyidagi tugma orqali yuboring yoki qo'lda yozing:"),
    "send_phone": ("📱 Отправить мой номер", "📱 Raqamimni yuborish"),
    "bad_phone": ("Номер не похож на телефон. Пример: +998 90 123-45-67",
                  "Bu telefon raqamiga o'xshamaydi. Namuna: +998 90 123-45-67"),
    "thanks": ("Спасибо!", "Rahmat!"),
    "ask_comment": ("💬 Опишите кратко жалобы или пожелания (необязательно):",
                    "💬 Shikoyat yoki istaklaringizni qisqacha yozing (ixtiyoriy):"),
    "skip": ("➡️ Пропустить", "➡️ O'tkazib yuborish"),
    "summary": ("📝 <b>Проверьте запись</b>\n\n", "📝 <b>Yozuvni tekshiring</b>\n\n"),
    "btn_confirm": ("✅ Подтвердить запись", "✅ Yozuvni tasdiqlash"),
    "btn_abort": ("❌ Отмена", "❌ Bekor qilish"),
    "aborted": ("Запись отменена. Вы можете записаться в любое время 🙂",
                "Yozuv bekor qilindi. Istalgan vaqtda yozilishingiz mumkin 🙂"),
    "slot_taken": ("😔 К сожалению, это время только что заняли. Выберите другое:",
                   "😔 Afsuski, bu vaqt hozirgina band qilindi. Boshqasini tanlang:"),
    "btn_other_time": ("📆 Выбрать другое время", "📆 Boshqa vaqtni tanlash"),
    "booked": ("🎉 <b>Вы записаны!</b> Номер записи: #{id}\n\n🩺 {svc}\n👨‍⚕️ {doc}\n📆 {date}, <b>{time}</b>\n"
               "🏠 {address}\n\nАдминистратор подтвердит запись, а мы напомним о визите заранее 🔔",
               "🎉 <b>Siz yozildingiz!</b> Yozuv raqami: #{id}\n\n🩺 {svc}\n👨‍⚕️ {doc}\n📆 {date}, <b>{time}</b>\n"
               "🏠 {address}\n\nAdministrator yozuvni tasdiqlaydi, biz esa tashrif haqida oldindan eslatamiz 🔔"),
    "demo_admin_view": ("<i>👀 Демо: так администратор клиники видит новую запись</i>\n\n",
                        "<i>👀 Demo: klinika administratori yangi yozuvni shunday ko'radi</i>\n\n"),

    # ------------------------------------------------------------------ my appointments
    "no_upcoming": ("🗓 У вас нет предстоящих записей.", "🗓 Sizda kelgusi yozuvlar yo'q."),
    "my_title": ("🗓 <b>Ваши предстоящие записи</b>\n", "🗓 <b>Kelgusi yozuvlaringiz</b>\n"),
    "btn_cancel_n": ("❌ Отменить #{id}", "❌ #{id} ni bekor qilish"),
    "btn_new_booking": ("📅 Новая запись", "📅 Yangi yozuv"),
    "cancel_ask": ("Точно отменить запись #{id}?", "#{id} yozuvni rostdan ham bekor qilasizmi?"),
    "yes_cancel": ("Да, отменить", "Ha, bekor qilish"),
    "not_found": ("Запись не найдена", "Yozuv topilmadi"),
    "cancelled_ok": ("Запись отменена", "Yozuv bekor qilindi"),
    "cancelled_prefix": ("✅ Запись отменена.\n\n", "✅ Yozuv bekor qilindi.\n\n"),
    "not_actual": ("Запись уже неактуальна", "Yozuv endi dolzarb emas"),

    # ------------------------------------------------------------------ reminders
    "reminder": ("🔔 <b>Напоминание о приёме</b>\n\n📆 {date}, <b>{time}</b>\n🩺 {svc}\n👨‍⚕️ {doc}\n🏠 {address}\n\n"
                 "Вы придёте?",
                 "🔔 <b>Qabul haqida eslatma</b>\n\n📆 {date}, <b>{time}</b>\n🩺 {svc}\n👨‍⚕️ {doc}\n🏠 {address}\n\n"
                 "Kelasizmi?"),
    "rm_btn_ok": ("✅ Да, приду", "✅ Ha, kelaman"),
    "rm_btn_no": ("❌ Не смогу, отменить", "❌ Kela olmayman, bekor qilish"),
    "rm_ok": ("Отлично! Ждём вас {date} в {time} 🙌", "Ajoyib! Sizni {date} kuni soat {time} da kutamiz 🙌"),
    "rm_no": ("Запись отменена. Будем рады видеть вас в другой раз!",
              "Yozuv bekor qilindi. Sizni boshqa safar ko'rishdan xursand bo'lamiz!"),
    "btn_book_again": ("📅 Записаться снова", "📅 Qayta yozilish"),

    # ------------------------------------------------------------------ notifications to patients
    "notify_confirmed": ("✅ Ваша запись <b>#{id}</b> подтверждена!\n\n🩺 {svc}\n👨‍⚕️ {doc}\n📆 {date}, <b>{time}</b>\n\n"
                         "Ждём вас! 🙌",
                         "✅ <b>#{id}</b> yozuvingiz tasdiqlandi!\n\n🩺 {svc}\n👨‍⚕️ {doc}\n📆 {date}, <b>{time}</b>\n\n"
                         "Sizni kutamiz! 🙌"),
    "notify_cancelled": ("❌ К сожалению, запись #{id} на {date} {time} отменена клиникой.\n"
                         "Пожалуйста, выберите другое время или позвоните нам.",
                         "❌ Afsuski, {date} {time} dagi #{id} yozuv klinika tomonidan bekor qilindi.\n"
                         "Iltimos, boshqa vaqtni tanlang yoki bizga qo'ng'iroq qiling."),

    # ------------------------------------------------------------------ statuses
    "st_new": ("🕓 Ожидает подтверждения", "🕓 Tasdiqlash kutilmoqda"),
    "st_confirmed": ("✅ Подтверждена", "✅ Tasdiqlangan"),
    "st_cancelled": ("❌ Отменена", "❌ Bekor qilingan"),
    "st_done": ("🏁 Приём состоялся", "🏁 Qabul bo'lib o'tdi"),
    "st_noshow": ("🚫 Не пришёл", "🚫 Kelmadi"),

    # ------------------------------------------------------------------ notifications to admins
    "adm_new_booking": ("🔔 <b>Новая запись!</b>\n\n", "🔔 <b>Yangi yozuv!</b>\n\n"),
    "adm_patient_cancelled": ("⚠️ Пациент отменил запись #{id}: {date} {time}, {name}",
                              "⚠️ Bemor #{id} yozuvni bekor qildi: {date} {time}, {name}"),
    "adm_rm_ok": ("✅ Пациент подтвердил визит по записи #{id} ({date} {time})",
                  "✅ Bemor #{id} yozuv bo'yicha tashrifni tasdiqladi ({date} {time})"),
    "adm_rm_no": ("⚠️ Пациент отменил запись #{id} после напоминания ({date} {time})",
                  "⚠️ Bemor eslatmadan so'ng #{id} yozuvni bekor qildi ({date} {time})"),
    "adm_patient_lang": ("🌐 Язык пациента: {v}", "🌐 Bemor tili: {v}"),

    # ================================================================== ADMIN PANEL
    "a_home": ("⚙️ <b>Админ-панель</b>\n\n📅 Записей сегодня: <b>{today}</b>\n🕓 Ожидают подтверждения: <b>{new}</b>\n\n"
               "Выберите раздел:",
               "⚙️ <b>Admin panel</b>\n\n📅 Bugungi yozuvlar: <b>{today}</b>\n🕓 Tasdiqlash kutmoqda: <b>{new}</b>\n\n"
               "Bo'limni tanlang:"),
    "a_btn_appts": ("📅 Записи", "📅 Yozuvlar"),
    "a_btn_stats": ("📊 Статистика", "📊 Statistika"),
    "a_btn_services": ("🩺 Услуги и цены", "🩺 Xizmatlar va narxlar"),
    "a_btn_doctors": ("👨‍⚕️ Врачи", "👨‍⚕️ Shifokorlar"),
    "a_btn_clinic": ("🏥 О клинике", "🏥 Klinika haqida"),
    "a_btn_pages": ("🎁 Акции и страницы", "🎁 Aksiyalar va sahifalar"),
    "a_btn_broadcast": ("📢 Рассылка", "📢 Xabar tarqatish"),
    "a_btn_admins": ("👥 Администраторы", "👥 Administratorlar"),
    "a_to_home": ("🏠 В админ-панель", "🏠 Admin panelga"),

    # appointments
    "a_appt": ("📋 <b>Запись #{id}</b>\n{status}\n\n📆 {date}, <b>{time}</b>\n🩺 {svc} · {price}\n👨‍⚕️ {doc}\n\n"
               "👤 {name}\n📞 {phone}",
               "📋 <b>Yozuv #{id}</b>\n{status}\n\n📆 {date}, <b>{time}</b>\n🩺 {svc} · {price}\n👨‍⚕️ {doc}\n\n"
               "👤 {name}\n📞 {phone}"),
    "a_appt_not_found": ("Запись не найдена", "Yozuv topilmadi"),
    "a_confirm": ("✅ Подтвердить", "✅ Tasdiqlash"),
    "a_cancel": ("❌ Отменить", "❌ Bekor qilish"),
    "a_came": ("🏁 Пришёл", "🏁 Keldi"),
    "a_noshow": ("🚫 Не пришёл", "🚫 Kelmadi"),
    "a_to_list": ("📅 К списку записей", "📅 Yozuvlar ro'yxatiga"),
    "a_appts_title": ("📅 <b>Записи пациентов</b>", "📅 <b>Bemorlar yozuvlari</b>"),
    "a_pending": ("🕓 Ждут подтверждения ({n})", "🕓 Tasdiqlash kutmoqda ({n})"),
    "a_today": ("Сегодня ({n})", "Bugun ({n})"),
    "a_tomorrow": ("Завтра ({n})", "Ertaga ({n})"),
    "a_week": ("Ближайшие 7 дней ({n})", "Yaqin 7 kun ({n})"),
    "a_pending_t": ("🕓 Ждут подтверждения", "🕓 Tasdiqlash kutmoqda"),
    "a_week_t": ("📆 Ближайшие 7 дней", "📆 Yaqin 7 kun"),
    "a_open_hint": ("Нажмите на запись, чтобы открыть.", "Ochish uchun yozuvni bosing."),
    "a_no_appts": ("Записей нет.", "Yozuvlar yo'q."),
    "a_status_updated": ("Статус обновлён", "Holat yangilandi"),
    "a_patient_notified": (" — пациент уведомлён", " — bemorga xabar yuborildi"),

    # statistics
    "a_stats_title": ("📊 <b>Статистика</b>\n", "📊 <b>Statistika</b>\n"),
    "a_users": ("👥 Пользователей бота: <b>{n}</b> (+{new} за 7 дней)\n🇷🇺 {ru} · 🇺🇿 {uz}\n",
                "👥 Bot foydalanuvchilari: <b>{n}</b> (7 kunda +{new})\n🇷🇺 {ru} · 🇺🇿 {uz}\n"),
    "a_month": ("<b>Записи за текущий месяц: {n}</b>", "<b>Joriy oydagi yozuvlar: {n}</b>"),
    "a_expected": ("\n💰 Ожидаемая выручка: <b>{v}</b>", "\n💰 Kutilayotgan tushum: <b>{v}</b>"),
    "a_earned": ("💵 Фактическая (пришли): <b>{v}</b>", "💵 Haqiqiy (kelganlar): <b>{v}</b>"),
    "a_top_s": ("\n🏆 <b>Популярные услуги:</b>", "\n🏆 <b>Ommabop xizmatlar:</b>"),
    "a_top_d": ("\n👨‍⚕️ <b>Врачи по числу записей:</b>", "\n👨‍⚕️ <b>Yozuvlar soni bo'yicha shifokorlar:</b>"),
    "a_refresh": ("🔄 Обновить", "🔄 Yangilash"),

    # services & categories
    "a_svc_title": ("🩺 <b>Услуги и цены</b>\n\nВыберите направление, чтобы изменить услуги и цены:",
                    "🩺 <b>Xizmatlar va narxlar</b>\n\nXizmat va narxlarni o'zgartirish uchun yo'nalishni tanlang:"),
    "a_new_cat": ("➕ Новое направление", "➕ Yangi yo'nalish"),
    "a_cat_deleted": ("Направление удалено", "Yo'nalish o'chirildi"),
    "a_cat_screen": ("📂 <b>{name}</b>\n🇺🇿 {name_uz}\n\nУслуг: {n}. 🙈 — скрыта от клиентов.",
                     "📂 <b>{name}</b>\n🇺🇿 {name_uz}\n\nXizmatlar: {n}. 🙈 — mijozlardan yashirilgan."),
    "a_add_svc": ("➕ Добавить услугу", "➕ Xizmat qo'shish"),
    "a_delete": ("🗑 Удалить", "🗑 O'chirish"),
    "a_cat_not_empty": ("Сначала удалите или перенесите услуги из этого направления.",
                        "Avval bu yo'nalishdagi xizmatlarni o'chiring yoki ko'chiring."),
    "a_svc_deleted": ("Услуга удалена", "Xizmat o'chirildi"),
    "a_svc_card": ("🩺 <b>{name}</b>\n🇺🇿 {name_uz}\n\n📂 Направление: {cat}\n💰 Цена: <b>{price}</b>\n"
                   "⏱ Длительность: {dur} мин\n👁 {visible}\n\n📝 {desc}\n🇺🇿 {desc_uz}\n\n👨‍⚕️ Врачи: {docs}",
                   "🩺 <b>{name}</b>\n🇺🇿 {name_uz}\n\n📂 Yo'nalish: {cat}\n💰 Narx: <b>{price}</b>\n"
                   "⏱ Davomiylik: {dur} daqiqa\n👁 {visible}\n\n📝 {desc}\n🇺🇿 {desc_uz}\n\n👨‍⚕️ Shifokorlar: {docs}"),
    "a_visible": ("Видна клиентам", "Mijozlarga ko'rinadi"),
    "a_hidden": ("🙈 Скрыта от клиентов", "🙈 Mijozlardan yashirilgan"),
    "a_no_desc": ("<i>нет описания</i>", "<i>tavsif yo'q</i>"),
    "a_no_tr": ("<i>нет перевода — показывается русский текст</i>", "<i>tarjima yo'q — ruscha matn ko'rsatiladi</i>"),
    "a_no_docs": ("<i>не назначены — запись недоступна</i>", "<i>biriktirilmagan — yozilish mavjud emas</i>"),
    "a_b_name": ("✏️ Название", "✏️ Nomi"),
    "a_b_name_uz": ("✏️ Название 🇺🇿", "✏️ Nomi 🇺🇿"),
    "a_b_price": ("💰 Цена", "💰 Narx"),
    "a_b_dur": ("⏱ Длительность", "⏱ Davomiylik"),
    "a_b_desc": ("📝 Описание", "📝 Tavsif"),
    "a_b_desc_uz": ("📝 Описание 🇺🇿", "📝 Tavsif 🇺🇿"),
    "a_b_cat": ("📂 Направление", "📂 Yo'nalish"),
    "a_b_hide": ("🙈 Скрыть", "🙈 Yashirish"),
    "a_b_show": ("👁 Показать", "👁 Ko'rsatish"),
    "a_b_del_svc": ("🗑 Удалить услугу", "🗑 Xizmatni o'chirish"),
    "a_choose_cat": ("📂 Выберите новое направление для услуги:", "📂 Xizmat uchun yangi yo'nalishni tanlang:"),
    "a_del_svc_ask": ("Удалить услугу безвозвратно?", "Xizmat butunlay o'chirilsinmi?"),
    "a_warn_svc": ("\n\n⚠️ На эту услугу есть {n} предстоящих записей. Лучше нажмите «Скрыть».",
                   "\n\n⚠️ Bu xizmatga {n} ta kelgusi yozuv bor. «Yashirish» tugmasini bosgan ma'qul."),
    "a_yes_delete": ("🗑 Да, удалить", "🗑 Ha, o'chirish"),
    "a_cancel_btn": ("Отмена", "Bekor qilish"),

    # doctors
    "a_docs_title": ("👨‍⚕️ <b>Врачи</b> ({n})\n\nВыберите врача для редактирования:",
                     "👨‍⚕️ <b>Shifokorlar</b> ({n})\n\nTahrirlash uchun shifokorni tanlang:"),
    "a_add_doc": ("➕ Добавить врача", "➕ Shifokor qo'shish"),
    "a_doc_deleted": ("Врач удалён", "Shifokor o'chirildi"),
    "a_doc_card": ("👨‍⚕️ <b>{name}</b>\n<i>{spec}</i>\n🇺🇿 <i>{spec_uz}</i>\n\n🎓 Стаж: {exp}\n🗓 Дни: {days}\n"
                   "🕘 Часы: {start}–{end}\n👁 {visible}\n📷 Фото: {photo}\n\n📝 {desc}\n🇺🇿 {desc_uz}\n\n🩺 Услуги: {svcs}",
                   "👨‍⚕️ <b>{name}</b>\n<i>{spec}</i>\n🇺🇿 <i>{spec_uz}</i>\n\n🎓 Tajriba: {exp}\n🗓 Kunlar: {days}\n"
                   "🕘 Soatlar: {start}–{end}\n👁 {visible}\n📷 Rasm: {photo}\n\n📝 {desc}\n🇺🇿 {desc_uz}\n\n"
                   "🩺 Xizmatlar: {svcs}"),
    "a_doc_visible": ("Виден клиентам", "Mijozlarga ko'rinadi"),
    "a_doc_hidden": ("🙈 Скрыт от клиентов", "🙈 Mijozlardan yashirilgan"),
    "a_yes": ("есть", "bor"),
    "a_none": ("нет", "yo'q"),
    "a_b_fio": ("✏️ ФИО", "✏️ F.I.Sh."),
    "a_b_spec": ("🎓 Специальность", "🎓 Mutaxassislik"),
    "a_b_spec_uz": ("🎓 Специальность 🇺🇿", "🎓 Mutaxassislik 🇺🇿"),
    "a_b_exp": ("📆 Стаж", "📆 Tajriba"),
    "a_b_days": ("🗓 Рабочие дни", "🗓 Ish kunlari"),
    "a_b_hours": ("🕘 Часы приёма", "🕘 Qabul soatlari"),
    "a_b_photo": ("📷 Фото", "📷 Rasm"),
    "a_b_doc_svcs": ("🩺 Услуги врача", "🩺 Shifokor xizmatlari"),
    "a_doc_svcs_title": ("🩺 <b>Какие услуги оказывает врач?</b>\n\nНажимайте, чтобы включить ✅ или выключить ▫️:",
                         "🩺 <b>Shifokor qaysi xizmatlarni ko'rsatadi?</b>\n\nYoqish ✅ yoki o'chirish ▫️ uchun bosing:"),
    "a_done": ("✔️ Готово", "✔️ Tayyor"),
    "a_del_doc_ask": ("Удалить врача безвозвратно?", "Shifokor butunlay o'chirilsinmi?"),
    "a_warn_doc": ("\n\n⚠️ К врачу есть {n} предстоящих записей. Лучше нажмите «Скрыть».",
                   "\n\n⚠️ Shifokorga {n} ta kelgusi yozuv bor. «Yashirish» tugmasini bosgan ma'qul."),

    # clinic settings
    "a_settings_title": ("🏥 <b>Информация о клинике</b>\n\n🇺🇿 — версия для пациентов на узбекском.\n",
                         "🏥 <b>Klinika haqida ma'lumot</b>\n\n🇺🇿 — o'zbek tilidagi bemorlar uchun versiya.\n"),
    "set_name": ("Название", "Nomi"),
    "set_about": ("Описание", "Tavsif"),
    "set_address": ("Адрес", "Manzil"),
    "set_phone": ("Телефон", "Telefon"),
    "set_work_hours": ("Режим работы", "Ish vaqti"),
    "set_website": ("Сайт", "Sayt"),
    "set_instagram": ("Instagram", "Instagram"),
    "set_currency": ("Валюта", "Valyuta"),
    "set_welcome": ("Приветствие", "Salomlashish"),

    # info pages
    "a_pages_title": ("🎁 <b>Акции и полезная информация</b>\n\nАкции, подготовка к анализам, FAQ, вакансии — "
                      "всё, что увидят клиенты в разделе «🎁 Акции и полезное».",
                      "🎁 <b>Aksiyalar va foydali ma'lumotlar</b>\n\nAksiyalar, tahlillarga tayyorgarlik, FAQ, "
                      "bo'sh ish o'rinlari — mijozlar «🎁 Aksiyalar va foydali» bo'limida ko'radigan hamma narsa."),
    "a_add_page": ("➕ Добавить страницу", "➕ Sahifa qo'shish"),
    "a_page_deleted": ("Страница удалена", "Sahifa o'chirildi"),
    "a_b_title": ("✏️ Заголовок", "✏️ Sarlavha"),
    "a_b_title_uz": ("✏️ Заголовок 🇺🇿", "✏️ Sarlavha 🇺🇿"),
    "a_b_text": ("📝 Текст", "📝 Matn"),
    "a_b_text_uz": ("📝 Текст 🇺🇿", "📝 Matn 🇺🇿"),
    "a_page_uz": ("\n\n——— 🇺🇿 ———\n<b>{title}</b>\n\n{text}", "\n\n——— 🇺🇿 ———\n<b>{title}</b>\n\n{text}"),

    # editing & wizards
    "a_now": ("\n\nСейчас: <code>{v}</code>", "\n\nHozir: <code>{v}</code>"),
    "a_send_new": ("\n\nОтправьте новое значение:", "\n\nYangi qiymatni yuboring:"),
    "a_send_new_opt": ("\n\nОтправьте новое значение или «-», чтобы очистить:",
                       "\n\nYangi qiymatni yuboring yoki tozalash uchun «-» yuboring:"),
    "a_cancel_x": ("✖️ Отмена", "✖️ Bekor qilish"),
    "a_saved": ("✅ Сохранено! Клиенты уже видят изменения.", "✅ Saqlandi! Mijozlar o'zgarishlarni allaqachon ko'rmoqda."),
    "a_step": ("➕ <b>{title}</b> · шаг {i} из {n}\n\n{label}:", "➕ <b>{title}</b> · {i}/{n}-qadam\n\n{label}:"),
    "a_w_svc": ("Новая услуга", "Yangi xizmat"),
    "a_w_doc": ("Новый врач", "Yangi shifokor"),
    "a_w_cat": ("Новое направление", "Yangi yo'nalish"),
    "a_w_page": ("Новая страница", "Yangi sahifa"),
    "a_created": ("✅ Готово! Добавлено: {title}.", "✅ Tayyor! Qo'shildi: {title}."),
    "a_hint_svc": ("\n\n👉 Не забудьте назначить врачей: «Врачи» → врач → «🩺 Услуги врача».",
                   "\n\n👉 Shifokorlarni biriktirishni unutmang: «Shifokorlar» → shifokor → «🩺 Shifokor xizmatlari»."),
    "a_hint_doc": ("\n\n👉 Теперь отметьте услуги врача и проверьте график (по умолчанию Пн–Пт 09:00–18:00).",
                   "\n\n👉 Endi shifokor xizmatlarini belgilang va jadvalni tekshiring (standart: Du–Ju 09:00–18:00)."),

    # field labels
    "f_svc_name": ("Название услуги (на русском)", "Xizmat nomi (rus tilida)"),
    "f_svc_name_uz": ("Название на узбекском (или «-»)", "O'zbekcha nomi (yoki «-»)"),
    "f_price": ("Цена (только число)", "Narx (faqat raqam)"),
    "f_duration": ("Длительность приёма в минутах", "Qabul davomiyligi (daqiqada)"),
    "f_desc": ("Описание на русском (или «-»)", "Tavsif rus tilida (yoki «-»)"),
    "f_desc_uz": ("Описание на узбекском (или «-»)", "Tavsif o'zbek tilida (yoki «-»)"),
    "f_doc_name": ("ФИО врача", "Shifokorning F.I.Sh."),
    "f_spec": ("Специальность (на русском)", "Mutaxassislik (rus tilida)"),
    "f_spec_uz": ("Специальность на узбекском (или «-»)", "Mutaxassislik o'zbek tilida (yoki «-»)"),
    "f_exp": ("Стаж в годах (число)", "Tajriba, yil (raqam)"),
    "f_photo": ("Фото врача (отправьте фото или «-», чтобы убрать)",
                "Shifokor rasmi (rasm yuboring yoki olib tashlash uchun «-»)"),
    "f_days": ("Рабочие дни, например: <code>пн-пт</code>, <code>пн,ср,пт</code> или <code>1-6</code>",
               "Ish kunlari, masalan: <code>du-ju</code>, <code>du,cho,ju</code> yoki <code>1-6</code>"),
    "f_hours": ("Часы приёма, например: <code>09:00-18:00</code>", "Qabul soatlari, masalan: <code>09:00-18:00</code>"),
    "f_cat_name": ("Название направления (на русском)", "Yo'nalish nomi (rus tilida)"),
    "f_cat_name_uz": ("Название направления на узбекском (или «-»)", "Yo'nalish nomi o'zbek tilida (yoki «-»)"),
    "f_title": ("Заголовок на русском (можно с эмодзи)", "Sarlavha rus tilida (emoji bilan mumkin)"),
    "f_title_uz": ("Заголовок на узбекском (или «-»)", "Sarlavha o'zbek tilida (yoki «-»)"),
    "f_text": ("Текст на русском (можно жирный/курсив Telegram)", "Matn rus tilida (Telegram qalin/kursiv mumkin)"),
    "f_text_uz": ("Текст на узбекском (или «-»)", "Matn o'zbek tilida (yoki «-»)"),

    # validation errors
    "e_photo": ("Отправьте фотографию или «-».", "Rasm yoki «-» yuboring."),
    "e_text": ("Отправьте текст.", "Matn yuboring."),
    "e_int": ("Нужно число, например: 150000", "Raqam kerak, masalan: 150000"),
    "e_days": ("Не понял дни. Пример: пн-пт, пн,ср,пт или 1-6", "Kunlar tushunarsiz. Namuna: du-ju, du,cho,ju yoki 1-6"),
    "e_days_empty": ("Укажите хотя бы один день.", "Kamida bitta kunni ko'rsating."),
    "e_hours": ("Формат: 09:00-18:00", "Format: 09:00-18:00"),
    "e_hours_order": ("Время начала должно быть раньше окончания.", "Boshlanish vaqti tugash vaqtidan oldin bo'lishi kerak."),

    # broadcast
    "a_bc_title": ("📢 <b>Рассылка</b>\n\nПолучателей: <b>{n}</b> (🇷🇺 {ru} · 🇺🇿 {uz})\n\n"
                   "Отправьте сообщение для рассылки: текст, фото с подписью, видео — как есть.\n"
                   "Например, об акции или новом враче. На следующем шаге можно выбрать язык получателей.",
                   "📢 <b>Xabar tarqatish</b>\n\nQabul qiluvchilar: <b>{n}</b> (🇷🇺 {ru} · 🇺🇿 {uz})\n\n"
                   "Tarqatish uchun xabar yuboring: matn, izohli rasm, video — qanday bo'lsa shunday.\n"
                   "Masalan, aksiya yoki yangi shifokor haqida. Keyingi qadamda qabul qiluvchilar tilini tanlash mumkin."),
    "a_bc_preview": ("👆 Так увидят сообщение клиенты. Кому отправить?",
                     "👆 Mijozlar xabarni shunday ko'radi. Kimga yuborilsin?"),
    "a_bc_all": ("🚀 Всем ({n})", "🚀 Hammaga ({n})"),
    "a_bc_ru": ("🇷🇺 Только на русском ({n})", "🇷🇺 Faqat rus tilidagilarga ({n})"),
    "a_bc_uz": ("🇺🇿 Только на узбекском ({n})", "🇺🇿 Faqat o'zbek tilidagilarga ({n})"),
    "a_bc_started": ("⏳ Рассылка запущена…", "⏳ Tarqatish boshlandi…"),
    "a_bc_done": ("✅ Рассылка завершена.\nДоставлено: {ok}\nНе доставлено: {fail}",
                  "✅ Tarqatish yakunlandi.\nYetkazildi: {ok}\nYetkazilmadi: {fail}"),

    # admins
    "a_admins_title": ("👥 <b>Администраторы</b>\n", "👥 <b>Administratorlar</b>\n"),
    "a_main_admins": ("<b>Главные</b> (из настроек сервера):", "<b>Asosiy</b> (server sozlamalaridan):"),
    "a_added_admins": ("\n<b>Добавленные:</b>", "\n<b>Qo'shilganlar:</b>"),
    "a_remove": ("🗑 Убрать {name}", "🗑 Olib tashlash: {name}"),
    "a_add_admin": ("➕ Добавить администратора", "➕ Administrator qo'shish"),
    "a_add_admin_prompt": ("Отправьте <b>Telegram ID</b> нового администратора (число).\n\n"
                           "Человек может узнать свой ID у бота @userinfobot. Он должен хотя бы раз нажать /start в этом боте.",
                           "Yangi administratorning <b>Telegram ID</b> raqamini yuboring.\n\n"
                           "ID ni @userinfobot orqali bilish mumkin. U bu botda kamida bir marta /start bosishi kerak."),
    "a_id_digits": ("ID должен состоять только из цифр.", "ID faqat raqamlardan iborat bo'lishi kerak."),
    "a_admin_added": ("✅ Пользователь <code>{id}</code> теперь администратор. "
                      "Пусть нажмёт /start, чтобы увидеть кнопку «⚙️ Админ-панель».",
                      "✅ <code>{id}</code> foydalanuvchi endi administrator. "
                      "«⚙️ Admin panel» tugmasini ko'rish uchun /start bosishi kerak."),
    "a_to_admins": ("👥 К списку", "👥 Ro'yxatga"),
    "a_admin_removed": ("Администратор удалён", "Administrator o'chirildi"),

    # bot commands
    "cmd_start": ("Главное меню", "Bosh menyu"),
    "cmd_help": ("Как пользоваться ботом", "Botdan qanday foydalanish"),
    "cmd_lang": ("Сменить язык", "Tilni almashtirish"),
    "cmd_cancel": ("Отменить действие", "Amalni bekor qilish"),
    "cmd_admin": ("Админ-панель (для клиники)", "Admin panel (klinika uchun)"),
}

WEEKDAYS = {"ru": ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"],
            "uz": ["Du", "Se", "Ch", "Pa", "Ju", "Sh", "Ya"]}
MONTHS = {"ru": ["января", "февраля", "марта", "апреля", "мая", "июня", "июля",
                 "августа", "сентября", "октября", "ноября", "декабря"],
          "uz": ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul",
                 "avgust", "sentabr", "oktabr", "noyabr", "dekabr"]}


def t(lang: str | None, key: str, **params: object) -> str:
    text = T[key][1 if lang == "uz" else 0]
    return text.format(**params) if params else text


def both(key: str) -> set[str]:
    """Both language variants of a text (used to match reply-keyboard buttons)."""
    return set(T[key])


# ====================================================================== v3 features
T.update({
    # ask the clinic
    "b_ask": ("💬 Задать вопрос", "💬 Savol berish"),
    "ask_prompt": ("💬 Напишите ваш вопрос — администратор клиники ответит прямо здесь, в чате.",
                   "💬 Savolingizni yozing — klinika administratori shu yerning o'zida javob beradi."),
    "ask_sent": ("✅ Вопрос отправлен! Ответ придёт в этот чат.", "✅ Savol yuborildi! Javob shu chatga keladi."),
    "answer_from_clinic": ("💬 <b>Ответ клиники:</b>\n\n{text}", "💬 <b>Klinika javobi:</b>\n\n{text}"),
    "btn_ask_more": ("💬 Задать ещё вопрос", "💬 Yana savol berish"),
    "adm_question": ("❓ <b>Вопрос от пациента</b>\n👤 {name}{username}\n🌐 {plang}\n\n{text}",
                     "❓ <b>Bemordan savol</b>\n👤 {name}{username}\n🌐 {plang}\n\n{text}"),
    "a_reply": ("✍️ Ответить", "✍️ Javob berish"),
    "a_reply_prompt": ("✍️ Напишите ответ для {name}:", "✍️ {name} uchun javob yozing:"),
    "a_reply_sent": ("✅ Ответ отправлен пациенту.", "✅ Javob bemorga yuborildi."),
    "a_reply_failed": ("⚠️ Не удалось отправить: пациент заблокировал бота.",
                       "⚠️ Yuborib bo'lmadi: bemor botni bloklagan."),

    # map
    "btn_map": ("🗺 Показать на карте", "🗺 Xaritada ko'rsatish"),
    "set_location": ("Геолокация", "Geolokatsiya"),
    "f_location": ("Отправьте геолокацию клиники (📎 → Геопозиция) или координаты: <code>41.311, 69.240</code>",
                   "Klinika joylashuvini yuboring (📎 → Joylashuv) yoki koordinatalarni: <code>41.311, 69.240</code>"),
    "e_location": ("Отправьте геолокацию или координаты через запятую.",
                   "Joylashuv yoki vergul bilan ajratilgan koordinatalarni yuboring."),
    "no_location": ("Адрес на карте пока не указан", "Xaritadagi manzil hali ko'rsatilmagan"),

    # reschedule & history
    "btn_move_n": ("🔁 Перенести #{id}", "🔁 #{id} ni ko'chirish"),
    "resched_title": ("🔁 <b>Перенос записи #{id}</b>\nВыберите новую дату и время.\n\n",
                      "🔁 <b>#{id} yozuvni ko'chirish</b>\nYangi sana va vaqtni tanlang.\n\n"),
    "rescheduled": ("✅ Запись #{id} перенесена на {date}, <b>{time}</b>.\nАдминистратор подтвердит новое время.",
                    "✅ #{id} yozuv {date}, <b>{time}</b> ga ko'chirildi.\nAdministrator yangi vaqtni tasdiqlaydi."),
    "adm_rescheduled": ("🔁 Пациент перенёс запись #{id}: {old} → <b>{new}</b>, {name}",
                        "🔁 Bemor #{id} yozuvni ko'chirdi: {old} → <b>{new}</b>, {name}"),
    "btn_history": ("📜 История визитов", "📜 Tashriflar tarixi"),
    "history_title": ("📜 <b>История визитов</b>\n", "📜 <b>Tashriflar tarixi</b>\n"),
    "history_empty": ("📜 Истории визитов пока нет.", "📜 Tashriflar tarixi hozircha yo'q."),

    # reviews
    "rv_ask": ("🙏 Спасибо, что выбрали нас!\n\nОцените, пожалуйста, приём: <b>{doc}</b>, {svc}",
               "🙏 Bizni tanlaganingiz uchun rahmat!\n\nIltimos, qabulni baholang: <b>{doc}</b>, {svc}"),
    "rv_text_ask": ("Спасибо за оценку {stars}!\n\nХотите добавить пару слов? Напишите отзыв или нажмите «Пропустить».",
                    "Baho uchun rahmat {stars}!\n\nBir necha so'z qo'shasizmi? Fikringizni yozing yoki "
                    "«O'tkazib yuborish» tugmasini bosing."),
    "rv_thanks": ("💚 Спасибо за отзыв! Это помогает нам становиться лучше.",
                  "💚 Fikringiz uchun rahmat! Bu bizga yanada yaxshi bo'lishga yordam beradi."),
    "rv_already": ("Вы уже оценили этот визит", "Siz bu tashrifni allaqachon baholagansiz"),
    "rating_line": ("\n⭐ <b>{avg}</b> из 5 · отзывов: {n}", "\n⭐ <b>{avg}</b> / 5 · sharhlar: {n}"),
    "btn_reviews": ("💬 Отзывы ({n})", "💬 Sharhlar ({n})"),
    "reviews_title": ("💬 <b>Отзывы: {doc}</b>\n⭐ {avg} из 5 · отзывов: {n}\n",
                      "💬 <b>Sharhlar: {doc}</b>\n⭐ {avg} / 5 · sharhlar: {n}\n"),
    "no_text": ("<i>без текста</i>", "<i>matnsiz</i>"),
    "adm_review": ("⭐ <b>Новый отзыв</b> {stars}\nЗапись #{id} · {doc}\n👤 {name}\n\n{text}",
                   "⭐ <b>Yangi sharh</b> {stars}\n#{id} yozuv · {doc}\n👤 {name}\n\n{text}"),
    "adm_low_rating": ("⚠️ <b>Низкая оценка — свяжитесь с пациентом!</b>\n📞 {phone}\n\n",
                       "⚠️ <b>Past baho — bemor bilan bog'laning!</b>\n📞 {phone}\n\n"),
    "a_rating": ("\n⭐ Средняя оценка клиники: <b>{avg}</b> (отзывов: {n})",
                 "\n⭐ Klinikaning o'rtacha bahosi: <b>{avg}</b> (sharhlar: {n})"),

    # doctor days off
    "a_b_off": ("🏖 Выходные / отпуск", "🏖 Dam olish / ta'til"),
    "a_off_title": ("🏖 <b>Выходные и отпуск: {name}</b>\n\nВ эти дни запись к врачу закрыта.\n\n{list}",
                    "🏖 <b>Dam olish va ta'til: {name}</b>\n\nBu kunlarda shifokorga yozilish yopiq.\n\n{list}"),
    "a_off_none": ("<i>не назначены</i>", "<i>belgilanmagan</i>"),
    "a_off_add": ("➕ Добавить даты", "➕ Sana qo'shish"),
    "a_off_prompt": ("Отправьте дату или период: <code>25.12</code> или <code>25.12-05.01</code>",
                     "Sana yoki davrni yuboring: <code>25.12</code> yoki <code>25.12-05.01</code>"),
    "e_date": ("Формат: 25.12 или 25.12-05.01 (не больше 60 дней)", "Format: 25.12 yoki 25.12-05.01 (60 kundan oshmasin)"),
    "a_off_added": ("✅ Добавлено дней: {n}.", "✅ Qo'shilgan kunlar: {n}."),
    "a_off_warn": ("\n⚠️ На эти даты уже есть записи: {n}. Свяжитесь с пациентами или перенесите их.",
                   "\n⚠️ Bu sanalarga allaqachon {n} ta yozuv bor. Bemorlar bilan bog'laning yoki ko'chiring."),

    # schedule by doctor
    "a_sched_btn": ("👨‍⚕️ Расписание врачей", "👨‍⚕️ Shifokorlar jadvali"),
    "a_sched_title": ("👨‍⚕️ <b>Расписание: {date}</b>\n\nВыберите врача (число — записей):",
                      "👨‍⚕️ <b>Jadval: {date}</b>\n\nShifokorni tanlang (raqam — yozuvlar):"),
    "a_day_sched": ("🗓 <b>{doc}</b>\n{date}\n", "🗓 <b>{doc}</b>\n{date}\n"),
    "a_day_off": ("🏖 Выходной / отпуск", "🏖 Dam olish / ta'til"),
    "a_not_working": ("Не рабочий день", "Ish kuni emas"),
    "a_hours_line": ("🕘 Приём {start}–{end}\n", "🕘 Qabul {start}–{end}\n"),
    "a_free_slots": ("\n🟢 Свободных окон: {n}", "\n🟢 Bo'sh vaqtlar: {n}"),

    # export
    "a_export": ("📥 Выгрузить в Excel", "📥 Excelga yuklab olish"),
    "a_export_caption": ("📥 Записи за 90 дней и предстоящие: {n} шт. Файл открывается в Excel.",
                         "📥 Oxirgi 90 kun va kelgusi yozuvlar: {n} ta. Fayl Excelda ochiladi."),
    "csv_header": ("№;Дата;Время;Статус;Пациент;Телефон;Услуга;Врач;Цена;Комментарий;Оценка",
                   "№;Sana;Vaqt;Holat;Bemor;Telefon;Xizmat;Shifokor;Narx;Izoh;Baho"),

    # morning summary
    "a_morning": ("☀️ <b>Доброе утро!</b> Сегодня {date}\n\n📅 Записей: <b>{n}</b>\n🕓 Ждут подтверждения: <b>{new}</b>\n{lines}",
                  "☀️ <b>Xayrli tong!</b> Bugun {date}\n\n📅 Yozuvlar: <b>{n}</b>\n🕓 Tasdiqlash kutmoqda: <b>{new}</b>\n{lines}"),
})

T["help"] = (T["help"][0].replace("• <b>Мои записи</b> — просмотр и отмена записей",
                                  "• <b>Мои записи</b> — просмотр, перенос и отмена записей\n"
                                  "• <b>Задать вопрос</b> — администратор ответит прямо в чате"),
             T["help"][1].replace("• <b>Mening yozuvlarim</b> — yozuvlarni ko'rish va bekor qilish",
                                  "• <b>Mening yozuvlarim</b> — yozuvlarni ko'rish, ko'chirish va bekor qilish\n"
                                  "• <b>Savol berish</b> — administrator shu chatda javob beradi"))


# ====================================================================== AI doctor navigator
T.update({
    "b_ai": ("🤖 Подобрать врача (ИИ)", "🤖 Shifokor tanlash (AI)"),
    "by_ai": ("🤖 Не знаю, к кому — подскажите", "🤖 Kimga borishni bilmayman — maslahat bering"),
    "ai_prompt": ("🤖 <b>Подберу врача за несколько секунд</b>\n\nОпишите своими словами, что вас беспокоит. Например:\n"
                  "• «болит сердце и скачет давление»\n• «на коже появилась сыпь»\n• «у ребёнка температура и кашель»",
                  "🤖 <b>Bir necha soniyada shifokor tanlab beraman</b>\n\nSizni nima bezovta qilayotganini o'z so'zlaringiz "
                  "bilan yozing. Masalan:\n• «yuragim og'riyapti, bosimim oshadi»\n• «terimda toshma paydo bo'ldi»\n"
                  "• «bolamning isitmasi va yo'tali bor»"),
    "ai_thinking": ("🔎 Подбираю врача…", "🔎 Shifokor tanlanmoqda…"),
    "ai_doctors": ("\n\n👨‍⚕️ <b>Рекомендуем:</b>\n", "\n\n👨‍⚕️ <b>Tavsiya qilamiz:</b>\n"),
    "ai_disclaimer": ("\n\n<i>ℹ️ Это подсказка, а не диагноз. Окончательно скажет врач на приёме. "
                      "Можно написать подробнее — подберу точнее.</i>",
                      "\n\n<i>ℹ️ Bu maslahat, tashxis emas. Yakuniy xulosani shifokor qabulda beradi. "
                      "Batafsilroq yozsangiz, aniqroq tanlayman.</i>"),
    "ai_emergency": ("🚑 <b>Похоже на неотложное состояние. Немедленно звоните 103!</b>\n\n",
                     "🚑 <b>Bu shoshilinch holatga o'xshaydi. Darhol 103 ga qo'ng'iroq qiling!</b>\n\n"),
    "ai_again": ("🔄 Описать по-другому", "🔄 Boshqacha yozish"),
    "ai_limit": ("На сегодня лимит подсказок исчерпан. Выберите врача в разделе «👨‍⚕️ Врачи» или задайте вопрос администратору.",
                 "Bugungi maslahatlar limiti tugadi. «👨‍⚕️ Shifokorlar» bo'limidan tanlang yoki administratorga savol bering."),
})


# ====================================================================== AI limits
T.update({
    "ai_left": ("\n\n🤖 ИИ-подсказок на сегодня осталось: {n}", "\n\n🤖 Bugun qolgan AI-maslahatlar: {n}"),
    "ai_limit_note": ("\n\n<i>🤖 Лимит ИИ-подсказок на сегодня исчерпан — врач подобран по ключевым словам. "
                      "Завтра ИИ снова будет доступен.</i>",
                      "\n\n<i>🤖 Bugungi AI-maslahatlar limiti tugadi — shifokor kalit so'zlar bo'yicha tanlandi. "
                      "Ertaga AI yana ishlaydi.</i>"),
    "a_btn_ai": ("🤖 ИИ и лимиты", "🤖 AI va limitlar"),
    "a_ai_title": ("🤖 <b>ИИ-подбор врача</b>\n\n{status}\n\n"
                   "👤 Лимит на пациента в день: <b>{user_limit}</b>\n🏥 Лимит клиники в день: <b>{total_limit}</b>\n\n"
                   "📊 ИИ-запросов сегодня: <b>{today}</b> из {total_limit}\n📅 За месяц: <b>{month}</b>\n\n"
                   "<i>Повторные одинаковые жалобы берутся из кэша и не тратят лимит. "
                   "Когда лимит исчерпан, бот бесплатно подбирает врача по ключевым словам.</i>",
                   "🤖 <b>AI orqali shifokor tanlash</b>\n\n{status}\n\n"
                   "👤 Bir bemor uchun kunlik limit: <b>{user_limit}</b>\n🏥 Klinikaning kunlik limiti: <b>{total_limit}</b>\n\n"
                   "📊 Bugungi AI so'rovlar: <b>{today}</b> / {total_limit}\n📅 Oy davomida: <b>{month}</b>\n\n"
                   "<i>Bir xil shikoyatlar keshdan olinadi va limitni sarflamaydi. "
                   "Limit tugaganda bot shifokorni kalit so'zlar bo'yicha bepul tanlaydi.</i>"),
    "a_ai_on": ("✅ ИИ включён", "✅ AI yoqilgan"),
    "a_ai_off": ("⏸ ИИ выключен — подбор только по ключевым словам (бесплатно)",
                 "⏸ AI o'chirilgan — faqat kalit so'zlar bo'yicha tanlash (bepul)"),
    "a_ai_nokey": ("⚠️ Ключ ANTHROPIC_API_KEY не задан — работает бесплатный подбор по ключевым словам",
                   "⚠️ ANTHROPIC_API_KEY kaliti berilmagan — bepul kalit so'zlar bo'yicha tanlash ishlaydi"),
    "a_ai_toggle_off": ("⏸ Выключить ИИ", "⏸ AI ni o'chirish"),
    "a_ai_toggle_on": ("▶️ Включить ИИ", "▶️ AI ni yoqish"),
    "a_ai_b_user": ("👤 Лимит на пациента", "👤 Bemor limiti"),
    "a_ai_b_total": ("🏥 Лимит клиники", "🏥 Klinika limiti"),
    "f_ai_user_limit": ("Сколько ИИ-подсказок в день можно одному пациенту (число, 0 — без ИИ)",
                        "Bir bemorga kuniga nechta AI-maslahat mumkin (raqam, 0 — AI siz)"),
    "f_ai_total_limit": ("Сколько ИИ-запросов в день всего на клинику (число) — потолок расходов",
                         "Klinika uchun kuniga jami nechta AI so'rov (raqam) — xarajatlar chegarasi"),
    "a_ai_stats": ("\n🤖 ИИ-запросов: сегодня {today}, за месяц {month}", "\n🤖 AI so'rovlar: bugun {today}, oy davomida {month}"),
})
