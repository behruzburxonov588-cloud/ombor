// Mijoz sahifasi va do'kon paneli birga ishlatadigan kichik qoidalar
import { SHOP_URL } from '../config'
import { money } from '../lib/format'
import type { Hours, SubState, WebConf, WebOrder, WebStatus } from './types'
export const CONF: WebConf = { pickup: true, delivery: false, fee: 0, free_from: 0, min_order: 0, max_km: 0, zones: [], prep_min: 60, cash: true, card: true, transfer: false, card_no: '', card_name: '', photo: 'off', login_first: false, max_pending: 3, expire_hours: 24, cancel: 'accepted', confirm: 'new', dep_for: 'off', dep_pct: 20, dep_from: 0, season: 'auto', ads_auto: true }
export const STATUS: Record<WebStatus, string> = { new: 'Yangi buyurtma', accepted: 'Tasdiqlandi', preparing: 'Tayyorlanmoqda', ready: 'Tayyor', delivering: 'Yetkazilmoqda', done: 'Topshirildi', canceled: 'Bekor qilindi', rejected: 'Rad etildi' }
export const SUB: Record<SubState, string> = { none: 'Yoqilmagan', trial: 'Bepul sinov', active: 'Faol', pending: "To'lov kutilmoqda", expired: 'Muddati tugagan', cancelled: 'Bekor qilingan', suspended: "To'xtatilgan" }
export const PAYS: Record<WebOrder['pay'], string> = { cash: 'Naqd pul', card: 'Karta orqali', online: "Onlayn to'langan", transfer: "Kartaga o'tkazma" }
/** 8600 1234 5678 9012 */
export const cardNo = (n: string) => n.replace(/\D/g, '').replace(/(\d{4})(?=\d)/g, '$1 ')
/** To'lov holati bir so'zda */
export const payText = (o: Pick<WebOrder, 'pay' | 'pay_status' | 'pay_check' | 'status' | 'total' | 'dep' | 'dep_status'>) => o.dep_status === 'refunded' ? `Oldindan to'lov qaytarilgan: ${money(o.dep)} so'm` : o.dep_status === 'kept' ? `Oldindan to'lov do'konda qolgan: ${money(o.dep)} so'm` : o.pay_status === 'unpaid' && o.dep_status === 'paid' ? `Oldindan ${money(o.dep)} so'm to'langan${o.dep < o.total && !over(o.status) ? `, qolgan ${money(o.total - o.dep)} so'm olganda` : ''}` : o.pay_status === 'debt' ? 'Qarzga yozilgan' : o.pay_status === 'refunded' ? 'Pul qaytarilgan' : o.pay_status === 'paid' ? `${PAYS[o.pay]}, to'langan` : o.pay_check === 'wait' ? `${PAYS[o.pay]}, chek tekshirilmoqda` : o.dep_status === 'unpaid' && !over(o.status) ? `${PAYS[o.pay]}, oldindan ${money(o.dep)} so'm kutilmoqda` : `${PAYS[o.pay]}, hali to'lanmagan`
/** Kartaga hozir o'tkazilishi kerak bo'lgan summa: to'liq o'tkazma yoki oldindan to'lov. Kutilmasa 0 */
export const due = (o: Pick<WebOrder, 'pay' | 'pay_status' | 'status' | 'total' | 'dep' | 'dep_status'>) => over(o.status) ? 0 : o.pay === 'transfer' && o.pay_status === 'unpaid' ? o.total : o.dep_status === 'unpaid' ? o.dep : 0
export const owes = (o: Parameters<typeof due>[0]) => due(o) > 0
export const over = (s: WebStatus) => s === 'done' || s === 'canceled' || s === 'rejected'
/** Buyurtma yo'li: olib ketishda "Yetkazilmoqda" bosqichi yo'q */
export const steps = (o: Pick<WebOrder, 'kind'>): WebStatus[] => o.kind === 'delivery' ? ['new', 'accepted', 'preparing', 'ready', 'delivering', 'done'] : ['new', 'accepted', 'preparing', 'ready', 'done']
export const DAYS = ['Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba', 'Yakshanba']
const tkNow = () => new Date(Date.now() + 5 * 3600000)
/** Hozir ish vaqtimi. Ish vaqti yozilmagan bo'lsa null */
export function openNow(h: Hours): { open: boolean; text: string } | null {
  if (!Object.keys(h).length) return null
  const d = tkNow(), w = d.getUTCDay() || 7, t = d.toISOString().slice(11, 16), x = h[w]
  if (x && t >= x[0] && t < x[1]) return { open: true, text: `Ochiq, ${x[1]} gacha` }
  if (x && t < x[0]) return { open: false, text: `Yopiq, bugun ${x[0]} da ochiladi` }
  for (let i = 1; i <= 7; i++) { const k = (w + i - 1) % 7 + 1; if (h[k]) return { open: false, text: `Yopiq, ${i === 1 ? 'ertaga' : DAYS[k - 1].toLowerCase()} ${h[k][0]} da ochiladi` } }
  return null
}
export function km(a1: number, o1: number, a2: number, o2: number) {
  const r = Math.PI / 180, x = Math.sin((a2 - a1) * r / 2) ** 2 + Math.cos(a1 * r) * Math.cos(a2 * r) * Math.sin((o2 - o1) * r / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(Math.min(1, x)))
}
export const mapUrl = (lat: number, lng: number) => `https://www.google.com/maps?q=${lat},${lng}`
/** "12 daqiqa oldin" */
export const ago = (iso: string) => { const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000)); return m < 1 ? 'hozirgina' : m < 60 ? `${m} daqiqa oldin` : m < 1440 ? `${Math.floor(m / 60)} soat oldin` : `${Math.floor(m / 1440)} kun oldin` }
/** Muddatgacha qolgan vaqt */
export const leftText = (iso: string | null) => { if (!iso) return ''; const h = (Date.parse(iso) - Date.now()) / 3600000; return h <= 0 ? 'tugagan' : h < 1 ? `${Math.ceil(h * 60)} daqiqa qoldi` : h < 48 ? `${Math.floor(h)} soat qoldi` : `${Math.round(h / 24)} kun qoldi` }
export const subEnd = (s: { trial_until: string | null; paid_until: string | null } | null) => { const l = [s?.paid_until, s?.trial_until].filter(Boolean) as string[]; return l.length ? l.sort((a, b) => Date.parse(b) - Date.parse(a))[0] : null }
/** Brend rangida oq yozuv o'qilmasa, qora yozuv */
export const inkOn = (hex: string) => { const c = [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4 }); return 1.05 / (.2126 * c[0] + .7152 * c[1] + .0722 * c[2] + .05) >= 3.6 ? '#fff' : '#111827' }
/** Mijozga beriladigan havola: do'konning o'z manzili, sotuvchi panelinikidan boshqa */
export const shopUrl = (slug: string) => SHOP_URL ? `${SHOP_URL}/${slug === 'shop' ? 'shop/' : ''}${slug}` : `${location.origin}/shop/${slug}`
const lum = (h: string) => { const c = [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4 }); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2] }
/** Do'kon rangining oq ustida o'qiladigan (kamida 5:1) ko'rinishi */
export function textOf(hex: string) {
  let h = hex; for (let i = 0; i < 24 && 1.05 / (lum(h) + .05) < 5; i++) h = '#' + [1, 3, 5].map((k) => Math.round(parseInt(h.slice(k, k + 2), 16) * .92).toString(16).padStart(2, '0')).join('')
  return h
}
/** Do'kon hozir buyurtma olish huquqiga egami */
export const subLive = (a: { state: SubState; store: { trial_until: string | null; paid_until: string | null } | null }) => a.state === 'trial' || a.state === 'active' || (a.state === 'pending' && Date.parse(subEnd(a.store) ?? '') > Date.now())
