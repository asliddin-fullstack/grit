import type { Messages } from "./index";

/** Uzbek, Latin script. Uses ʻ (U+02BB) in oʻ/gʻ and ʼ (U+02BC) for the tutuq belgisi. */
export const uz: Messages = {
  "app.tagline": "Mustahkam odatlar quring",

  "nav.dashboard": "Bosh sahifa",
  "nav.quests": "Vazifalar",
  "nav.habits": "Odatlar",
  "nav.library": "Kutubxona",
  "nav.shop": "Doʻkon",
  "nav.timer": "Fokus taymeri",
  "nav.trophies": "Kuboklar",

  "lang.title": "Interfeys tili",
  "lang.hint": "Darhol almashadi. Qahramon, odat va kitob nomlari siz yozganingizdek qoladi.",
  "lang.choose": "Til",

  "auth.subtitle": "Qahramoningizni yaratish uchun kiring. Natijalaringiz hisobingizda saqlanadi.",
  "auth.google": "Google orqali kirish",
  "auth.googleBusy": "Google ochilmoqda…",
  "auth.or": "yoki",
  "auth.emailLabel": "Elektron pochta manzili",
  "auth.sendLink": "Kirish havolasini yuborish",
  "auth.sending": "Havola yuborilmoqda…",
  "auth.sent": "Pochtangizni tekshiring. {email} manziliga kirish havolasini yubordik.",
  "auth.openHere": "Kirishni yakunlash uchun uni shu brauzerda oching.",
  "auth.otherEmail": "Boshqa pochtadan foydalanish",
  "auth.agree": "Davom etish orqali siz {terms} va {privacy} bilan rozilik bildirasiz.",
  "auth.terms": "Foydalanish shartlari",
  "auth.privacy": "Maxfiylik siyosati",
  "auth.err.linkExpired":
    "Bu kirish havolasining muddati tugagan yoki boshqa brauzerda ochilgan. Yangisini soʻrang.",
  "auth.err.generic": "Kirib boʻlmadi. Qaytadan urinib koʻring.",
  "auth.err.cancelled": "Kirish bekor qilindi.",
  "auth.err.signupDisabled": "Yangi roʻyxatdan oʻtish hozircha yopiq.",
  "auth.err.confirmEmail": "Avval elektron pochta manzilingizni tasdiqlang.",
  "auth.err.banned": "Bu hisob oʻchirib qoʻyilgan.",
  "auth.err.google": "Google orqali kirib boʻlmadi",
  "auth.err.send": "Kirish havolasini yuborib boʻlmadi",
};
