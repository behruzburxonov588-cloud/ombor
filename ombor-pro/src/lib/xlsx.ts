// Kichik Excel o'quvchi va yozuvchi (tashqi kutubxonasiz): .xlsx va .csv
export type Cell = string | number
const MAX_ROWS = 5000

const u16 = (d: DataView, p: number) => d.getUint16(p, true)
const u32 = (d: DataView, p: number) => d.getUint32(p, true)

async function unzip(buf: ArrayBuffer): Promise<(name: string) => Promise<string | null>> {
  const d = new DataView(buf), dec = new TextDecoder()
  let e = buf.byteLength - 22
  while (e >= 0 && u32(d, e) !== 0x06054b50) e--
  if (e < 0) throw new Error("Fayl buzilgan yoki Excel fayli emas")
  const files = new Map<string, { m: number; n: number; at: number }>()
  for (let i = 0, p = u32(d, e + 16), c = u16(d, e + 10); i < c && u32(d, p) === 0x02014b50; i++) {
    const nl = u16(d, p + 28)
    files.set(dec.decode(new Uint8Array(buf, p + 46, nl)).replace(/^\//, ''), { m: u16(d, p + 10), n: u32(d, p + 20), at: u32(d, p + 42) })
    p += 46 + nl + u16(d, p + 30) + u16(d, p + 32)
  }
  return async (name) => {
    const f = files.get(name); if (!f) return null
    const raw = new Uint8Array(buf, f.at + 30 + u16(d, f.at + 26) + u16(d, f.at + 28), f.n)
    if (f.m === 0) return dec.decode(raw)
    if (f.m !== 8) throw new Error("Fayl himoyalangan yoki qo'llab-quvvatlanmaydi")
    if (!('DecompressionStream' in window)) throw new Error("Brauzeringiz eski. Yangilang yoki faylni .csv qilib saqlang")
    // Kichik fayl ichidan ulkan ma'lumot chiqsa, brauzer qotmasligi uchun chegara
    const rd = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
    const td = new TextDecoder(); let out = '', size = 0
    for (;;) { const { done, value } = await rd.read(); if (done) break; size += value.length; if (size > 80e6) { void rd.cancel(); throw new Error('Fayl juda katta') } out += td.decode(value, { stream: true }) }
    return out + td.decode()
  }
}

const xml = (s: string) => new DOMParser().parseFromString(s, 'text/xml')
const tags = (n: Document | Element, t: string) => Array.from(n.getElementsByTagNameNS('*', t))
// Rich text bo'laklari qo'shiladi, yaponcha o'qilish izohi (rPh) tashlanadi
const textOf = (n: Element) => tags(n, 't').filter((t) => t.parentElement?.localName !== 'rPh').map((t) => t.textContent ?? '').join('')
const colOf = (ref: string) => { let c = 0; for (const ch of ref.replace(/\d+$/, '')) c = c * 26 + ch.charCodeAt(0) - 64; return c - 1 }

async function readXlsx(buf: ArrayBuffer): Promise<Cell[][]> {
  const get = await unzip(buf)
  const wb = await get('xl/workbook.xml'); if (!wb) throw new Error('Bu Excel (.xlsx) fayli emas')
  const sheets = tags(xml(wb), 'sheet'), sh = sheets.find((s) => !s.getAttribute('state')) ?? sheets[0]
  const rid = sh && Array.from(sh.attributes).find((a) => a.localName === 'id' && a.name !== 'id')?.value
  const rels = await get('xl/_rels/workbook.xml.rels')
  const target = rels && tags(xml(rels), 'Relationship').find((r) => r.getAttribute('Id') === rid)?.getAttribute('Target')
  const body = await get(target ? (target.startsWith('/') ? target.slice(1) : 'xl/' + target) : 'xl/worksheets/sheet1.xml')
  if (!body) throw new Error('Faylda jadval topilmadi')
  const ss = await get('xl/sharedStrings.xml'), shared = ss ? tags(xml(ss), 'si').map(textOf) : []
  const out: Cell[][] = []
  for (const row of tags(xml(body), 'row')) {
    const r: Cell[] = []; let next = 0
    for (const c of tags(row, 'c')) {
      const ref = c.getAttribute('r'), i = ref ? colOf(ref) : next; next = i + 1
      if (i > 60) continue
      const t = c.getAttribute('t'), v = tags(c, 'v')[0]?.textContent ?? ''
      r[i] = t === 's' ? shared[Number(v)] ?? '' : t === 'inlineStr' ? textOf(c) : t === 'str' || t === 'b' ? v : t === 'e' || v === '' ? '' : Number(v)
    }
    out.push(Array.from(r, (x) => x ?? ''))
    if (out.length > MAX_ROWS + 20) break
  }
  return out
}

function readCsv(buf: ArrayBuffer): Cell[][] {
  let s: string
  try { s = new TextDecoder('utf-8', { fatal: true }).decode(buf) } catch { s = new TextDecoder('windows-1251').decode(buf) }
  s = s.replace(/^\uFEFF/, '').replace(/^sep=.\r?\n/i, '')
  const head = s.slice(0, s.indexOf('\n') < 0 ? undefined : s.indexOf('\n'))
  const sep = [';', '\t', ','].map((x) => [x, head.split(x).length] as const).sort((a, b) => b[1] - a[1])[0][0]
  const out: string[][] = []; let row: string[] = [], cur = '', q = false
  for (let i = 0; i < s.length && out.length <= MAX_ROWS + 20; i++) {
    const c = s[i]
    if (q) { if (c === '"') { if (s[i + 1] === '"') { cur += '"'; i++ } else q = false } else cur += c }
    else if (c === '"' && !cur) q = true
    else if (c === sep) { row.push(cur); cur = '' }
    else if (c === '\n') { row.push(cur.replace(/\r$/, '')); out.push(row); row = []; cur = '' }
    else cur += c
  }
  if (cur || row.length) { row.push(cur); out.push(row) }
  return out
}

/** Birinchi varaqni qatorlar ko'rinishida o'qiydi (bo'sh qatorlarsiz) */
export async function readTable(file: File): Promise<Cell[][]> {
  if (file.size > 15e6) throw new Error('Fayl 15 MB dan katta')
  const buf = await file.arrayBuffer(), h = new Uint8Array(buf.slice(0, 4))
  if (h[0] === 0xd0 && h[1] === 0xcf) throw new Error("Bu eski .xls fayl. Excel'da oching va «Saqlash turi: .xlsx» qilib qayta saqlang")
  const rows = (h[0] === 0x50 && h[1] === 0x4b ? await readXlsx(buf) : readCsv(buf)).filter((r) => r.some((c) => String(c).trim() !== ''))
  if (rows.length > MAX_ROWS) throw new Error(`Bir faylda ${MAX_ROWS} tadan ko'p qator bo'lmasin. Faylni bo'lib kiriting`)
  return rows
}

// ---------- Yozish ----------
const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
const crc32 = (b: Uint8Array) => { let c = ~0; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0 }

function zip(files: [string, string][]): Blob {
  const enc = new TextEncoder(), parts: BlobPart[] = [], dir: BlobPart[] = []; let at = 0, dirLen = 0
  for (const [name, text] of files) {
    const n = enc.encode(name), b = enc.encode(text)
    const rec = (sig: number, len: number, off: number) => {
      const d = new DataView(new ArrayBuffer(len)); d.setUint32(0, sig, true); const o = off
      d.setUint16(o, 20, true); d.setUint16(o + 2, 0x800, true); d.setUint32(o + 6, 0x5a210000, true)
      d.setUint32(o + 10, crc32(b), true); d.setUint32(o + 14, b.length, true); d.setUint32(o + 18, b.length, true); d.setUint16(o + 22, n.length, true); return d
    }
    parts.push(rec(0x04034b50, 30, 4).buffer as ArrayBuffer, n, b)
    const c = rec(0x02014b50, 46, 6); c.setUint16(4, 20, true); c.setUint32(42, at, true)
    dir.push(c.buffer as ArrayBuffer, n); at += 30 + n.length + b.length; dirLen += 46 + n.length
  }
  const e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, dirLen, true); e.setUint32(16, at, true)
  return new Blob([...parts, ...dir, e.buffer as ArrayBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
}

/** Jadvalni .xlsx qilib yuklab beradi; birinchi qator ustun nomlari */
export function downloadXlsx(name: string, rows: Cell[][]) {
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
  // eslint-disable-next-line no-control-regex
  const cell = (v: Cell) => typeof v === 'number' ? `<c><v>${v}</v></c>` : `<c t="inlineStr"><is><t xml:space="preserve">${esc(v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ''))}</t></is></c>`
  const H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', M = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', P = 'http://schemas.openxmlformats.org/package/2006', T = 'application/vnd.openxmlformats-officedocument.spreadsheetml'
  const blob = zip([
    ['[Content_Types].xml', `${H}<Types xmlns="${P}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${T}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${T}.worksheet+xml"/></Types>`],
    ['_rels/.rels', `${H}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${H}<workbook xmlns="${M}" xmlns:r="${R}"><sheets><sheet name="Tovarlar" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${H}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`],
    ['xl/worksheets/sheet1.xml', `${H}<worksheet xmlns="${M}"><cols><col min="1" max="1" width="34" customWidth="1"/><col min="2" max="${Math.max(2, rows[0]?.length ?? 2)}" width="17" customWidth="1"/></cols><sheetData>${rows.map((r) => `<row>${r.map(cell).join('')}</row>`).join('')}</sheetData></worksheet>`],
  ])
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10000)
}
