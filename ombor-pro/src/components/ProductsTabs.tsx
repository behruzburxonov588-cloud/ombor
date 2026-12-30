import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Icon } from './Icon'
import { useShop } from '../session'
import { v2On } from '../lib/plan'
import type { Perm } from '../net/types'

const R = '/mahsulotlar'
// Har kuni kerak bo'ladigan to'rttasi ko'rinib turadi: [manzil, tugma, sahifa nomi]
const MAIN: [string, string, string][] = [['', 'Mahsulotlar', 'Mahsulotlar'], ['/qabul', 'Kirim', 'Tovar qabul qilish'], ['/qoldiq', 'Qoldiq', "Ombor qoldig'i"], ['/etiketka', 'Etiketka', 'Etiketka chiqarish']]
// Kam ishlatiladiganlari "Yana" ichida, har birining nima uchun kerakligi yozilgan: [manzil, nom, izoh, belgi, versiya]
const MORE: [string, string, string, string, number?][] = [
  ['/chiqim', 'Chiqim', "Buzilgan, yo'qolgan yoki o'zingiz olgan tovar", 'out'],
  ['/sanash', 'Tovarni sanash', "Sanab chiqib, sonini to'g'rilash", 'check', 2],
  ['/otkazma', "Filialga jo'natish", "Boshqa filialga tovar jo'natish va qabul qilish", 'truck'],
  ['/yetkazib', 'Yetkazib beruvchilar', 'Kimdan tovar olasiz va unga qarzingiz', 'users'],
  ['/kirimlar', 'Kirim tarixi', 'Oldin kelgan yuklar, xatosini tuzatish', 'clock'],
  ['/kategoriyalar', 'Tovar turlari', "Tovarlarni turlarga bo'lish", 'tag'],
  ['/tahlil', 'Nima yaxshi sotiladi', "Ko'p sotilgan va turib qolgan tovarlar", 'chart'],
  ['/import', "Excel'dan kiritish", "Ko'p tovarni bitta fayldan qo'shish", 'file', 2],
]

const NEED: Record<string, Perm> = { '/import': 'price', '/sanash': 'price', '/chiqim': 'stock', '/yetkazib': 'stock', '/kirimlar': 'stock', '/kategoriyalar': 'stock', '/tahlil': 'report', '/qabul': 'stock' }
export function ProductsHeader({ sub }: { sub?: string }) {
  const loc = useLocation(), { shop, can, branches } = useShop(), v2 = v2On(shop)
  const cur = loc.pathname.slice(R.length), home = cur === '', more = MORE.filter((t) => (!t[4] || v2) && (t[0] !== '/otkazma' || (branches.length > 1 && can('transfer'))) && (!NEED[t[0]] || can(NEED[t[0]]))), inMore = more.find((t) => t[0] === cur)
  const [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null)
  useEffect(() => { setOpen(false) }, [cur])
  useEffect(() => {
    if (!open) return
    const out = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); box.current?.querySelector('button')?.focus() } }
    document.addEventListener('pointerdown', out); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', out); document.removeEventListener('keydown', esc) }
  }, [open])
  return (
    <div className="head om-h">
      <div><h1>{MAIN.find((t) => t[0] === cur)?.[2] ?? inMore?.[1] ?? 'Ombor'}</h1>{sub && <div className="sub">{sub}</div>}</div>
      {home && <div className="head-acts">
        {can('stock') && <Link to={R + '/qabul'} className="btn"><Icon name="in" size={18} />Tovar kirimi</Link>}
      </div>}
      <nav className="subnav" aria-label="Ombor bo'limlari">
        {MAIN.filter(([p]) => !NEED[p] || can(NEED[p])).map(([p, l]) => <Link key={p} to={R + p} className={cur === p ? 'on' : ''} aria-current={cur === p ? 'page' : undefined}>{l}</Link>)}
        <div className="sn-more" ref={box}>
          <button type="button" className={inMore ? 'on' : ''} aria-expanded={open} onClick={() => setOpen(!open)}><span>{inMore ? <><i className="sn-lg">{inMore[1]}</i><i className="sn-sm">Yana</i></> : 'Yana'}</span><Icon name="chev" size={16} /></button>
          {open && <div className="sn-pop">{more.map(([p, l, s, ic]) => <Link key={p} to={p === '/otkazma' ? p : R + p} className={cur === p ? 'on' : ''} onClick={() => setOpen(false)}><i><Icon name={ic} size={20} /></i><span><b>{l}</b><small>{s}</small></span></Link>)}</div>}
        </div>
      </nav>
    </div>
  )
}
