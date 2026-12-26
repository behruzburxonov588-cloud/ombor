// Printer sozlamalari: har bir kompyuter o'zi eslab qoladi (chek va etiketka alohida)
export type PrintKind = 'chek' | 'etiketka'
export type PrintMode = 'driver' | 'escpos' | 'tspl' | 'zpl'
/** etk: chek etiketka qog'oziga, etiketka printeridan chiqadi (bitta printer bo'lsa) */
export type Paper = 'etk' | 58 | 80

export interface Profile {
  printer: string; mode: PrintMode; dpi: 203 | 300
  /** 1 (och) … 5 (to'q) */
  density: number
  // chek
  paper: Paper; font: number; margin: number; cut: boolean
  // etiketka
  gap: number; dx: number; dy: number
}
export const MODES: { value: PrintMode; label: string; hint: string; kinds: PrintKind[] }[] = [
  { value: 'driver', label: 'Windows drayveri', hint: "Tavsiya etiladi: o'rnatilgan har qanday printer bilan", kinds: ['chek', 'etiketka'] },
  { value: 'escpos', label: 'ESC/POS', hint: "Chek printerlarining o'z tili", kinds: ['chek', 'etiketka'] },
  { value: 'tspl', label: 'TSPL', hint: "Xprinter etiketka printerlarining o'z tili", kinds: ['etiketka', 'chek'] },
  { value: 'zpl', label: 'ZPL', hint: 'Zebra va unga mos printerlar', kinds: ['etiketka'] },
]
const BASE: Profile = { printer: '', mode: 'driver', dpi: 203, density: 3, paper: 80, font: 100, margin: 1, cut: false, gap: 2, dx: 0, dy: 0 }
const key = (k: PrintKind) => 'ombor-printer-' + k

export function getProfile(k: PrintKind): Profile {
  const old = k === 'chek' ? localStorage.getItem('ombor-paper') : null
  const base = { ...BASE, ...(old ? { paper: (old === '58' ? 58 : old === '80' ? 80 : 'etk') as Paper } : {}) }
  try { return { ...base, ...JSON.parse(localStorage.getItem(key(k)) || '{}') } } catch { return base }
}
const subs = new Set<() => void>()
export const onProfile = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
export function saveProfile(k: PrintKind, p: Profile) { localStorage.setItem(key(k), JSON.stringify(p)); subs.forEach((f) => f()) }

/** Drayversiz printer o'z tilini o'zi aytadi, shunga qarab sozlaymiz */
export function presetFor(k: PrintKind, x: { name: string; lang?: string; direct?: boolean; dpi: number }): Partial<Profile> {
  const dpi = x.dpi >= 280 ? 300 : 203
  if (!x.direct) return { printer: x.name, dpi, mode: 'driver' }
  const mode = (x.lang || (k === 'chek' ? 'escpos' : 'tspl')) as PrintMode
  return { printer: x.name, dpi, mode, ...(k === 'chek' && mode === 'escpos' ? { paper: /58/.test(x.name) ? 58 as const : 80 as const, cut: true } : {}) }
}
/** Hali hech narsa tanlanmagan bo'lsa va mos printer bitta bo'lsa, o'zi sozlanadi.
 *  Printer qotib turganda nomsiz ("Printer (USB)") tanlangan bo'lsa, tuzalgach haqiqiy nomiga o'tadi. */
export function autoSetup(list: { name: string; lang?: string; direct?: boolean; dpi: number }[]) {
  for (const [k, lang] of [['chek', 'escpos'], ['etiketka', 'tspl']] as const) {
    const fit = list.filter((x) => x.direct && x.lang === lang)
    const now = getProfile(k).printer, lost = /^Printer \(USB/.test(now) && !list.some((x) => x.name === now)
    if (fit.length === 1 && (!configured(k) || lost)) saveProfile(k, { ...getProfile(k), ...presetFor(k, fit[0]) })
  }
}

/** Chek qaysi printerdan chiqadi: etiketka qog'ozi tanlansa, etiketka printeridan */
export const printerFor = (k: PrintKind, p = getProfile(k)): PrintKind => (k === 'chek' && p.paper === 'etk' ? 'etiketka' : k)
export const configured = (k: PrintKind) => !!getProfile(printerFor(k)).printer

export const dotsPerMm = (dpi: number) => (dpi === 203 ? 8 : dpi / 25.4)

const AUTO = 'ombor-print-after-sale'
export const autoPrint = () => localStorage.getItem(AUTO) === '1'
export const setAutoPrint = (v: boolean) => localStorage.setItem(AUTO, v ? '1' : '0')
