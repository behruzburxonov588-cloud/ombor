import type { Cell } from './xlsx'
import type { ImportRow, Product } from './types'
import { UNITS, money, qty } from './format'
import { catLabel, type Kind } from './kind'

export type FieldId = 'name' | 'barcode' | 'category' | 'unit' | 'buy' | 'sell' | 'stock' | 'min' | '-'
export const FIELDS: { value: FieldId; label: string }[] = [
  { value: 'name', label: 'Nomi' }, { value: 'barcode', label: 'Shtrix-kod' }, { value: 'category', label: "Bo'lim" }, { value: 'unit', label: "O'lchov" },
  { value: 'buy', label: 'Kelish narxi' }, { value: 'sell', label: 'Sotuv narxi' }, { value: 'stock', label: 'Qoldiq' }, { value: 'min', label: 'Nechta qolganda eslatish' }, { value: '-', label: "Kerak emas (o'tkazib yuborish)" },
]
const norm = (s: string) => s.toLowerCase().replace(/[‘’`ʻʼ]/g, "'").replace(/[._:*()/-]+/g, ' ').replace(/\s+/g, ' ').trim()

// Tartib muhim: aniqrog'i oldin tekshiriladi (o'zbekcha, kirillcha, ruscha, inglizcha)
const HEAD: [FieldId, RegExp][] = [
  ['min', /eng kam|minim|^min\b|миним|кам қолдиқ/],
  ['barcode', /shtrix|shtrih|strix|barcode|bar code|^ean|штрих|баркод/],
  ['category', /bo'lim|bolim|guruh|turkum|kategor|categor|group|групп|катег|гуруҳ|гурух|бўлим/],
  ['unit', /o'lchov|olchov|ulgov|birlig|^unit|ед ?изм|единиц|ўлчов|^ед$/],
  ['buy', /tannarx|tan narx|kelish|kirim narx|olingan narx|xarid narx|cost|buy|purchase|закуп|себест|приход|таннарх|келиш/],
  ['sell', /sotuv|sotish|chakana|narx|sell|price|цена|продаж|рознич|нарх|сотув|стоим/],
  ['stock', /qoldiq|soni|miqdor|^son$|stock|quantity|^qty|остат|кол во|колич|сони|қолдиқ|миқдор/],
  ['name', /nomi|^nom|tovar|mahsulot|name|product|наимен|назван|товар|номи|маҳсулот|махсулот/],
]
/** Ustun nomlarini maydonlarga moslaydi; har maydon bir marta olinadi */
export function autoMap(head: Cell[]): FieldId[] {
  const used = new Set<FieldId>()
  return head.map((h) => { const n = norm(String(h)), f = HEAD.find(([k, re]) => !used.has(k) && re.test(n))?.[0] ?? '-'; if (f !== '-') used.add(f); return f })
}
/** Ustun nomlari turgan qator (tepada sarlavha yoki sana bo'lishi mumkin) */
export function headRow(rows: Cell[][]) {
  const n = rows.slice(0, 15).findIndex((r) => autoMap(r).filter((f) => f !== '-').length >= 2)
  return Math.max(0, n)
}

/** Jadvaldagi son. thousands: "10,500" narxda o'n ming besh yuz deb o'qiladi */
export function toNum(c: Cell | undefined, thousands: boolean): number | null {
  if (typeof c === 'number') return c
  let s = String(c ?? '').replace(/[\s\u00a0\u202f']/g, '').replace(/[^\d.,-]/g, '').replace(/[.,]+$/, '')
  if (!s || s === '-') return null
  const a = s.lastIndexOf(','), b = s.lastIndexOf('.')
  if (a >= 0 && b >= 0) { const dec = a > b ? ',' : '.'; s = s.split(dec === ',' ? '.' : ',').join('').replace(dec, '.') }
  else if (a >= 0 || b >= 0) {
    const p = s.split(a >= 0 ? ',' : '.')
    s = p.length > 2 || (thousands && p[1].length === 3) ? p.join('') : p.join('.')
  }
  const n = Number(s); return Number.isFinite(n) ? n : null
}
const UNIT_SYN: Record<string, string> = { ta: 'dona', sht: 'dona', 'шт': 'dona', 'штук': 'dona', 'дона': 'dona', pcs: 'dona', 'кг': 'kg', kilo: 'kg', kilogramm: 'kg', 'гр': 'gramm', 'г': 'gramm', gr: 'gramm', g: 'gramm', 'л': 'litr', 'литр': 'litr', l: 'litr', 'м': 'metr', 'метр': 'metr', m: 'metr', 'м2': 'm2', 'м3': 'm3', 'мешок': 'qop', 'қоп': 'qop', 'т': 'tonna', 'тонна': 'tonna', 'рулон': 'rulon', 'лист': 'list', 'кор': 'quti', 'коробка': 'quti', 'қути': 'quti', 'пачка': 'pachka', 'пач': 'pachka', 'уп': 'pachka', 'компл': 'toplam', 'пара': 'juft', 'жуфт': 'juft' }

export type RowState = 'new' | 'upd' | 'err'
export interface Parsed { n: number; src: Cell[]; row: ImportRow; st: RowState; why?: string; note?: string }

export function parseRows(rows: Cell[][], first: number, map: FieldId[], products: Product[], kind: Kind, mode: 'add' | 'set'): Parsed[] {
  const at = Object.fromEntries(map.map((f, i) => [f, i]).filter(([f]) => f !== '-')) as Partial<Record<FieldId, number>>
  const byCode = new Map(products.filter((p) => p.barcode).map((p) => [p.barcode!, p]))
  const byName = new Map<string, Product[]>()
  for (const p of products) { const k = norm(p.name); byName.set(k, [...(byName.get(k) ?? []), p]) }
  const seen = new Set<string>()
  return rows.slice(first).map((src, i) => {
    const raw = (f: FieldId) => (at[f] == null ? '' : src[at[f]!] ?? '')
    const str = (f: FieldId) => { const v = raw(f); return (typeof v === 'number' && Number.isInteger(v) ? v.toFixed(0) : String(v)).trim() }
    const name = str('name').replace(/\s+/g, ' ').slice(0, 200), code = str('barcode').replace(/\s/g, '')
    const buy = toNum(raw('buy'), true), sell = toNum(raw('sell'), true), stock = toNum(raw('stock'), false), min = toNum(raw('min'), false)
    const uRaw = norm(str('unit')), unit = UNITS.find((u) => u.id === uRaw || norm(u.label) === uRaw)?.id ?? UNIT_SYN[uRaw]
    const cRaw = norm(str('category')), cat = kind.cats.find((c) => c.id === cRaw || norm(c.label) === cRaw)?.id ?? null
    const same = byName.get(norm(name)) ?? []
    const old = (code && byCode.get(code)) || (same.length === 1 && (!code || !same[0].barcode) ? same[0] : undefined)
    const row: ImportRow = { product_id: old?.id ?? null, name, barcode: code || null, category: cat, unit: unit ?? old?.unit ?? 'dona', buy: Math.round(buy ?? 0), sell: Math.round(sell ?? 0), stock: stock == null ? null : Math.round(stock * 1000) / 1000, min }
    const key = old ? 'p' + old.id : code ? 'c' + code : 'n' + norm(name)
    const why = !name ? "Nomi yo'q" : row.sell <= 0 ? "Sotuv narxi yo'q" : row.buy < 0 ? "Kelish narxi noto'g'ri" : (stock ?? 0) < 0 || (min ?? 0) < 0 ? "Qoldiq noto'g'ri"
      : /\de\+?\d/i.test(code) ? "Shtrix-kod to'liq emas (Excel qisqartirgan)" : code.length > 64 ? 'Shtrix-kod juda uzun' : seen.has(key) ? 'Faylda takrorlangan' : undefined
    if (!why) seen.add(key)
    const notes: string[] = []
    if (old) {
      if (old.sell_price !== row.sell) notes.push(`narx ${money(old.sell_price)} → ${money(row.sell)}`)
      if (row.stock != null) notes.push(`qoldiq ${qty(old.stock)} → ${qty(mode === 'set' ? row.stock : old.stock + row.stock)}`)
      if (unit && unit !== old.unit) notes.push("o'lchovi o'zgarmaydi")
    }
    if (row.sell > 0 && row.sell < row.buy) notes.push('sotuv narxi kelishdan past')
    if (uRaw && !unit) notes.push(`"${str('unit')}" o'lchovi tanilmadi`)
    if (cRaw && !cat) notes.push(`"${str('category')}" bo'limi yo'q`)
    return { n: first + i + 1, src, row, st: why ? 'err' as const : old ? 'upd' as const : 'new' as const, why, note: notes.join(', ') || undefined }
  })
}

export const TEMPLATE = (kind: Kind): Cell[][] => {
  const c = catLabel(kind, kind.cats[0]?.id) ?? ''
  return [['Tovar nomi', 'Shtrix-kod', "Bo'lim", "O'lchov", 'Kelish narxi', 'Sotuv narxi', 'Qoldiq', 'Eng kam qoldiq'],
    ['Namuna tovar 1', '4780000000011', c, 'dona', 10000, 13000, 24, 5], ['Namuna tovar 2', '', c, 'kg', 17000, 21000, 50, 10]]
}
