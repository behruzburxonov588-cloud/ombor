// Mijoz olgan tovarlar tarixi: har tovar bitta qatorda, bosilsa qachon, qancha va qanchadan olgani ochiladi
import { useMemo, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { money, qty as fq } from '../lib/format'
import type { WebOrder, WebOrderItem } from './types'
import { useStore } from './ctx'
import { Blank, Pic, Stepper } from './bits'
import { dayName, dayText } from './kun'

interface Row { id: string; name: string; unit: string; photo: string | null; qty: number; sum: number; list: { o: WebOrder; i: WebOrderItem }[] }

/** Faqat topshirilgan buyurtmalar sanaladi: bekor qilingani olingan tovar emas. Oxirgi olingani birinchi */
function useBought(): Row[] {
  const { orders } = useStore()
  return useMemo(() => {
    const m = new Map<string, Row>()
    for (const o of (orders ?? []).filter((x) => x.status === 'done').sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))) for (const i of o.items) {
      const r = m.get(i.product_id) ?? { id: i.product_id, name: i.name, unit: i.unit, photo: i.photo, qty: 0, sum: 0, list: [] }
      r.qty += i.qty; r.sum += i.total; r.list.push({ o, i }); m.set(i.product_id, r)
    }
    return [...m.values()]
  }, [orders])
}

function Item({ r, i, open, onOpen }: { r: Row; i: number; open: boolean; onOpen: () => void }) {
  const s = useStore(), p = s.byId.get(r.id), box = useRef<HTMLDivElement>(null), n = new Set(r.list.map((x) => x.o.id)).size, name = p?.name ?? r.name
  return <article className={'bo' + (open ? ' on' : '')} style={{ '--i': Math.min(i, 8) } as CSSProperties}>
    <div className="bo-h"><div className="shot" ref={box}><Pic src={p?.photo ?? p?.photos[0] ?? r.photo} name={name} /></div>
      <button type="button" className="bo-n" aria-expanded={open} onClick={onOpen}><b>{name}</b><span>{n} marta, jami {fq(Math.round(r.qty * 1000) / 1000, r.unit)}</span><small>Oxirgisi: {dayName(r.list[0].o.created_at).toLowerCase()}<Icon name="chev" size={16} stroke={2.4} /></small></button>
      {p?.has ? <Stepper p={p} from={() => box.current} /> : <em>Hozir yo'q</em>}</div>
    <div className="bo-d" inert={!open}><div><ul>{r.list.map(({ o, i }) => <li key={o.id + i.id}><Link to={`/shop/${s.slug}/b/${o.id}`}><span><b>{dayText(o.created_at)}</b><small>{fq(i.qty, i.unit)} × {money(i.price)}</small></span><b>{money(i.total)} so'm</b><Icon name="chev" size={16} /></Link></li>)}</ul>
      <p><span>Jami to'laganingiz</span><b>{money(r.sum)} so'm</b></p>{p && <Link className="bo-l" to={`/shop/${s.slug}/t/${p.id}`}>Tovarni ko'rish, hozir {money(p.price)} so'm</Link>}</div></div>
  </article>
}

export function Bought() {
  const l = useBought(), { slug } = useStore(), [open, setOpen] = useState<string | null>(null), [q, setQ] = useState(''), k = q.trim().toLowerCase(), show = k ? l.filter((r) => r.name.toLowerCase().includes(k)) : l
  if (!l.length) return <Blank icon="bag" title="Hali olgan tovaringiz yo'q" text="Buyurtmangizni qo'lingizga olgach, tovarlari shu yerda yig'iladi."><Link className="btn" to={`/shop/${slug}/katalog`}>Tovar tanlash</Link></Blank>
  return <section className="bo-w" aria-label="Olgan tovarlarim">
    {l.length > 8 && <label className="sfield"><Icon name="search" size={20} /><input type="search" aria-label="Olgan tovarlardan qidirish" placeholder="Tovar nomi" value={q} onChange={(e) => setQ(e.target.value)} />{q && <button type="button" aria-label="Tozalash" onClick={() => setQ('')}><Icon name="x" size={18} /></button>}</label>}
    {show.length ? <div className="bo-g">{show.map((r, i) => <Item key={r.id} r={r} i={i} open={open === r.id} onOpen={() => setOpen(open === r.id ? null : r.id)} />)}</div> : <p className="hint">Bunday tovar olmagansiz</p>}
  </section>
}
