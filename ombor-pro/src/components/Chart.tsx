import { useState } from 'react'
import { money, qty } from '../lib/format'

export interface Bar { key: string; label: string; full: string; value: number; sub?: string }
export const short = (n: number) => { const a = Math.abs(n), s = n < 0 ? '−' : ''; return s + (a >= 1e9 ? qty(Math.round(a / 1e8) / 10) + ' mlrd' : a >= 1e6 ? qty(Math.round(a / 1e5) / 10) + ' mln' : a >= 1000 ? qty(Math.round(a / 100) / 10) + ' ming' : String(Math.round(a))) }
function step(max: number) { const r = max / 3, p = 10 ** Math.floor(Math.log10(r || 1)), m = r / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p }

/** Ustunli grafik: bitta ko'rsatkich, ustiga olib borilganda aniq raqam.
 *  now: ajratib ko'rsatiladigan ustun (bugun); avg: o'rtacha chizig'i.
 *  Klasslar "bch-" bilan boshlanadi: "ch-" suhbat oynasiniki (shop/chat.css), bir xil nom grafikni buzgan edi. */
export function BarChart({ data, name, height = 220, now, avg }: { data: Bar[]; name: string; height?: number; now?: string; avg?: number }) {
  const [at, setAt] = useState<number | null>(null)
  const hi = Math.max(0, ...data.map((d) => d.value)), lo = Math.min(0, ...data.map((d) => d.value))
  if (hi === 0 && lo === 0) return <div className="ch-none">Bu davrda ma'lumot yo'q</div>
  const st = step(Math.max(hi, -lo)), top = Math.ceil(hi / st) * st, bot = Math.floor(lo / st) * st, H = top - bot || 1
  const ticks: number[] = []; for (let v = bot; v <= top + st / 2; v += st) ticks.push(v)
  const y = (v: number) => (v - bot) / H * 100, every = Math.ceil(data.length / 14), cur = at == null ? null : data[at]
  const best = hi > 0 && data.filter((d) => d.value !== 0).length > 1 ? data.findIndex((d) => d.value === hi) : -1
  return (
    <figure className={'bch' + (now ? ' has-now' : '')} aria-label={name}>
      <div className="bch-p" style={{ height }} onMouseLeave={() => setAt(null)}>
        {ticks.map((t) => <div key={t} className={'bch-g' + (Math.abs(t) < 1e-6 ? ' z' : '')} style={{ bottom: y(t) + '%' }}><span className="num">{short(t)}</span></div>)}
        <div className="bch-b" key={name}>
          {data.map((d, i) => <button type="button" key={d.key} className={(at === i ? 'on' : '') + (d.key === now ? ' now' : '')} aria-label={`${d.full}: ${money(d.value)} so'm`} onMouseEnter={() => setAt(i)} onFocus={() => setAt(i)} onBlur={() => setAt(null)} onClick={() => setAt(i)}>
            {d.value !== 0 ? <i className={d.value < 0 ? 'neg' : ''} style={{ bottom: y(Math.min(0, d.value)) + '%', height: `max(3px, ${Math.abs(d.value) / H * 100}%)`, animationDelay: `${Math.min(i, 30) * 22}ms` }} /> : <em style={{ bottom: y(0) + '%' }} />}
            {i === best && <b className="num" style={{ bottom: y(d.value) + '%' }}>{short(d.value)}</b>}
          </button>)}
        </div>
        {!!avg && avg > 0 && <div className="bch-a" style={{ bottom: y(avg) + '%' }} aria-hidden />}
        {cur && <div className="bch-t" style={{ left: `clamp(76px, ${(at! + 0.5) / data.length * 100}%, calc(100% - 76px))` }}><small>{cur.full}</small><b className="num">{money(cur.value)} so'm</b>{cur.sub && <small className="num">{cur.sub}</small>}</div>}
      </div>
      <div className="bch-x num" aria-hidden>{data.map((d, i) => { const k = now ? data.length - 1 - i : i; return <span key={d.key} className={(k / every % 2 && data.length > 5 ? 'x2' : '') + (d.key === now ? ' now' : '')}>{k % every === 0 ? d.label : ''}</span> })}</div>
    </figure>
  )
}

/** To'lov turlari ulushi */
export function Share({ parts }: { parts: { name: string; value: number; tone: 'a' | 'b' | 'c' }[] }) {
  const sum = parts.reduce((a, p) => a + p.value, 0)
  if (!sum) return <div className="ch-none">Bu davrda ma'lumot yo'q</div>
  return (
    <div className="shr">
      <div className="shr-b" aria-hidden>{parts.filter((p) => p.value > 0).map((p) => <i key={p.name} className={p.tone} style={{ flexGrow: p.value }} title={`${p.name}: ${money(p.value)} so'm`} />)}</div>
      <ul>{parts.map((p) => <li key={p.name}><i className={p.tone} /><span>{p.name}</span><b className="num">{money(p.value)}</b><small className="num">{Math.round(p.value / sum * 100)}%</small></li>)}</ul>
    </div>
  )
}
