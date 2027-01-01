// Chop etish dasturini printersiz sinash: node print-agent/sinov.mjs
// --test rejimida qog'oz o'rniga vaqtinchalik papkaga fayl yoziladi.
import { spawn } from 'node:child_process'
import { deflateSync, crc32 } from 'node:zlib'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import http from 'node:http'

const exe = join(import.meta.dirname, '../public/dastur/OmborProPrint.exe'), dir = mkdtempSync(join(tmpdir(), 'ombor-print-')), port = 17899
const site = 'http://localhost:5173'
let bad = 0
const ok = (n, v, more = '') => { if (!v) bad++; console.log(v ? 'OK  ' : 'XATO', n, more) }
const req = (method, path, { origin = site, token, body, host } = {}) => new Promise((res, rej) => {
  const b = body === undefined ? undefined : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body))
  const r = http.request({ host: '127.0.0.1', port, method, path, agent: false, headers: { ...(origin ? { origin } : {}), ...(token ? { authorization: 'Bearer ' + token } : {}), ...(host ? { host } : {}), ...(b ? { 'content-length': b.length } : {}) } }, (m) => { let s = ''; m.on('data', (d) => (s += d)); m.on('end', () => res({ s: m.statusCode, h: m.headers, j: s ? JSON.parse(s) : null })) })
  r.on('error', rej); r.end(b)
})
const png = (w, h) => {
  const raw = Buffer.alloc((w + 1) * h, 255); for (let y = 0; y < h; y++) { raw[y * (w + 1)] = 0; for (let x = 0; x < 8; x++) raw[y * (w + 1) + 1 + x] = 0 }
  const ch = (t, d) => { const o = Buffer.alloc(12 + d.length); o.writeUInt32BE(d.length); o.write(t, 4); d.copy(o, 8); o.writeUInt32BE(crc32(o.subarray(4, 8 + d.length)), 8 + d.length); return o }
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w); ih.writeUInt32BE(h, 4); ih[8] = 8
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), ch('IHDR', ih), ch('IDAT', deflateSync(raw)), ch('IEND', Buffer.alloc(0))]).toString('base64')
}
const wait = async (token, id) => { for (let i = 0; i < 60; i++) { const r = await req('GET', '/job?id=' + id, { token }); if (['sent', 'error'].includes(r.j.state)) return r.j; await new Promise((x) => setTimeout(x, 250)) } return { state: 'timeout' } }
const start = async () => { const p = spawn(exe, ['--test', dir, '--port', String(port)]); for (let i = 0; i < 40; i++) { try { await req('GET', '/status'); break } catch { await new Promise((x) => setTimeout(x, 200)) } } return p }
let p = await start()
try {
  const st = await req('GET', '/status'); ok('holat', st.j.app === 'ombor-print' && !st.j.paired, 'v' + st.j.version)
  ok('saytdagi versiya raqami bir xil', readFileSync(join(import.meta.dirname, '../src/lib/agent.ts'), 'utf8').includes(`AGENT_VERSION = '${st.j.version}'`))
  ok("ruxsatsiz printerlar ko'rinmaydi", (await req('GET', '/printers')).s === 401)
  ok('ruxsatsiz chop etilmaydi', (await req('POST', '/print', { body: {} })).s === 401)
  ok('begona host (DNS aldash) rad', (await req('GET', '/status', { host: 'evil.com:' + port })).s === 403)
  ok("http begona sayt rad", (await req('GET', '/status', { origin: 'http://evil.com' })).s === 403)
  const pre = await req('OPTIONS', '/print'); ok('brauzer ruxsati (CORS)', pre.s === 204 && pre.h['access-control-allow-origin'] === site)
  const token = (await req('POST', '/pair', { body: '' })).j.token; ok('ulandi', token?.length > 40)
  const token2 = (await req('POST', '/pair', { body: '' })).j.token; ok('ikkinchi brauzer birinchisini uzmaydi', token2 !== token && (await req('GET', '/printers', { token })).s === 200 && (await req('GET', '/printers', { token: token2 })).s === 200)
  ok("noto'g'ri kalit rad", (await req('GET', '/printers', { token: token + 'x' })).s === 401)
  ok("boshqa sayt shu kalit bilan kirolmaydi", (await req('GET', '/printers', { token, origin: 'https://evil.com' })).s === 401)
  const pr = (await req('GET', '/printers', { token })).j.printers; const pdf = pr.find((x) => /pdf/i.test(x.name)); ok("virtual printer ajratildi", pdf?.virtual === true, pr.map((x) => x.name + (x.virtual ? ' (virtual)' : '')).join(', '))
  const J = (id, x) => ({ id, printer: pdf.name, kind: 'etiketka', mode: 'driver', w: 58, h: 30, dpi: 203, gap: 2, pages: [{ png: png(464, 240), n: 1 }], ...x })
  const t0 = Date.now(); await req('POST', '/print', { token, body: J('a1', { pages: [{ png: png(464, 240), n: 2 }, { png: png(464, 240), n: 3 }] }) }); const a1 = await wait(token, 'a1'); ok('drayver orqali oynasiz chiqdi', a1.state === 'sent', `${Date.now() - t0} ms ${a1.error ?? ''}`)
  ok("drayver o'lchami boshqa bo'lsa ogohlantiradi", /58 × 30/.test(a1.warn ?? ''), a1.warn)
  await Promise.all([1, 2, 3].map(() => req('POST', '/print', { token, body: J('d1', { mode: 'tspl' }) }))); await wait(token, 'd1')
  ok('uch marta bosilsa ham bitta chiqdi', readdirSync(dir).filter((f) => f.endsWith('.bin')).length === 1)
  const bin = () => readFileSync(join(dir, readdirSync(dir).filter((f) => f.endsWith('.bin')).sort().at(-1)))
  ok('TSPL', bin().toString('latin1').startsWith('SIZE 58 mm,30 mm\r\nGAP 2 mm') && bin().length > 58 * 240)
  await req('POST', '/print', { token, body: J('e1', { kind: 'chek', mode: 'escpos', cut: true }) }); await wait(token, 'e1'); ok('ESC/POS', bin()[0] === 0x1b && bin()[10] === 0xff && bin().subarray(-4).equals(Buffer.from([0x1d, 0x56, 66, 0])))
  await req('POST', '/print', { token, body: J('z1', { mode: 'zpl' }) }); await wait(token, 'z1'); ok('ZPL', bin().toString('latin1').startsWith('^XA^PW464^LL240'))
  await req('POST', '/print', { token, body: J('y1', { printer: "Yo'q printer" }) }); const y = await wait(token, 'y1'); ok("yo'q printer xatosi", y.state === 'error', y.error)
  for (const [n, x] of [['yaroqsiz tur', { mode: 'cmd' }], ['yaroqsiz rasm', { pages: [{ png: 'AAAA' }] }], ["bo'sh varaq", { pages: [] }], ['katta son', { pages: [{ png: png(16, 16), n: 99999 }] }], ['yaroqsiz raqam', { id: '../x' }]]) ok(n + ' rad etildi', (await req('POST', '/print', { token, body: { ...J('b' + n.length), ...x } })).s === 400)
  ok('buzuq JSON rad etildi', (await req('POST', '/print', { token, body: '{' })).s === 400)
  const pdfs = readdirSync(dir).filter((f) => f.endsWith('.pdf')); await new Promise((x) => setTimeout(x, 800))
  const txt = readFileSync(join(dir, pdfs[0])).toString('latin1'); const n = (txt.match(/\/Type\s*\/Page\b/g) ?? []).length; ok('2+3 etiketka = 5 varaq', n === 5, `${n} varaq ${txt.match(/\/MediaBox\s*\[[^\]]*\]/)?.[0]}`)
  p.kill(); await new Promise((x) => setTimeout(x, 500)); p = await start()
  ok("qayta yoqilganda ruxsat saqlanadi", (await req('GET', '/status', { token })).j.paired === true)
  ok('qayta yoqilgach eski ish takrorlanmaydi', (await req('POST', '/print', { token, body: J('a1') })).j.state === 'unknown')
} finally { p.kill(); await new Promise((x) => setTimeout(x, 400)); if (!process.argv.includes('--keep')) rmSync(dir, { recursive: true, force: true }); else console.log(dir) }
console.log(bad ? `${bad} ta xato` : "Hammasi o'tdi"); process.exit(bad ? 1 : 0)
