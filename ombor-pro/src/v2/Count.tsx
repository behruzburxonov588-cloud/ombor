import { useEffect, useMemo, useState } from 'react'
import { ProductsHeader } from '../components/ProductsTabs'
import { Icon } from '../components/Icon'
import { Thumb } from '../components/Thumb'
import { api } from '../lib/api'
import { money, parseNum, qty } from '../lib/format'
import { useShop } from '../session'
import type { Product } from '../lib/types'

type F = 'all' | 'diff' | 'left'
const PAST = [
  { d: '01.11.2026', who: 'Sardor Aliyev', n: 214, minus: 386000, plus: 42000 },
  { d: '01.10.2026', who: 'Malika Soliyeva', n: 198, minus: 512000, plus: 0 },
  { d: '02.09.2026', who: 'Sardor Aliyev', n: 187, minus: 124000, plus: 18000 },
]

// Inventarizatsiya: tovarlarni sanab, dasturdagi qoldiq bilan solishtirish
export function Count() {
  const { shop } = useShop()
  const [ps, setPs] = useState<Product[]>([])
  const [active, setActive] = useState(true)
  const [got, setGot] = useState<Record<string, number>>({})
  const [f, setF] = useState<F>('all')
  const [q, setQ] = useState('')
  useEffect(() => { api.products(shop.id).then((x) => {
    setPs(x)
    // namuna: yarmidan ko'pi sanalgan, bir nechtasida farq bor
    const g: Record<string, number> = {}
    x.forEach((p, i) => { if (i % 5 !== 4) g[p.id] = Math.max(0, p.stock + (i % 7 === 1 ? -2 : i % 11 === 3 ? 1 : i % 9 === 2 ? -1 : 0)) })
    setGot(g)
  }).catch(() => {}) }, [shop.id])
  const rows = useMemo(() => ps.map((p) => ({ p, c: got[p.id], d: got[p.id] == null ? null : got[p.id] - p.stock })), [ps, got])
  const done = rows.filter((r) => r.c != null).length
  const minus = rows.reduce((a, r) => a + (r.d && r.d < 0 ? -r.d * r.p.buy_price : 0), 0)
  const plus = rows.reduce((a, r) => a + (r.d && r.d > 0 ? r.d * r.p.buy_price : 0), 0)
  const shown = rows.filter((r) => (f === 'all' || (f === 'diff' ? r.d : r.c == null)) && (!q || r.p.name.toLowerCase().includes(q.toLowerCase()) || r.p.barcode?.includes(q)))
    .sort((a, b) => (a.c == null ? 1 : 0) - (b.c == null ? 1 : 0) || Math.abs(b.d ?? 0) - Math.abs(a.d ?? 0))
  const set = (id: string, v: number | null) => { const g = { ...got }; if (v == null) delete g[id]; else g[id] = Math.max(0, v); setGot(g) }

  if (!active) return (
    <>
      <ProductsHeader sub="Do'kondagi tovarni sanab, dasturdagi qoldiq bilan solishtiring" />
      <div className="cols">
        <section className="card pad col-main cnt-start">
          <span className="cs-ic"><Icon name="list" size={30} /></span>
          <h2 style={{ fontSize: 22 }}>Yangi sanash</h2>
          <p className="muted">Javondagi tovarni skaner qilib yoki sonini yozib chiqasiz. Oxirida kamomad va ortiqcha pul bilan ko'rinadi, qoldiq to'g'rilanadi.</p>
          <div className="seg-chips"><button className="chip on">Hamma tovar</button><button className="chip">Bo'lim bo'yicha</button><button className="chip">Faqat kam qolganlar</button></div>
          <button className="btn ok big" onClick={() => setActive(true)}><Icon name="list" size={20} />Sanashni boshlash</button>
          <small className="muted">Sanash paytida savdo to'xtamaydi: sotilgan tovar hisobga olinadi.</small>
        </section>
        <aside className="col-side"><PastList /></aside>
      </div>
    </>
  )

  return (
    <>
      <ProductsHeader sub="Boshlandi: bugun 09:12 · Sardor Aliyev" />
      <section className="cnt-prog">
        <div className="cp-l">
          <div className="num"><b>{done}</b> / {rows.length} ta sanaldi</div>
          <div className="cp-bar"><i style={{ width: (rows.length ? done / rows.length * 100 : 0) + '%' }} /></div>
        </div>
        <div className="cp-n num bad"><small>Kamomad</small><b>−{money(minus)}</b></div>
        <div className="cp-n num over"><small>Ortiqcha</small><b>+{money(plus)}</b></div>
        <button className="btn ok big" onClick={() => setActive(false)}><Icon name="check" size={20} />Yakunlash</button>
      </section>

      <section className="card" style={{ overflow: 'hidden' }}>
        <div className="toolbar" style={{ padding: '14px 16px', borderBottom: '1px solid var(--line)' }}>
          <span className="search grow scan-search"><Icon name="search" /><input className="fld" autoFocus placeholder="Shtrix-kod yoki tovar nomi" value={q} onChange={(e) => setQ(e.target.value)} /></span>
          <div className="seg-chips">
            <button className={'chip' + (f === 'all' ? ' on' : '')} onClick={() => setF('all')}>Hammasi <span className="num">{rows.length}</span></button>
            <button className={'chip' + (f === 'diff' ? ' on' : '')} onClick={() => setF('diff')}>Farqi bor <span className="num">{rows.filter((r) => r.d).length}</span></button>
            <button className={'chip' + (f === 'left' ? ' on' : '')} onClick={() => setF('left')}>Sanalmagan <span className="num">{rows.length - done}</span></button>
          </div>
        </div>
        {shown.map(({ p, c, d }) => (
          <div className={'cnt-r' + (c == null ? ' wait' : d ? (d < 0 ? ' minus' : ' plus') : ' ok')} key={p.id}>
            <Thumb p={p} size={44} />
            <div className="cr-n"><b>{p.name}</b><small className="num">dasturda {qty(p.stock, p.unit)}</small></div>
            <span className="cr-q">
              <button className="qb" aria-label="Kamaytirish" onClick={() => set(p.id, (c ?? p.stock) - 1)}><Icon name="minus" size={16} /></button>
              <input className="num" inputMode="decimal" placeholder="?" aria-label={`${p.name} sanaldi`} value={c ?? ''} onChange={(e) => set(p.id, e.target.value === '' ? null : parseNum(e.target.value))} />
              <button className="qb" aria-label="Ko'paytirish" onClick={() => set(p.id, (c ?? p.stock) + 1)}><Icon name="plus" size={16} /></button>
            </span>
            <span className="cr-d num">
              {c == null ? <button className="btn ghost" style={{ minHeight: 34, padding: '0 10px', fontSize: 14 }} onClick={() => set(p.id, p.stock)}>Hammasi joyida</button>
                : d === 0 ? <span className="tag ok"><Icon name="check" size={12} stroke={3} /> To'g'ri</span>
                : <span className={'tag ' + (d! < 0 ? 'bad' : 'warn')}>{d! > 0 ? '+' : '−'}{qty(Math.abs(d!), p.unit)} · {money(Math.abs(d!) * p.buy_price)}</span>}
            </span>
          </div>
        ))}
      </section>
    </>
  )
}

function PastList() {
  return (
    <section className="card" style={{ overflow: 'hidden' }}>
      <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--line)' }}><h2>Oldingi sanashlar</h2></div>
      {PAST.map((x) => (
        <div className="sh-row" key={x.d}>
          <div style={{ flex: 1 }}><b className="num">{x.d}</b><div className="muted" style={{ fontSize: 13 }}>{x.who} · {x.n} tovar</div></div>
          <div className="num" style={{ textAlign: 'right', fontSize: 13 }}><div style={{ color: 'var(--red)', fontWeight: 700 }}>−{money(x.minus)}</div>{x.plus > 0 && <div style={{ color: 'var(--gold-d)' }}>+{money(x.plus)}</div>}</div>
        </div>
      ))}
    </section>
  )
}
