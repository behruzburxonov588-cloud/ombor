// Hisobotni PDF qilib yuklash (tashqi kutubxonasiz). Sahifa rasm qilib chiziladi: kirillcha nomlar ham to'g'ri chiqadi
export interface PdfDoc { title: string; sub: string; stats: [string, string][]; tables: { title: string; head: string[]; rows: string[][]; /** ustunlar kengligi ulushi */ w: number[] }[] }
const W = 1240, H = 1754, M = 80, FONT = "'Inter Variable', Inter, system-ui, sans-serif"

function draw(doc: PdfDoc): HTMLCanvasElement[] {
  const pages: HTMLCanvasElement[] = []
  let g!: CanvasRenderingContext2D, y = 0
  const text = (s: string, x: number, size: number, color = '#111827', weight = 400, right = false, max = 0) => {
    g.font = `${weight} ${size}px ${FONT}`; g.fillStyle = color; g.textAlign = right ? 'right' : 'left'
    if (max && g.measureText(s).width > max) { while (s.length > 1 && g.measureText(s + '…').width > max) s = s.slice(0, -1); s += '…' }
    g.fillText(s, x, y)
  }
  const page = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); pages.push(c); y = M + 30 }
  page()
  text(doc.title, M, 38, '#111827', 700); y += 40; text(doc.sub, M, 21, '#64748B'); y += 46
  doc.stats.forEach(([k, v], i) => {
    const col = i % 3, w = (W - 2 * M) / 3, x = M + col * w
    g.fillStyle = '#F6F7FB'; g.fillRect(x, y - 8, w - 14, 88)
    const y0 = y; y = y0 + 22; text(k, x + 16, 18, '#64748B', 400, false, w - 46); y = y0 + 58; text(v, x + 16, 27, '#111827', 700, false, w - 46); y = y0
    if (col === 2 || i === doc.stats.length - 1) y += 102
  })
  for (const t of doc.tables) {
    const sum = t.w.reduce((a, b) => a + b, 0), ws = t.w.map((x) => x / sum * (W - 2 * M))
    const head = () => { g.fillStyle = '#EEF0FE'; g.fillRect(M, y - 26, W - 2 * M, 38); line(t.head, '#3730A3', 600); y += 38 }
    const line = (r: string[], color: string, weight: number) => { let x = M; r.forEach((s, i) => { text(s, i ? x + ws[i] - 10 : x + 10, 19, color, weight, i > 0, ws[i] - 16); x += ws[i] }) }
    if (y > H - M - 160) page()
    y += 30; text(t.title, M, 25, '#111827', 700); y += 48; head()
    for (const r of t.rows) {
      if (y > H - M - 30) { page(); head() }
      line(r, '#111827', 400); g.fillStyle = '#E5E7EB'; g.fillRect(M, y + 11, W - 2 * M, 1); y += 36
    }
  }
  pages.forEach((c, i) => { g = c.getContext('2d')!; y = H - 40; text('Ombor Pro', M, 17, '#94A3B8'); text(`${i + 1} / ${pages.length}`, W - M, 17, '#94A3B8', 400, true) })
  return pages
}

export async function downloadPdf(name: string, doc: PdfDoc) {
  await document.fonts?.ready
  const pages = draw(doc), enc = new TextEncoder(), parts: Uint8Array[] = [], at: number[] = []
  let len = 0
  const put = (b: Uint8Array | string) => { const u = typeof b === 'string' ? enc.encode(b) : b; parts.push(u); len += u.length }
  const obj = (n: number, body: string, bin?: Uint8Array) => { at[n] = len; put(`${n} 0 obj\n${body}\n`); if (bin) { put('stream\n'); put(bin); put('\nendstream\n') } put('endobj\n') }
  put('%PDF-1.4\n')
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>')
  obj(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`)
  for (let i = 0; i < pages.length; i++) {
    const n = 3 + i * 3, blob = await new Promise<Blob>((ok, no) => pages[i].toBlob((b) => b ? ok(b) : no(new Error('PDF tayyorlanmadi')), 'image/jpeg', 0.92)), jpg = new Uint8Array(await blob.arrayBuffer()), c = 'q 595 0 0 842 0 0 cm /I Do Q'
    obj(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /I ${n + 1} 0 R >> >> /Contents ${n + 2} 0 R >>`)
    obj(n + 1, `<< /Type /XObject /Subtype /Image /Width ${W} /Height ${H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>`, jpg)
    obj(n + 2, `<< /Length ${c.length} >>`, enc.encode(c))
  }
  const start = len, total = 3 + pages.length * 3
  put(`xref\n0 ${total}\n0000000000 65535 f \n${Array.from({ length: total - 1 }, (_, i) => String(at[i + 1]).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`)
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(parts as BlobPart[], { type: 'application/pdf' })); a.download = name; a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10000)
}
