import { barcodeBits } from './barcode'
import { money } from './format'
import { printLabelPages } from './print'
import { dotsPerMm, getProfile, mine, readMine, type Profile } from './printer'

export interface LabelItem { name: string; sub?: string; price: number; perKg?: boolean; code: string | null }
export interface LabelOpts { shop: boolean; name: boolean; price: boolean; cur: boolean; code: boolean; fs: number; barH: number }
export interface LabelSize { w: number; h: number }
export const LABEL_SIZES: LabelSize[] = [{ w: 58, h: 30 }, { w: 58, h: 40 }, { w: 50, h: 30 }, { w: 50, h: 25 }, { w: 40, h: 30 }, { w: 40, h: 20 }, { w: 30, h: 20 }]

const KEY = 'ombor-etiketka'
export interface LabelPrefs extends LabelOpts, LabelSize {}
export const labelPrefs = (): LabelPrefs => {
  const base: LabelPrefs = { w: 58, h: 30, shop: true, name: true, price: true, cur: true, code: true, fs: 100, barH: 100 }
  try { return { ...base, ...JSON.parse(readMine(KEY) || '{}') } } catch { return base }
}
export const saveLabelPrefs = (p: LabelPrefs) => localStorage.setItem(mine(KEY), JSON.stringify(p))

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

// Chiziqlar printer nuqtasiga aniq tushsin: aks holda skaner o'qimaydi. Ikki yonida bo'sh joy (9 chiziq) qoladi.
function bars(code: string, w: number, h: number) {
  const dots = dotsPerMm(getProfile('etiketka').dpi), bits = barcodeBits(code), k = Math.max(1, Math.floor(w * dots / (bits.length + 18)))
  let x = ''
  for (let i = 0; i < bits.length; i++) if (bits[i] === '1') { let j = i; while (bits[j + 1] === '1') j++; x += `<rect x="${i}" y="0" width="${j - i + 1}" height="10"/>`; i = j }
  const bw = bits.length * k / dots
  // Rasm chapdan butun nuqtadan boshlanadi
  const left = Math.round((w * dots - bits.length * k) / 2) / dots
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" data-bits="${bits}" viewBox="0 0 ${bits.length} 10" preserveAspectRatio="none" shape-rendering="crispEdges" style="width:${bw}mm;height:${h.toFixed(2)}mm;display:block;margin-left:${left}mm">${x}</svg>`, ok: k >= 2 && (bits.length + 18) * k <= w * dots + 1 }
}
// Shu o'lchamda kod skanerda o'qiladigan bo'lib chiqadimi
export const codeFits = (code: string, s: LabelSize) => bars(code, s.w, 5).ok

export const LABEL_CSS = `
.etk{box-sizing:border-box;overflow:hidden;background:#fff;color:#000;font-family:Arial,Helvetica,sans-serif;text-align:center;display:flex;flex-direction:column;align-items:stretch;justify-content:space-between}
.etk div{line-height:1.12}
.etk .shop,.etk .nm,.etk .pr{margin:0 2mm}
.etk .shop{font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.etk .nm{overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow-wrap:anywhere;font-weight:600}
.etk .pr{font-weight:800;white-space:nowrap;font-variant-numeric:tabular-nums}
.etk .pr small{font-size:.5em;font-weight:700}
.etk .code{font-family:Consolas,'Courier New',monospace;letter-spacing:.2mm;font-weight:700}`

export function labelHtml(i: LabelItem, shopName: string, p: LabelPrefs) {
  const u = Math.min(p.h / 30, p.w / 50) // harflar etiketka bilan birga kattalashadi
  const price = money(i.price), code = p.code && i.code ? i.code : '', name = (i.name || 'Tovar nomi') + (i.sub ? ' ' + i.sub : '')
  const f = p.fs / 100, F = { shop: 3.5 * f, nm: (p.shop ? 3.1 : 3.6) * f, pr: (price.length > 9 ? 5.6 : 6.8) * f, bar: 5.6 * p.barH / 100, code: 2.7 }
  // Hammasi sig'maydigan bo'lsa, birga kichrayadi (matn kesilib qolmaydi)
  const lines = Math.min(2, Math.ceil(name.length * F.nm * u * 0.55 / (p.w - 4)))
  const need = ((p.shop ? F.shop : 0) + (p.name ? F.nm * lines : 0) + (p.price ? F.pr : 0)) * 1.12 * u + (code ? (F.bar + F.code * 1.12) * u + 0.4 : 0)
  const wide = p.price ? (price.length + (p.cur ? 3.4 : 0) + (i.perKg ? 1.6 : 0)) * F.pr * u * 0.55 : 0
  const pad = 1.3 * u, k = Math.min(1, (p.h - pad * 2) / need), kp = Math.min(k, (p.w - 4) / Math.max(1, wide))
  const mm = (n: number, z = k) => `font-size:${(n * u * z).toFixed(2)}mm`
  return `<div class="etk" style="width:${p.w}mm;height:${p.h}mm;padding:${pad.toFixed(2)}mm 0">
    ${p.shop ? `<div class="shop" style="${mm(F.shop)}">${esc(shopName)}</div>` : ''}
    ${p.name ? `<div class="nm" style="${mm(F.nm)}">${esc(name)}</div>` : ''}
    ${p.price ? `<div class="pr" style="${mm(F.pr, kp)}">${price}${p.cur || i.perKg ? ` <small>${p.cur ? "so'm" : ''}${i.perKg ? ' / kg' : ''}</small>` : ''}</div>` : ''}
    ${code ? `<div>${bars(code, p.w, F.bar * u * k).svg}<div class="code" style="${mm(F.code)};margin-top:.4mm">${esc(code)}</div></div>` : ''}
  </div>`
}

export function printLabels(list: { item: LabelItem; n: number }[], shopName: string, p: LabelPrefs, profile?: Profile, quiet?: 'etiketka') {
  const total = list.reduce((a, x) => a + x.n, 0)
  return printLabelPages(LABEL_CSS, list.map(({ item, n }) => ({ html: labelHtml(item, shopName, p), n })), p.w, p.h, `${total} ta etiketka`, profile, quiet)
}
export const TEST_LABEL: LabelItem = { name: 'Sinov etiketkasi', price: 25000, code: '2000000000008' }
