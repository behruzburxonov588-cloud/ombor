import { money } from '../lib/format'
import { daysTo, running, seasonOf, today } from './season'
import type { Banner, PublicStore } from './types'

/** Egasi reklama qo'ymaganda dastur o'zi chiqaradigan reklama. Do'kon ham, egasining ro'yxati ham shu yerdan oladi: ikkalasi doim bir xil */
export interface Auto { key: 'fasl' | 'arzon' | 'yetkazish'; look: string; title: string; text: string; product?: string; count?: string | null }
interface Item { id: string; name: string; price: number; old: number | null }

const cap = (t: string) => t[0].toUpperCase() + t.slice(1)
export const cut = (p: { price: number; old: number | null }) => (p.old ? Math.round((1 - p.price / p.old) * 100) : 0)
/** Chegirma yozuvi hozirgi narxdan hisoblanadi, narx o'zgarsa yozuv ham o'zgaradi */
export const saves = (p: { price: number; old: number | null }) => (p.old ? `${cut(p)}% arzonroq: ${money(p.old - p.price)} so'm tejaysiz` : '')
/** Eski bannerlarda joyi yozilmagan: birinchisi katta, qolgani kichik */
export const placeOf = (b: Banner, i: number) => b.place ?? (i ? 'kichik' : 'katta')

/** items: sotuvda bor va rasmi bor tovarlar */
export function autoAds(banners: Banner[], c: PublicStore['conf'], items: Item[]): Auto[] {
  const own = banners.filter((b, i) => placeOf(b, i) === 'katta' && running(b)), out: Auto[] = [], fest = c.season === 'off' ? null : seasonOf()
  if (c.ads_auto === false || own.length > 1) return out
  if (fest && !own.some((b) => b.look === fest.look && !b.product)) out.push({ key: 'fasl', look: fest.look, title: fest.title, text: fest.text, count: fest.count })
  const best = items.filter((x) => x.old && !banners.some((b) => b.product === x.id)).sort((a, b) => cut(b) - cut(a))[0]
  if (best) out.push({ key: 'arzon', look: 'olov', title: cap(best.name), text: saves(best), product: best.id })
  if (c.delivery && (!c.fee || c.free_from) && !c.zones.length && !own.some((b) => b.title === FREE)) out.push({ key: 'yetkazish', look: 'tun', title: FREE, text: c.fee ? `${money(c.free_from)} so'mdan boshlab bepul` : 'Har qanday buyurtma uchun' })
  return out
}
const FREE = 'Bepul yetkazamiz'

/** Bayram o'tgach tabrik turib qolmasin: oxirgi kuni o'zi qo'yiladi */
export function festEnd(): string | null {
  const f = seasonOf(), d = today(), y = d.slice(0, 4)
  if (f.id === 'yangiyil') return d.slice(5) >= '12-10' ? `${y}-12-31` : `${y}-01-10`
  return f.id === 'bahor' && f.count && daysTo(`${y}-03-21`) >= 0 ? `${y}-03-21` : null
}
