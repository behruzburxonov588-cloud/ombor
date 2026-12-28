import { useCallback, useEffect, useMemo, useState } from 'react'
import { ProductsHeader } from '../components/ProductsTabs'
import { Icon } from '../components/Icon'
import { ask } from '../components/Ask'
import { Thumb } from '../components/Thumb'
import { useToast } from '../components/Toast'
import { Picker } from '../components/Picker'
import { api, errText } from '../lib/api'
import { dateOf, money, parseNum, qty, timeOf } from '../lib/format'
import { resolveScan } from '../lib/barcode'
import { beep, isDesktop, useScanner } from '../lib/scanner'
import { useKind } from '../lib/kind'
import { useShop } from '../session'
import type { CountDoc, Product } from '../lib/types'

type F = 'all' | 'diff' | 'left'
type Scope = 'all' | 'cat' | 'low'
/** c: sanalgan soni, seen: shu paytdagi dasturdagi qoldiq (orada sotilgani hisobda qoladi), t: yozilgan matn */
interface Draft { at: string; who: string; scope: Scope; cat: string; ids: string[] | null; got: Record<string, { c: number; seen: number; t: string }> }
const LIMIT = 200
const r3 = (n: number) => Math.round(n * 1000) / 1000

// Inventarizatsiya: tovarlarni sanab, dasturdagi qoldiq bilan solishtirish
export function Count() {
  const { shop, user } = useShop()
  const kind = useKind()
  const toast = useToast()
  const KEY = 'ombor-sanash-' + shop.id
  const [ps, setPs] = useState<Product[]>([])
  const [past, setPast] = useState<CountDoc[]>([])
  const [dr, setDr] = useState<Draft | null>(() => { try { return JSON.parse(localStorage.getItem(KEY) || 'null') as Draft | null } catch { return null } })
  const [scope, setScope] = useState<Scope>('all')
  const [cat, setCat] = useState('')
  const [f, setF] = useState<F>('all')
  const [q, setQ] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const load = useCallback(() => api.products(shop.id).then((x) => { setPs(x); setErr('') }).catch((e) => setErr(errText(e))), [shop.id])
  useEffect(() => { void load(); api.countList(shop.id).then(setPast).catch(() => {}); const t = setInterval(load, 15000); return () => clearInterval(t) }, [load, shop.id])
  // Sanash yarmida to'xtasa ham yo'qolmaydi
  useEffect(() => { if (dr) localStorage.setItem(KEY, JSON.stringify(dr)); else localStorage.removeItem(KEY) }, [dr, KEY])

  const cats = kind.cats.filter((c) => ps.some((p) => p.category === c.id))
  const inScope = useMemo(() => { const ids = dr?.ids ? new Set(dr.ids) : null; return ids ? ps.filter((p) => ids.has(p.id)) : ps }, [ps, dr?.ids])
  const rows = useMemo(() => inScope.map((p) => { const g = dr?.got[p.id]; return { p, g, d: g ? r3(g.c - g.seen) : null } }), [inScope, dr?.got])
  const done = rows.filter((r) => r.g).length
  const minus = rows.reduce((a, r) => a + (r.d && r.d < 0 ? -r.d * r.p.buy_price : 0), 0)
  const plus = rows.reduce((a, r) => a + (r.d && r.d > 0 ? r.d * r.p.buy_price : 0), 0)
  const s = q.trim().toLowerCase()
  const shown = rows.filter((r) => (f === 'all' || (f === 'diff' ? !!r.d : !r.g)) && (!s || r.p.name.toLowerCase().includes(s) || !!r.p.barcode?.includes(s)))

  const set = (p: Product, t: string | null) => setDr((x) => {
    if (!x) return x
    const got = { ...x.got }
    if (t == null || t.trim() === '') delete got[p.id]; else got[p.id] = { c: r3(Math.max(0, parseNum(t))), seen: p.stock, t }
    return { ...x, got }
  })
  const step = (p: Product, n: number) => set(p, qty(r3(Math.max(0, (dr?.got[p.id]?.c ?? 0) + n))))
  function scan(code: string) {
    const r = resolveScan(code, ps)
    if (!r) { beep(false); toast(`"${code}" bazada yo'q`, 'err'); return }
    if (dr?.ids && !dr.ids.includes(r.product.id)) { beep(false); toast(`${r.product.name} bu sanashga kirmaydi`, 'err'); return }
    beep(); step(r.product, r.qty ?? 1); setF('all'); setQ(r.product.name)
  }
  useScanner(scan, !!dr)

  function begin() {
    const list = scope === 'cat' ? ps.filter((p) => p.category === cat) : scope === 'low' ? ps.filter((p) => p.stock <= p.min_stock) : null
    if (list && !list.length) return toast("Bu tanlovda tovar yo'q", 'err')
    setF('all'); setQ(''); setDr({ at: new Date().toISOString(), who: user.name, scope, cat, ids: list ? list.map((p) => p.id) : null, got: {} })
  }
  async function finish() {
    if (!dr) return
    const out = rows.filter((r) => r.g).map((r) => ({ product_id: r.p.id, counted: r.g!.c, seen: r.g!.seen }))
    const left = rows.length - out.length
    if (!await ask({ title: 'Sanash yakunlansinmi?', text: `${out.length} ta tovarning qoldig'i to'g'rilanadi.${left ? ` Sanalmagan ${left} ta tovar o'zgarmaydi.` : ''}`, ok: 'Yakunlash' })) return
    setBusy(true)
    try {
      const r = await api.applyCount(shop.id, out)
      toast(`${r.items} ta tovar sanaldi. Kamomad ${money(r.minus)}, ortiqcha ${money(r.plus)}`)
      setDr(null); void load(); api.countList(shop.id).then(setPast).catch(() => {})
    } catch (e) { toast(errText(e), 'err') } finally { setBusy(false) }
  }

  if (!dr) return (
    <>
      <ProductsHeader sub="Do'kondagi tovarni sanab, dasturdagi qoldiq bilan solishtiring" />
      {err && <div className="banner err">{err}</div>}
      <div className="cols">
        <section className="card pad col-main cnt-start">
          <span className="cs-ic"><Icon name="list" size={30} /></span>
          <h2 style={{ fontSize: 22 }}>Yangi sanash</h2>
          <p className="muted">Javondagi tovarni skaner qilib yoki sonini yozib chiqasiz. Oxirida kamomad va ortiqcha pul bilan ko'rinadi, qoldiq to'g'rilanadi.</p>
          <div className="seg-chips">
            <button className={'chip' + (scope === 'all' ? ' on' : '')} onClick={() => setScope('all')}>Hamma tovar</button>
            {cats.length > 0 && <button className={'chip' + (scope === 'cat' ? ' on' : '')} onClick={() => { setScope('cat'); if (!cat) setCat(cats[0].id) }}>Bo'lim bo'yicha</button>}
            <button className={'chip' + (scope === 'low' ? ' on' : '')} onClick={() => setScope('low')}>Faqat kam qolganlar</button>
          </div>
          {scope === 'cat' && <div style={{ width: 'min(320px, 100%)' }}><Picker value={cat} onChange={setCat} title="Qaysi bo'lim" options={cats.map((c) => ({ value: c.id, label: c.label }))} /></div>}
          <button className="btn ok big" disabled={!ps.length} onClick={begin}><Icon name="list" size={20} />Sanashni boshlash</button>
          <small className="muted">Sanash paytida savdo to'xtamaydi: orada sotilgan tovar hisobga olinadi.</small>
        </section>
        <aside className="col-side"><PastList list={past} /></aside>
      </div>
    </>
  )

  return (
    <>
      <ProductsHeader sub={`Boshlandi: ${dateOf(dr.at)} ${timeOf(dr.at)}${dr.who ? ' · ' + dr.who : ''}`} />
      {err && <div className="banner err">{err}</div>}
      <section className="cnt-prog">
        <div className="cp-l">
          <div className="num"><b>{done}</b> / {rows.length} ta sanaldi</div>
          <div className="cp-bar"><i style={{ width: (rows.length ? done / rows.length * 100 : 0) + '%' }} /></div>
        </div>
        <div className="cp-n num bad"><small>Kamomad</small><b>{minus ? '−' : ''}{money(minus)}</b></div>
        <div className="cp-n num over"><small>Ortiqcha</small><b>{plus ? '+' : ''}{money(plus)}</b></div>
        <button className="btn ok big" disabled={!done || busy} onClick={finish}><Icon name="check" size={20} />{busy ? 'Saqlanmoqda…' : 'Yakunlash'}</button>
        <button className="btn ghost" onClick={async () => { if (!done || await ask({ title: 'Sanash bekor qilinsinmi?', text: "Yozgan sonlaringiz o'chadi.", ok: 'Bekor qilish', danger: true })) setDr(null) }}>Bekor qilish</button>
      </section>

      <section className="card" style={{ overflow: 'hidden' }}>
        <div className="toolbar" style={{ padding: '14px 16px', borderBottom: '1px solid var(--line)' }}>
          <span className="search grow scan-search"><Icon name="search" /><input className="fld" data-scan="1" autoFocus={isDesktop()} placeholder="Skanerlang yoki nomini yozing" value={q} onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Escape') setQ(''); if (e.key === 'Enter' && !e.defaultPrevented && /^\d{4,}$/.test(q.trim())) scan(q.trim()) }} /></span>
          <div className="seg-chips">
            <button className={'chip' + (f === 'all' ? ' on' : '')} onClick={() => setF('all')}>Hammasi <span className="num">{rows.length}</span></button>
            <button className={'chip' + (f === 'diff' ? ' on' : '')} onClick={() => setF('diff')}>Farqi bor <span className="num">{rows.filter((r) => r.d).length}</span></button>
            <button className={'chip' + (f === 'left' ? ' on' : '')} onClick={() => setF('left')}>Sanalmagan <span className="num">{rows.length - done}</span></button>
          </div>
        </div>
        {!shown.length && <div className="pad muted">Bunday tovar yo'q</div>}
        {shown.slice(0, LIMIT).map(({ p, g, d }) => (
          <div className={'cnt-r' + (!g ? ' wait' : d ? (d < 0 ? ' minus' : ' plus') : ' ok')} key={p.id}>
            <Thumb p={p} size={44} />
            <div className="cr-n"><b>{p.name}{p.size ? ' ' + p.size : ''}{p.color ? ' · ' + p.color : ''}</b><small className="num">dasturda {qty(g ? g.seen : p.stock, p.unit)}</small></div>
            <span className="cr-q">
              <button className="qb" aria-label="Kamaytirish" onClick={() => step(p, -1)}><Icon name="minus" size={16} /></button>
              <input className="num" inputMode="decimal" placeholder="?" aria-label={`${p.name} sanaldi`} value={g?.t ?? ''} onChange={(e) => set(p, e.target.value.replace(/[^\d.,]/g, ''))} />
              <button className="qb" aria-label="Ko'paytirish" onClick={() => step(p, 1)}><Icon name="plus" size={16} /></button>
            </span>
            <span className="cr-d num">
              {!g ? <button className="btn ghost" style={{ minHeight: 34, padding: '0 10px', fontSize: 14 }} onClick={() => set(p, qty(Math.max(0, p.stock)))}>Hammasi joyida</button>
                : !d ? <span className="tag ok"><Icon name="check" size={12} stroke={3} /> To'g'ri</span>
                : <span className={'tag ' + (d < 0 ? 'bad' : 'warn')}>{d > 0 ? '+' : '−'}{qty(Math.abs(d), p.unit)} · {money(Math.abs(d) * p.buy_price)}</span>}
            </span>
          </div>
        ))}
        {shown.length > LIMIT && <div className="pad muted">Yana {shown.length - LIMIT} ta tovar bor. Skanerlang yoki nomini yozib toping.</div>}
      </section>
    </>
  )
}

function PastList({ list }: { list: CountDoc[] }) {
  return (
    <section className="card" style={{ overflow: 'hidden' }}>
      <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--line)' }}><h2>Oldingi sanashlar</h2></div>
      {!list.length && <div className="empty" style={{ padding: 24 }}>Hali sanash qilinmagan</div>}
      {list.map((x) => (
        <div className="sh-row" key={x.id}>
          <div style={{ flex: 1 }}><b className="num">{dateOf(x.created_at)}</b><div className="muted" style={{ fontSize: 13 }}>{x.who} · {x.items} tovar</div></div>
          <div className="num" style={{ textAlign: 'right', fontSize: 13 }}>{x.minus > 0 && <div style={{ color: 'var(--red)', fontWeight: 700 }}>−{money(x.minus)}</div>}{x.plus > 0 && <div style={{ color: 'var(--gold-d)' }}>+{money(x.plus)}</div>}{!x.minus && !x.plus && <span className="tag ok">Farq yo'q</span>}</div>
        </div>
      ))}
    </section>
  )
}
