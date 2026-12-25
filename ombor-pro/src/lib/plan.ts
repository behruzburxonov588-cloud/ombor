import type { Shop } from './types'

// Har bir do'konga admin versiya yoqadi (1, 2 yoki 3); sinovda har hafta keyingisi o'zi ochiladi.
export interface Version { n: number; short: string; name: string; desc: string; items: string[] }
export const VERSIONS: Version[] = [
  {
    n: 1, short: 'Asosiy', name: '1-versiya · Asosiy', desc: "Kichik va o'rta do'kon uchun hamma kerakli narsa",
    items: ['Kassa: skaner, tarozi, naqd / karta / qarz, chek', 'Tovar qabul, kirimlar, tovar tarixi', 'Etiketka va shtrix-kod chop etish', "Qarzlar daftari, muddatli to'lov", 'Foyda, xarajatlar va tahlil', '3 ta qurilma'],
  },
  {
    n: 2, short: 'Biznes', name: '2-versiya · Biznes', desc: "Xaridori ko'p do'kon uchun",
    items: ["Chegirma va aralash to'lov", 'Mijozlar va bonus', 'Smena va kassa yopish', "Excel'dan tovar kiritish", 'Sanash (inventarizatsiya)', 'Xodimlar natijasi', 'Telegram hisobot', 'AI ruxsatlari'],
  },
  {
    n: 3, short: 'Tarmoq', name: '3-versiya · Tarmoq', desc: 'Bir nechta filial va ombor uchun',
    items: ['Bir nechta filial va ombor', "Filiallar o'rtasida tovar ko'chirish", 'Hamma filial uchun umumiy hisobot'],
  },
]

export const tashkentToday = () => new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10)

type P = Pick<Shop, 'plan' | 'trial_from'>
export const TRIAL_DAYS = 21
/** Sinovning nechanchi kuni (1..21), sinov bo'lmasa null */
export const trialDay = (s: P) => {
  if (!s.trial_from) return null
  const d = Math.round((Date.parse(tashkentToday()) - Date.parse(s.trial_from)) / 86400000) + 1
  return d >= 1 && d <= TRIAL_DAYS ? d : null
}
/** Hozir amaldagi versiya */
export const planOf = (s: P) => { const t = trialDay(s); return Math.min(3, Math.max(1, s.plan ?? 1, t ? Math.floor((t - 1) / 7) + 1 : 1)) }
export const hasPlan = (s: P, n: number) => planOf(s) >= n
export const versionOf = (s: P) => VERSIONS[planOf(s) - 1]
export const v2On = (s: P) => hasPlan(s, 2)
export const v3On = (s: P) => hasPlan(s, 3)

// AI yordamchi alohida xizmat: egasi o'chirmasa tugma ko'rinadi; ishlashi ai_until sanasiga bog'liq
export const AI_PRICE = 249000
export const aiOn = (s: Pick<Shop, 'settings'>) => !s.settings?.ai?.off
/** AI holati: qolgan kunlar (0 = bugun oxirgi kun), null = tugagan */
export const aiDaysLeft = (s: Pick<Shop, 'ai_until'>) => {
  if (!s.ai_until) return null
  const d = Math.round((Date.parse(s.ai_until) - Date.parse(tashkentToday())) / 86400000)
  return d < 0 ? null : d
}
