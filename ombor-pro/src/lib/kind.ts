import { useSyncExternalStore } from 'react'
import { useShop } from '../session'
import { kindOf, shopCats, type Kind } from './kinds'
export * from './kinds'

// Tarozi odatda o'chiq. Tarozisi bor do'kon o'zi yoqadi (Sozlamalar → Uskunalar)
const scaleKey = (shopId: string) => 'ombor-scale-' + shopId
const subs = new Set<() => void>()
export function setScaleOn(shopId: string, on: boolean) { localStorage.setItem(scaleKey(shopId), on ? '1' : '0'); subs.forEach((f) => f()) }
function scaleOverride(shopId: string): boolean | null { const v = localStorage.getItem(scaleKey(shopId)); return v == null ? null : v === '1' }

const cache = new Map<string, Kind>()
export function useKind(): Kind {
  const { shop } = useShop()
  const ov = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => scaleOverride(shop.id))
  const own = shop.settings?.cats ?? [], key = shop.shop_type + '|' + ov + '|' + JSON.stringify(own)
  let k = cache.get(key)
  if (!k) {
    const b = kindOf(shop.shop_type)
    const scale = ov ?? false
    // Tarozi o'chirilgan bo'lsa, "kg" birligi ham taklif qilinmaydi (oziq-ovqatda saqlanadi)
    const units = scale ? (b.units.includes('kg') ? b.units : [...b.units, 'kg']) : b.units
    const cats = shopCats(b, own)
    k = { ...b, scale, units, cats }
    cache.set(key, k)
  }
  return k
}
