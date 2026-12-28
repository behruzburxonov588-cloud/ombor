/** SMS xizmati ishlamayapti: mijoz kodsiz kiradi */
export const noSms = (e: unknown) => /phone provider|phone_provider|sms.*(provider|send)|Error sending|unsupported phone/i.test((e as { message?: string })?.message ?? '')
/** Xatoni mijoz tushunadigan gapga aylantiradi */
export const lost = (e: unknown) => /Failed to fetch|NetworkError|Load failed|timeout|network|aborted/i.test((e as { message?: string })?.message ?? '')
export const errText = (e: unknown) => {
  const m = (e as { message?: string })?.message ?? String(e)
  if (lost(e)) return "Internet bilan aloqa yo'q. Qayta urinib ko'ring"
  if (/expired or is invalid|invalid.*(otp|token)|otp_expired/i.test(m)) return "Kod noto'g'ri yoki eskirgan"
  if (/phone provider|phone_provider|sms.*(provider|send)|Error sending/i.test(m)) return "SMS yuborilmadi. Birozdan keyin urinib ko'ring yoki do'konga qo'ng'iroq qiling"
  if (/security purposes|over_sms|sms rate/i.test(m)) return "Kod yaqinda yuborilgan. Bir daqiqadan keyin qayta so'rang"
  if (/rate limit|too many/i.test(m)) return "Juda ko'p urinish bo'ldi. Bir necha daqiqadan keyin qayta urining"
  if (/JWT|session.*(missing|not found)|user_not_found|foreign key/i.test(m)) return 'Kirish muddati tugagan. Sahifani yangilab, qayta kiring'
  if (/Invalid phone/i.test(m)) return "Telefon raqam noto'g'ri"
  if (/QuotaExceeded|exceeded the quota/i.test(m)) return "Brauzer xotirasi to'lgan"
  return m
}
