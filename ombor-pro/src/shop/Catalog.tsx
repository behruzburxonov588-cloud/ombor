import { useDeferredValue, useEffect, useMemo, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { useStore } from './ctx'
import { Blank, Grid, Skel, pct } from './bits'
import { Mini } from './Bezak'

const SORT = [['', 'Odatiy'], ['pop', "Ko'p sotilgan"], ['new', 'Yangi'], ['off', 'Chegirmada'], ['asc', 'Arzoni oldin'], ['desc', 'Qimmati oldin'], ['fav', 'Sevimlilar']]
const norm = (t: string) => t.toLowerCase().replace(/['‘’ʻʼ`]/g, '')
export function Catalog() {
  const s = useStore(), [q, setQ] = useSearchParams(), text = q.get('q') ?? '', cat = q.get('k') ?? '', sort = q.get('s') ?? '', box = useRef<HTMLInputElement>(null), slow = useDeferredValue(text), chips = useRef<HTMLDivElement>(null)
  const put = (k: string, v: string) => setQ((p) => { const n = new URLSearchParams(p); if (v) n.set(k, v); else n.delete(k); return n }, { replace: true })
  useEffect(() => { if (q.has('q') && !text) box.current?.focus() }, [])
  useEffect(() => { chips.current?.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'center' }) }, [cat])
  const list = useMemo(() => {
    const w = norm(slow).split(/\s+/).filter(Boolean); let l = (s.items ?? []).filter((p) => w.every((x) => norm(p.name).includes(x)))
    if (cat) { const ids = new Set(s.cats.find((c) => c.id === cat)?.list.map((p) => p.id)); l = l.filter((p) => ids.has(p.id)) }
    if (sort === 'off') l = l.filter((p) => p.old).sort((a, b) => pct(b) - pct(a)); if (sort === 'fav') l = l.filter((p) => s.favs.includes(p.id))
    if (sort === 'pop') l = [...l].sort((a, b) => b.pop - a.pop); if (sort === 'new') l = [...l].sort((a, b) => (b.at ?? '').localeCompare(a.at ?? '')); if (sort === 'asc') l = [...l].sort((a, b) => a.price - b.price); if (sort === 'desc') l = [...l].sort((a, b) => b.price - a.price)
    return [...l.filter((p) => p.has), ...l.filter((p) => !p.has)]
  }, [s.items, s.cats, s.favs, slow, cat, sort])
  return <div className="catg">
    <header className="catbar"><h1>Katalog<Mini n={1} /></h1>
      <label className="sfield"><Icon name="search" size={20} /><input ref={box} type="search" enterKeyHint="search" aria-label="Tovar qidirish" placeholder="Tovar nomi" value={text} onChange={(e) => put('q', e.target.value)} />{text && <button type="button" aria-label="Tozalash" onClick={() => { put('q', ''); box.current?.focus() }}><Icon name="x" size={18} /></button>}</label>
      {s.cats.length > 1 && <div className="chips" ref={chips} role="group" aria-label="Kategoriya"><button className={cat ? '' : 'on'} aria-pressed={!cat} onClick={() => put('k', '')}>Hammasi<small>{s.items?.length}</small></button>{s.cats.map((c) => <button key={c.id} className={cat === c.id ? 'on' : ''} aria-pressed={cat === c.id} onClick={() => put('k', c.id)}>{c.label}<small>{c.list.length}</small></button>)}</div>}
    </header>
    <div className="catl"><div className="sortrow"><span>{s.items ? `${list.length} ta tovar` : ''}</span><label>Tartib<select value={sort} onChange={(e) => put('s', e.target.value)}>{SORT.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label></div>
    {!s.items ? s.err ? <Blank icon="alert" title="Tovarlar yuklanmadi" text={s.err}><button className="btn" onClick={() => s.reload()}>Qayta urinish</button></Blank> : <Skel n={8} /> : list.length ? <Grid key={cat + sort} list={list} /> : sort === 'fav' ? <Blank icon="heart" title="Sevimlilar bo'sh" text="Tovar rasmidagi yurakchani bossangiz, shu yerda saqlanadi." /> : <Blank icon="search" title="Topilmadi" text="Boshqa so'z bilan qidiring yoki filtrni olib tashlang."><button className="btn ghost" onClick={() => setQ({}, { replace: true })}>Hammasini ko'rish</button></Blank>}</div>
  </div>
}
