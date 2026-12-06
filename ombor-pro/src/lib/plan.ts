import type { Shop } from './types'

// Har bir do'konga admin versiya yoqadi (1, 2 yoki 3).
// Yangi imkoniyat tayyor bo'lganda shu ro'yxatda ready: true qilinadi va kodda hasPlan(shop, N) bilan tekshiriladi.
export interface Version { n: number; short: string; name: string; desc: string; ready: boolean; items: string[]; live?: string[] }
// Imkoniyat ishlaydimi: versiya to'liq tayyor bo'lsa hammasi, aks holda faqat live ro'yxatidagilar
export const isLive = (v: Version, item: string) => v.ready || !!v.live?.includes(item)
export const VERSIONS: Version[] = [
  {
    n: 1, short: 'Asosiy', name: '1-versiya · Asosiy', desc: "Kichik va o'rta do'kon uchun hamma kerakli narsa", ready: true,
    items: ['Kassa: skaner, tarozi, naqd / karta / qarz, chek', 'Tovar qabul, kirimlar, tovar tarixi', 'Etiketka va shtrix-kod chop etish', 'Qarzlar daftari', 'Foyda, xarajatlar va tahlil', '3 ta qurilma'],
  },
  {
    n: 2, short: 'Biznes', name: '2-versiya · Biznes', desc: "Xaridori ko'p do'kon uchun", ready: false,
    items: ["Chegirma va aralash to'lov", 'Mijozlar va bonus kartasi', 'Smena va kassa yopish', "Excel'dan tovar kiritish", 'Sanash (inventarizatsiya)', 'Xodimlar natijasi', 'Telegram hisobot'],
  },
  {
    n: 3, short: 'Tarmoq', name: '3-versiya · Tarmoq', desc: 'Bir nechta filial va ombor uchun', ready: false,
    items: ['Filiallar va omborlar', "Click / Payme to'lov", 'Kengaytirilgan hisobotlar'],
  },
]
export const planOf = (s: Pick<Shop, 'plan'>) => Math.min(3, Math.max(1, s.plan ?? 1))
export const hasPlan = (s: Pick<Shop, 'plan'>, n: number) => planOf(s) >= n
export const versionOf = (s: Pick<Shop, 'plan'>) => VERSIONS[planOf(s) - 1]
// 2-versiya imkoniyatlari: tayyor bo'lguncha faqat namuna rejimida ko'rinadi
import { api } from './api'
export const v2On = (s: Pick<Shop, 'plan'>) => hasPlan(s, 2) && (VERSIONS[1].ready || api.mode === 'demo')
// AI yordamchi alohida xizmat: hamma do'konda tugma bor; ishlashi ai_until sanasiga bog'liq
export const AI_PRICE = 249000
export const aiOn = (_s: Pick<Shop, 'plan'>) => true
const tashkentToday = () => new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10)
/** AI holati: qolgan kunlar (0 = bugun oxirgi kun), null = tugagan */
export const aiDaysLeft = (s: Pick<Shop, 'ai_until'>) => {
  if (!s.ai_until) return null
  const d = Math.round((Date.parse(s.ai_until) - Date.parse(tashkentToday())) / 86400000)
  return d < 0 ? null : d
}
