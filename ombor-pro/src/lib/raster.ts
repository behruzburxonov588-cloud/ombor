// Tayyor varaqni printer nuqtalariga (oq-qora rasmga) aylantiradi: qog'ozda ekrandagi bilan bir xil chiqadi
export async function toPng(el: HTMLElement, css: string, wMm: number, hMm: number, dots: number, dark: number): Promise<string> {
  const W = Math.round(wMm * dots), H = Math.round(hMm * dots), k = 96 / 25.4
  const NS = 'http://www.w3.org/2000/svg', doc = el.ownerDocument
  const svg = doc.createElementNS(NS, 'svg'), fo = doc.createElementNS(NS, 'foreignObject'), box = doc.createElement('div'), st = doc.createElement('style')
  svg.setAttribute('width', String(W)); svg.setAttribute('height', String(H)); svg.setAttribute('viewBox', `0 0 ${W / dots * k} ${H / dots * k}`)
  fo.setAttribute('width', '100%'); fo.setAttribute('height', '100%')
  st.textContent = css; box.append(st, el.cloneNode(true)); fo.append(box); svg.append(fo)
  const img = new Image()
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg))
  await img.decode()
  const c = document.createElement('canvas'); c.width = W; c.height = H
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.drawImage(img, 0, 0, W, H)
  const d = g.getImageData(0, 0, W, H), a = d.data
  for (let i = 0; i < a.length; i += 4) { const v = a[i] * 0.3 + a[i + 1] * 0.59 + a[i + 2] * 0.11 < dark ? 0 : 255; a[i] = a[i + 1] = a[i + 2] = v; a[i + 3] = 255 }
  g.putImageData(d, 0, 0)
  // Shtrix-kod chiziqlari aniq butun nuqtalarda bo'lsin, aks holda skaner o'qimaydi
  const o = el.getBoundingClientRect(), z = dots / k
  for (const s of el.querySelectorAll<SVGElement>('svg[data-bits]')) {
    const r = s.getBoundingClientRect(), bits = s.dataset.bits!, n = Math.max(1, Math.floor(r.width * z / bits.length + 0.05))
    const y = Math.round((r.top - o.top) * z), h = Math.round(r.height * z), x = Math.round((r.left - o.left + r.width / 2) * z - bits.length * n / 2)
    g.fillStyle = '#fff'; g.fillRect(Math.floor((r.left - o.left) * z) - 4, y - 2, Math.ceil(r.width * z) + 8, h + 4)
    g.fillStyle = '#000'; for (let i = 0; i < bits.length; i++) if (bits[i] === '1') g.fillRect(x + i * n, y, n, h)
  }
  return c.toDataURL('image/png').split(',')[1]
}
