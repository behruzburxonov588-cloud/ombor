// Chop etish: bitta bosish = bitta ish. Ish kompyuterdagi Ombor Pro Print dasturiga boradi, hech qanday oyna ochilmaydi.
// Brauzerning o'z chop etish oynasi faqat foydalanuvchi ataylab tanlaganda ishlatiladi.
import { labelPrefs } from './label'
import { agentState, paired, refreshAgent, sendJob, type JobBody } from './agent'
import { dotsPerMm, getProfile, viaLabel, type PrintKind, type Profile } from './printer'
import { toPng } from './raster'

export { getProfile } from './printer'
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
const MM = 96 / 25.4

// ---------- Holat (ekrandagi xabar uchun) ----------
/** id: bitta ish (qayta chiqarilsa ham o'sha raqam); quiet: sinov, natijasi sahifaning o'zida ko'rinadi */
export type PrintNote = { id: number; quiet?: PrintKind } & (
  | { t: 'busy'; kind: PrintKind; n: number }
  | { t: 'sent'; kind: PrintKind; warn?: string }
  /** setup: hali sozlanmagan; error: aniq chiqmadi; unknown: noma'lum */
  | { t: 'setup' | 'error' | 'unknown'; kind: PrintKind; text: string; auto: boolean; retry: () => void; browser: () => void })
const listeners = new Set<(n: PrintNote) => void>()
export const onPrint = (f: (n: PrintNote) => void) => { listeners.add(f); return () => { listeners.delete(f) } }
const say = (n: PrintNote) => listeners.forEach((f) => f(n))

export interface PrintLog { at: string; kind: PrintKind; title: string; printer: string; state: 'sent' | 'error' | 'unknown'; text: string }
const LOG = 'ombor-print-log'
export const printLog = (): PrintLog[] => { try { return JSON.parse(localStorage.getItem(LOG) || '[]') } catch { return [] } }
const logIt = (x: PrintLog) => { try { localStorage.setItem(LOG, JSON.stringify([x, ...printLog()].slice(0, 30))) } catch { /* */ } }

// ---------- Ko'rinish ----------
export const RECEIPT_CSS = `
.rc{box-sizing:border-box;font-family:Arial,Helvetica,sans-serif;font-weight:500;line-height:1.38;color:#000;background:#fff;font-variant-numeric:tabular-nums;margin:0 auto;overflow-wrap:anywhere}
.rc .r{display:flex;justify-content:space-between;gap:.7em}.rc .r span:last-child{text-align:right;white-space:nowrap}
.rc .r.b{font-weight:800;font-size:1.08em}
.rc-head{text-align:center;padding-bottom:.5em;border-bottom:.4mm solid #000;margin-bottom:.5em}
.rc-logo{display:block;margin:0 auto .3em;max-width:60%;max-height:18mm}
.rc-shop{font-size:1.45em;font-weight:800;margin-bottom:.1em;line-height:1.2}
.rc-meta,.rc-items{padding-bottom:.5em;border-bottom:.3mm dashed #000;margin-bottom:.5em}
.rc-items{display:flex;flex-direction:column;gap:.35em}
.rc-nm,.rc-item .r span:last-child{font-weight:700}
.rc-total{display:flex;justify-content:space-between;gap:.4em;font-size:1.45em;font-weight:800;padding:.3em 0;margin:.35em 0;border-top:.4mm solid #000;border-bottom:.4mm solid #000}
.rc-total span:last-child{white-space:nowrap}
.rc-foot{text-align:center;margin-top:.8em;font-weight:600}
.rc-bc{height:10mm;margin:.6em 4mm 0}.rc-bc svg{width:100%;height:100%;display:block}
.rc-by{text-align:center;font-size:.8em;margin-top:.2em}`

const LABEL_RC_CSS = `
.lr{box-sizing:border-box;position:relative;overflow:hidden;background:#fff;color:#000;break-after:page;page-break-after:always;font-family:Arial,Helvetica,sans-serif;font-weight:500;line-height:1.18;font-variant-numeric:tabular-nums}
.lr:last-child{break-after:auto;page-break-after:auto}
.lr .r{display:flex;justify-content:space-between;gap:1.5mm}.lr .r span:last-child{text-align:right;font-weight:700}
.lr .r.b{font-weight:800}
.lr .rc-shop{font-size:1.3em;font-weight:800;text-align:center}.lr .rc-h{text-align:center;font-weight:700}
.lr .rc-item{display:flex;flex-wrap:wrap;column-gap:2mm;padding:.25mm 0}.lr .rc-nm{font-weight:700;overflow-wrap:anywhere}.lr .rc-item .r{flex:1 0 auto;max-width:100%;flex-wrap:wrap}.lr .rc-item .r span{white-space:nowrap}.lr .rc-item .r span:last-child{margin-left:auto}
.lr .rc-total{display:flex;justify-content:space-between;gap:0 1.5mm;font-size:1.4em;font-weight:800;border-top:.25mm solid #000;margin-top:.4mm;padding-top:.3mm;flex-wrap:wrap}.lr .rc-total span:last-child{margin-left:auto;white-space:nowrap}
.lr.sm .r{gap:0 1mm}.lr.sm .rc-total{font-size:1.12em}.lr.sm .rc-shop{font-size:1.1em}
.lr .rc-foot{text-align:center;font-weight:600;padding-top:.4mm}
.lr .rc-pg{position:absolute;right:2mm;bottom:.8mm;font-size:2.3mm;line-height:1;font-weight:700}`

/** Bosma eni: 80 mm qog'ozda 72 mm, 58 mm qog'ozda 48 mm */
export const bodyWidth = (paper: 58 | 80) => (paper === 80 ? 72 : 48)
export const receiptStyle = (paper: 58 | 80, p: Pick<Profile, 'font' | 'margin'>) => `width:${bodyWidth(paper)}mm;padding:1mm ${p.margin}mm 3mm;font-size:${((paper === 80 ? 3.3 : 2.85) * p.font / 100).toFixed(2)}mm`

// Chek qatorlarini etiketkalarga bo'ladi: qator o'rtasidan kesilmaydi, sig'magani keyingi yorliqqa o'tadi
function toLabels(doc: Document, w: number, h: number) {
  const src = doc.querySelector('.rc-src') as HTMLElement
  src.querySelectorAll('.rc-bc,.rc-by,.rc-opt,.rc-logo').forEach((x) => x.remove())
  const rows = [...src.children].flatMap((x) => (x.matches('.rc-head,.rc-meta,.rc-items') ? [...x.children] : [x])) as HTMLElement[]
  src.querySelectorAll('.rc-head > :not(.rc-shop)').forEach((x) => x.classList.add('rc-h'))
  src.remove()
  const font = Math.max(2.4, Math.min(2.8, w / 20)), pad = 1.2
  const pack = (foot: number, list = rows) => {
    doc.body.replaceChildren()
    const page = () => {
      const p = doc.createElement('div'), b = doc.createElement('div')
      p.className = w < 45 ? 'lr sm' : 'lr'; p.style.cssText = `width:${w}mm;height:${h}mm;padding:${pad}mm 2mm;font-size:${font}mm`
      p.append(b); doc.body.append(p)
      return b
    }
    const max = (h - pad * 2 - foot) * MM
    let cur = page()
    for (const x of list) {
      cur.append(x)
      if (cur.getBoundingClientRect().height > max && cur.children.length > 1) { cur = page(); cur.append(x) }
    }
    return doc.querySelectorAll('.lr')
  }
  // Telefon, mijoz bergan pul va rahmat yozuvi yangi yorliq talab qilsa, qog'ozni tejab tashlab ketamiz
  const main = rows.filter((x) => !x.matches('.rc-ext,.rc-foot'))
  if (pack(0).length === 1 || pack(0, main).length === 1) return
  const less = pack(2.6, main).length
  const pages = pack(2.6).length > less ? pack(2.6, main) : doc.querySelectorAll('.lr')
  pages.forEach((p, i) => { const n = doc.createElement('div'); n.className = 'rc-pg'; n.textContent = `${i + 1}/${pages.length}`; p.append(n) })
}

// ---------- Varaqlarni tayyorlash ----------
interface Sheet { css: string; html: string; w: number; counts?: number[]; layout?: (doc: Document) => void; sel: string; h: number | null }
// Har bir ish o'z varag'ida tayyorlanadi: ketma-ket ikki chek yuborilsa, biri ikkinchisini buzmaydi
function frame(s: Sheet) {
  const f = document.createElement('iframe')
  f.className = 'print-frame'; f.title = 'Chop etish'; f.setAttribute('aria-hidden', 'true')
  f.style.cssText = 'position:fixed;left:-10000px;top:0;width:420px;height:800px;border:0;visibility:hidden'
  document.body.appendChild(f)
  const doc = f.contentDocument!
  doc.open()
  doc.write(`<!doctype html><html lang="uz"><head><meta charset="utf-8"><title>Chop etish</title><style>*{-webkit-print-color-adjust:exact;print-color-adjust:exact}html,body{margin:0;padding:0;background:#fff}${s.css}</style></head><body>${s.html}</body></html>`)
  doc.close()
  s.layout?.(doc)
  return { win: f.contentWindow!, doc, els: [...doc.querySelectorAll<HTMLElement>(s.sel)], close: () => f.remove() }
}
async function settle(doc: Document) { await Promise.all([...doc.images].map((i) => i.decode().catch(() => {}))) }

/** Tayyor varaqlar (sinov va ko'rish uchun ham ishlatiladi) */
export async function renderSheet(s: Sheet, p: Profile) {
  const first = frame(s)
  try {
    await settle(first.doc)
    const h = s.h ?? Math.ceil(first.els[0].getBoundingClientRect().height / MM) + 1
    const pages: { png: string; n: number }[] = []
    for (let i = 0; i < first.els.length; i++) pages.push({ png: await toPng(first.els[i], s.css, s.w, h, dotsPerMm(p.dpi), [105, 135, 165, 190, 212][p.density - 1] ?? 165), n: s.counts?.[i] ?? 1 })
    return { w: s.w, h, pages }
  } finally { first.close() }
}

async function browserPrint(s: Sheet) {
  const copies = s.counts
  const { win, doc, els, close } = frame(s)
  await settle(doc) // do'kon belgisi yuklanmasdan o'lchansa, chek oxiri kesilib qoladi
  const h = s.h ?? Math.ceil(els[0].getBoundingClientRect().height / MM) + 1
  if (copies) els.forEach((el, i) => { for (let k = 1; k < copies[i]; k++) el.after(el.cloneNode(true)) })
  const st = doc.createElement('style'); st.textContent = `@page{size:${s.w}mm ${s.h ?? Math.max(h + 3, s.w + 1)}mm;margin:0}`; doc.head.appendChild(st)
  win.addEventListener('afterprint', () => setTimeout(close, 1000)); setTimeout(() => { win.focus(); win.print() }, 60)
}

// ---------- Yuborish ----------
const running = new Set<string>()
let seq = 0
interface Opts { auto?: boolean; profile?: Profile; title: string; quiet?: PrintKind; id?: number }
async function submit(kind: PrintKind, s: Sheet, o: Opts): Promise<boolean> {
  const dup = kind + s.html + (s.counts ?? '')
  if (running.has(dup)) return false // ikki marta tez bosilsa ham bitta chiqadi
  running.add(dup)
  const auto = !!o.auto, id = o.id ?? ++seq, tag = { id, quiet: o.quiet }, again = () => { void submit(kind, s, { ...o, id, auto: false }) }, browser = () => { void browserPrint(s) }
  const fail = (t: 'setup' | 'error' | 'unknown', text: string) => { say({ ...tag, t, kind, text, auto, retry: again, browser }); return false }
  try {
    const p = o.profile ?? getProfile(kind)
    if (!paired() || !p.printer) return fail('setup', 'Printer hali sozlanmagan')
    say({ ...tag, t: 'busy', kind, n: s.counts?.reduce((a, b) => a + b, 0) ?? 1 })
    const [a0, r] = await Promise.all([refreshAgent(), renderSheet(s, p)])
    // Xato endigina tuzatilgan bo'lishi mumkin (qog'oz solindi): dastur eski holatni 3 soniya eslab turadi, yana bir so'raymiz
    const old = a0.printers.find((x) => x.name === p.printer)
    const a = !auto && old?.state === 'error' ? (await new Promise((f) => setTimeout(f, 3200)), await refreshAgent()) : a0
    const write = (state: PrintLog['state'], text: string) => logIt({ at: new Date().toISOString(), kind, title: o.title, printer: p.printer, state, text })
    if (a.link === 'unpaired') return fail('setup', 'Printer dasturi bilan ulanish kerak')
    if (a.link !== 'on') { write('error', "Printer bilan aloqa o'rnatilmadi"); return fail('error', "Printer bilan aloqa o'rnatilmadi. Ombor Pro Print dasturi ishlab turganini tekshiring.") }
    const dev = a.printers.find((x) => x.name === p.printer)
    if (!dev) { write('error', 'Printer topilmadi'); return fail('error', 'Printer topilmadi. Yoqilganini va USB simi ulanganini tekshiring.') }
    if (dev.virtual && !a.test) return fail('setup', 'Bu haqiqiy printer emas. Xprinterni tanlang.')
    if (a.paused) { write('error', "Chop etish to'xtatib qo'yilgan"); return fail('error', "Ombor Pro Print dasturida chop etish to'xtatib qo'yilgan. Soat yonidagi belgisidan davom ettiring.") }
    if (dev.state === 'offline' || dev.state === 'error') { write('error', dev.message); return fail('error', dev.message) }
    const body: JobBody = { printer: p.printer, kind, mode: p.mode, dpi: p.dpi, w: r.w, h: r.h, gap: p.gap, dx: p.dx, dy: p.dy, density: p.density === 3 ? 0 : [4, 7, 0, 12, 15][p.density - 1], cut: kind === 'chek' && p.cut, pages: r.pages }
    const x = await sendJob(crypto.randomUUID(), body)
    write(x.state, x.warn ?? x.text)
    if (x.state !== 'sent') return fail(x.state, x.text)
    say({ ...tag, t: 'sent', kind, warn: x.warn })
    // Printer keyin to'xtab qolsa (qog'oz tugasa), buni ham aytamiz
    setTimeout(async () => {
      const d = (await refreshAgent()).printers.find((q) => q.name === p.printer)
      if (d && (d.state === 'error' || d.state === 'offline')) say({ ...tag, t: 'sent', kind, warn: `${d.message}. Ish navbatda turibdi, tuzatsangiz o'zi chiqadi.` })
    }, 2500)
    return true
  } catch (e) {
    console.error(e); return fail('error', 'Chop etishda xatolik yuz berdi')
  } finally { running.delete(dup) }
}

function receiptSheet(inner: string, p: Profile): { kind: PrintKind; sheet: Sheet } {
  if (p.paper === 'etk') {
    const s = labelPrefs()
    return { kind: 'etiketka', sheet: { css: LABEL_RC_CSS, html: `<div class="rc-src">${inner}</div>`, w: s.w, h: s.h, sel: '.lr', layout: (doc) => toLabels(doc, s.w, s.h) } }
  }
  return { kind: 'chek', sheet: { css: RECEIPT_CSS, html: `<div class="rc" style="${receiptStyle(p.paper, p)}">${inner}</div>`, w: bodyWidth(p.paper), h: null, sel: '.rc' } }
}

/** Chek, to'lov cheki, Z-hisobot */
export function printReceipt(inner: string, title = 'Chek', o: { auto?: boolean; profile?: Profile; quiet?: PrintKind } = {}) {
  const p = o.profile ?? getProfile('chek'), x = receiptSheet(inner, p)
  return submit(x.kind, x.sheet, { title, auto: o.auto, quiet: o.quiet, profile: x.kind === 'chek' ? p : viaLabel(p) })
}
export function printLabelPages(css: string, pages: { html: string; n: number }[], w: number, h: number, title: string, profile?: Profile, quiet?: PrintKind) {
  return submit('etiketka', { css: css + '.etk{break-after:page;page-break-after:always}.etk:last-child{break-after:auto;page-break-after:auto}', html: pages.map((x) => x.html).join(''), counts: pages.map((x) => x.n), w, h, sel: '.etk' }, { title, profile, quiet })
}

export function testReceiptHtml(shopName: string, p: Profile) {
  const s = labelPrefs(), r = (a: string, b: string) => `<div class="r"><span>${a}</span><span>${b}</span></div>`
  return `<div class="rc-head"><div class="rc-shop">${esc(shopName)}</div><div>SINOV CHEKI</div></div><div class="rc-items">${r("Qog'oz", p.paper === 'etk' ? `${s.w} × ${s.h} mm` : p.paper + ' mm')}${r('Harflar', "O' G' Sh Ch")}${r('Raqamlar', '1 234 567 890')}</div><div class="rc-total"><span>JAMI</span><span>25 000 so'm</span></div><div class="rc-foot">Shu yozuv qog'ozga chiqqan bo'lsa, printer tayyor.</div>`
}
export { agentState }
