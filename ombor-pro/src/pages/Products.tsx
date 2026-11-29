import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { api, errText } from '../lib/api'
import type { Product } from '../lib/types'
import { money, parseMoney, parseNum, qty, UNITS, unitFrom, unitLabel } from '../lib/format'
import { USD_TYPES, usdSell, usdBuy, sellSom, buySom, fmtUsd, parseUsd } from '../lib/usd'
import { MoneyInput, type Cur } from '../components/MoneyInput'
import { useKind, fieldOn, catInfo, describe, expiryState, expiryText } from '../lib/kind'
import { useShop } from '../session'
import { Icon } from '../components/Icon'
import { Thumb } from '../components/Thumb'
import { ProductsHeader } from '../components/ProductsTabs'
import { PhotoPicker } from '../components/PhotoPicker'
import { useToast } from '../components/Toast'
import { ProductHistory } from '../components/ProductHistory'
import { LabelsDialog } from '../components/Labels'
import { Picker, Chips } from '../components/Picker'
import { Empty } from '../components/Empty'

const blank: Product = { id: '', name: '', barcode: null, category: null, unit: 'dona', is_weighed: false, buy_price: 0, sell_price: 0, stock: 0, min_stock: 0, photo_url: null, size: null, color: null, attrs: {}, expires_on: null }

export function Products() {
  const { shop, role } = useShop()
  const toast = useToast()
  const [items, setItems] = useState<Product[]>([])
  const [q, setQ] = useState('')
  const [onlyLow, setOnlyLow] = useState(false)
  const kind = useKind()
  const [cat, setCat] = useState('')
  const [onlyExp, setOnlyExp] = useState(false)
  const [edit, setEdit] = useState<Product | null>(null)
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [labels, setLabels] = useState(false)
  const load = () => api.products(shop.id).then(setItems).catch((e) => toast(errText(e), 'err'))
  useEffect(() => { load() }, [shop.id])
  // Savdoda topilmagan kod bilan kelinsa: yangi mahsulot oynasi kod bilan ochiladi
  const loc = useLocation(), nav = useNavigate()
  useEffect(() => {
    const code = (loc.state as { newBarcode?: string } | null)?.newBarcode
    if (code && owner) { setEdit({ ...blank, barcode: code }); nav('.', { replace: true, state: null }) }
  }, [loc.state])

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase()
    return items.filter((p) => (!s || p.name.toLowerCase().includes(s) || p.barcode === s || Object.values(p.attrs ?? {}).some((v) => String(v).toLowerCase().includes(s)))
      && (!onlyLow || p.stock <= p.min_stock) && (!cat || p.category === cat) && (!onlyExp || (expiryState(p.expires_on)?.tone ?? 'ok') !== 'ok'))
  }, [items, q, onlyLow, cat, onlyExp])
  const low = items.filter((p) => p.stock <= p.min_stock).length
  const expSoon = kind.expiry ? items.filter((p) => p.stock > 0 && (expiryState(p.expires_on)?.tone ?? 'ok') !== 'ok').length : 0
  const usedCats = kind.cats.filter((c) => items.some((p) => p.category === c.id))
  const owner = role === 'owner'

  return (
    <>
      <ProductsHeader sub={`${items.length} ta mahsulot${low ? `, ${low} tasi kam qolgan` : ''}`} />
      <div className="toolbar">
        <div className="grow search"><Icon name="search" /><input className="fld" placeholder="Nomi yoki shtrix-kod" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Qidirish" /></div>
        <button className={'chip' + (onlyLow ? ' on' : '')} style={{ minHeight: 48 }} onClick={() => setOnlyLow(!onlyLow)} aria-pressed={onlyLow}>Kam qolganlar{low ? ` (${low})` : ''}</button>
        {kind.expiry && <button className={'chip' + (onlyExp ? ' on' : '') + (expSoon ? ' warn' : '')} style={{ minHeight: 48 }} onClick={() => setOnlyExp(!onlyExp)} aria-pressed={onlyExp}>Muddati yaqin{expSoon ? ` (${expSoon})` : ''}</button>}
        <button className="btn sec" style={{ minHeight: 48 }} onClick={() => setLabels(true)}><Icon name="printer" size={18} />Etiketka{sel.size ? ` (${sel.size})` : ''}</button>
        {owner && <button className="btn sec" style={{ minHeight: 48 }} onClick={() => setEdit(blank)}><Icon name="plus" size={18} />Yangi</button>}
      </div>
      {usedCats.length > 0 && (
        <div className="cat-row" role="tablist" aria-label="Turkumlar">
          <button className={'chip' + (!cat ? ' on' : '')} role="tab" aria-selected={!cat} onClick={() => setCat('')}>Hammasi <small className="num">{items.length}</small></button>
          {usedCats.map((c) => <button key={c.id} role="tab" aria-selected={cat === c.id} className={'chip' + (cat === c.id ? ' on' : '')} onClick={() => setCat(c.id)}>{c.label} <small className="num">{items.filter((p) => p.category === c.id).length}</small></button>)}
        </div>
      )}
      <div className="card scroll-x">
        {!shown.length ? (items.length ? <Empty icon="search" title="Hech narsa topilmadi" text="Boshqa nom yoki shtrix-kod bilan qidirib ko'ring." /> : <Empty icon="box" title="Hali mahsulot yo'q" text="Omboringizdagi tovarlarni kiriting: nomi, soni va narxi. Kelgan har bir yuk shu yerga qo'shiladi." to="/mahsulotlar/qabul" action="Tovar qabul qilish" />) : (
          <table className="tbl stack">
            <thead><tr><th style={{ width: 40 }}><input type="checkbox" aria-label="Hammasini tanlash" checked={!!shown.length && shown.every((p) => sel.has(p.id))} onChange={(e) => setSel(e.target.checked ? new Set(shown.map((p) => p.id)) : new Set())} /></th><th>Mahsulot</th><th>Shtrix-kod</th><th>Qoldiq</th>{owner && <th style={{ textAlign: 'right' }}>Kirim narxi</th>}<th style={{ textAlign: 'right' }}>Sotuv narxi</th><th /></tr></thead>
            <tbody>
              {shown.map((p) => {
                const st = p.stock <= 0 ? 'bad' : p.stock <= p.min_stock ? 'warn' : 'ok'
                return (
                  <tr key={p.id} className={edit?.id === p.id ? 'sel' : ''}>
                    <td className="c-hide"><input type="checkbox" aria-label={p.name + ' tanlash'} checked={sel.has(p.id)} onChange={() => { const n = new Set(sel); if (n.has(p.id)) n.delete(p.id); else n.add(p.id); setSel(n) }} /></td>
                    <td className="c-main">
                      <button onClick={() => setEdit(p)} title={owner ? 'Tahrirlash va tarix' : 'Tarixni ko\'rish'} style={{ display: 'flex', alignItems: 'center', gap: 12, border: 0, background: 'none', padding: 0, textAlign: 'left', cursor: 'pointer' }}>
                        <Thumb p={p} size={44} />
                        <span><b style={{ display: 'block', fontSize: 15 }}>{p.name}</b><span className="muted" style={{ fontSize: 13 }}>{describe(kind, p) || (p.is_weighed && kind.scale ? 'Tarozida sotiladi' : '')}</span>
                          {p.expires_on && <span className={'exp ' + expiryState(p.expires_on)!.tone}>{expiryText(p.expires_on)}</span>}</span>
                      </button>
                    </td>
                    <td className="num muted c-hide">{p.barcode ?? '—'}</td>
                    <td><span className={'tag ' + st + ' num'}>{qty(p.stock, p.unit)}</span></td>
                    {owner && <td className="num muted c-hide" style={{ textAlign: 'right' }}>{money(p.buy_price)}</td>}
                    <td className="num" style={{ textAlign: 'right', fontWeight: 700 }}>{money(p.sell_price)}{usdSell(p) ? <span className="cur-tag">{fmtUsd(usdSell(p))}</span> : null}{p.unit !== 'dona' ? <span className="muted" style={{ fontWeight: 500 }}> / {unitLabel(p.unit)}</span> : null}</td>
                    <td className="c-end" style={{ textAlign: 'right' }}><button className="btn soft" style={{ minHeight: 36 }} onClick={() => setEdit(p)}>{owner ? <><Icon name="edit" size={16} />Tahrirlash</> : 'Tarix'}</button></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
      {labels && <LabelsDialog shop={shop} products={sel.size ? items.filter((p) => sel.has(p.id)) : shown} onClose={() => setLabels(false)} onChanged={load} />}
      {edit && <EditDrawer p={edit} owner={owner} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load() }} />}
    </>
  )
}

function EditDrawer({ p, owner, onClose, onSaved }: { p: Product; owner: boolean; onClose: () => void; onSaved: () => void }) {
  const { shop } = useShop()
  const kind = useKind()
  const isNew = !p.id
  const [tab, setTab] = useState<'edit' | 'history'>(owner ? 'edit' : 'history')
  const toast = useToast()
  const cat0 = p.category ?? (p.id ? '' : kind.cats[0]?.id ?? '')
  const [f, setF] = useState({ ...p, category: cat0, attrs: { ...(p.attrs ?? {}) }, exp: p.expires_on ?? '', unit: p.id ? p.unit : catInfo(kind, cat0).unit, buy: usdSell(p) ? String(usdBuy(p) || '') : money(p.buy_price), sell: usdSell(p) ? String(usdSell(p)) : money(p.sell_price), cur: (usdSell(p) ? 'USD' : 'UZS') as 'UZS' | 'USD', stockTxt: qty(p.stock), minTxt: qty(p.min_stock) })
  const rate = shop.usd_rate ?? 0
  const usd = f.cur === 'USD'
  const nm = (v: string) => (usd ? parseUsd(v) : parseMoney(v))
  const somBuy = usd ? buySom(nm(f.buy), rate) : nm(f.buy), somSell = usd ? sellSom(nm(f.sell), rate) : nm(f.sell)
  const canUsd = USD_TYPES.includes(kind.type) || rate > 0 || usd
  const setCur = (c: Cur) => {
    if (c === f.cur) return
    const cv = (v: string) => { const n = nm(v); if (!n || !rate) return ''; return c === 'USD' ? String(+(n / rate).toFixed(2)) : money(Math.round(n * rate)) }
    setF({ ...f, cur: c, buy: cv(f.buy), sell: cv(f.sell) })
  }
  const set = (k: string, v: string | null) => setF({ ...f, [k]: v })
  const info = catInfo(kind, f.category)
  const profit = somSell - somBuy

  async function save() {
    if (!f.name.trim()) return toast('Nomini kiriting', 'err')
    if (usd && !rate) return toast("Avval Sozlamalarda dollar kursini kiriting", 'err')
    try {
      await api.saveProduct(shop.id, { ...(isNew ? {} : { id: p.id }), name: f.name.trim(), barcode: f.barcode || null, unit: f.unit, buy_price: somBuy, sell_price: somSell,
        stock: parseNum(f.stockTxt), min_stock: parseNum(f.minTxt), size: f.size || null, color: f.color || null, photo_url: f.photo_url,
        category: f.category || null, expires_on: kind.expiry ? f.exp || null : p.expires_on ?? null,
        attrs: Object.fromEntries(Object.entries({ ...f.attrs, usd_buy: usd && nm(f.buy) ? String(nm(f.buy)) : '', usd_sell: usd ? String(nm(f.sell)) : '' }).map(([k, v]) => [k, String(v ?? '').trim()]).filter(([, v]) => v && v !== '0')) })
      toast('Saqlandi'); onSaved()
    } catch (e) { toast(errText(e), 'err') }
  }
  async function archive() {
    if (!confirm(`"${p.name}" ro'yxatdan olib tashlansinmi?`)) return
    try { await api.archiveProduct(shop.id, p.id); toast("Olib tashlandi"); onSaved() } catch (e) { toast(errText(e), 'err') }
  }

  return (
    <div className="overlay" onClick={onClose}>
      <div className="drawer" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Mahsulotni tahrirlash">
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}><h2>{isNew ? 'Yangi mahsulot' : p.name}</h2><button className="qb" aria-label="Yopish" onClick={onClose}><Icon name="x" size={16} /></button></div>
        {!isNew && <div className="muted num">Hozirgi qoldiq: <b style={{ color: 'var(--ink)' }}>{qty(p.stock, p.unit)}</b></div>}
        {owner && !isNew && <nav className="tabs" aria-label="Mahsulot bo'limlari"><button className={tab === 'edit' ? 'on' : ''} onClick={() => setTab('edit')}>Tahrirlash</button><button className={tab === 'history' ? 'on' : ''} onClick={() => setTab('history')}>Tarix</button></nav>}
        {tab === 'history' ? <ProductHistory shopId={shop.id} p={p} showBuy={owner} /> : <>
        {kind.cats.length > 0 && (
          <div className="lb">Turkum<Picker value={f.category ?? ''} title="Turkum" onChange={(v) => { const ci = catInfo(kind, v); setF({ ...f, category: v, unit: isNew ? ci.unit : f.unit }) }} options={kind.cats.map((c) => ({ value: c.id, label: c.label }))} /></div>
        )}
        <div className="row" style={{ alignItems: 'center', flexWrap: 'nowrap' }}>
          <PhotoPicker url={f.photo_url} name={f.name} onChange={(u) => set('photo_url', u)} />
          <label className="lb" style={{ flex: 1 }}>Nomi<input className="fld" value={f.name} onChange={(e) => set('name', e.target.value)} placeholder={'Masalan: ' + info.example} /></label>
        </div>
        <div className="grid2">
          <div className="lb">Birlik<Picker value={f.unit} title="Birlik" onChange={(v) => set('unit', v)} options={UNITS.filter((u) => kind.units.includes(u.id) || u.id === f.unit).map((u) => ({ value: u.id, label: u.label }))} /></div>
          <label className="lb">Shtrix-kod<input className="fld num" value={f.barcode ?? ''} onChange={(e) => set('barcode', e.target.value)} /></label>
          <label className="lb">Kirim narxi<MoneyInput ariaLabel="Kirim narxi" value={f.buy} onChange={(v) => set('buy', v)} cur={f.cur} onCur={setCur} usd={canUsd} rate={rate} /></label>
          <label className="lb">Sotuv narxi{f.unit !== 'dona' ? `, 1 ${unitLabel(f.unit)}` : ''}<MoneyInput ariaLabel="Sotuv narxi" value={f.sell} onChange={(v) => set('sell', v)} cur={f.cur} onCur={setCur} usd={canUsd} rate={rate} sell /></label>
          {usd && <div className="span2 muted num" style={{ fontSize: 13 }}>{rate ? <>Kurs 1 $ = {money(rate)} so'm. Kassada narxi: <b style={{ color: 'var(--ink)' }}>{money(somSell)} so'm</b></> : "Dollar kursi kiritilmagan: Sozlamalar → Do'kon"}</div>}
          <label className="lb">Qoldiq<input className="fld num" inputMode="decimal" value={f.stockTxt} onChange={(e) => set('stockTxt', e.target.value)} /></label>
          <label className="lb">Minimal qoldiq<input className="fld num" inputMode="decimal" value={f.minTxt} onChange={(e) => set('minTxt', e.target.value)} /></label>
          {(info.variants || f.size) && <label className="lb">{kind.variant}<input className="fld" list="sz-list" value={f.size ?? ''} onChange={(e) => set('size', kind.variant === "O'lcham" ? e.target.value.toUpperCase() : e.target.value)} placeholder={'masalan: ' + (kind.sizes[0]?.list[3] ?? '')} /><datalist id="sz-list">{kind.sizes.flatMap((x) => x.list).filter((v, i, a) => a.indexOf(v) === i).map((z) => <option key={z} value={z} />)}</datalist></label>}
          {(kind.colors || f.color) && <label className="lb">Rang<input className="fld" value={f.color ?? ''} onChange={(e) => set('color', e.target.value)} placeholder="masalan: oq" /></label>}
        </div>
        {(info.fields.length > 0 || kind.expiry) && (
          <div className="xf" style={{ gridTemplateColumns: '1fr 1fr' }}>
            {info.fields.filter((fl) => fieldOn(fl, f.attrs)).map((fl) => (
              <div className="lb" key={fl.key}><span>{fl.label}{fl.suffix ? <span className="muted" style={{ fontWeight: 500 }}> ({fl.suffix})</span> : null}</span>
                {fl.opts
                  ? <Chips ariaLabel={fl.label} value={f.attrs[fl.key] ?? ''} onChange={(v) => setF({ ...f, attrs: { ...f.attrs, [fl.key]: f.attrs[fl.key] === v ? '' : v } })} options={fl.opts.map((o) => ({ value: o, label: o }))} />
                  : <input className={'fld' + (fl.num ? ' num' : '')} value={f.attrs[fl.key] ?? ''} placeholder={fl.ph} aria-label={fl.label} onChange={(e) => setF({ ...f, attrs: { ...f.attrs, [fl.key]: e.target.value } })} />}
              </div>
            ))}
            {kind.expiry && <label className="lb">Yaroqlilik muddati<input className="fld" type="date" value={f.exp} onChange={(e) => set('exp', e.target.value)} /></label>}
          </div>
        )}
        <div className={'banner' + (profit < 0 ? ' err' : '')} style={profit >= 0 ? { background: 'var(--teal-l)', color: 'var(--teal-d)' } : {}}>Bir {unitFrom(f.unit)} foyda: {profit < 0 ? '−' : ''}{money(Math.abs(profit))} so'm</div>
        <div className="row" style={{ marginTop: 'auto' }}>
          {!isNew && <button className="btn danger" onClick={archive}><Icon name="trash" size={18} />O'chirish</button>}
          <button className="btn" style={{ flex: 1 }} onClick={save}>Saqlash</button>
        </div>
        </>}
      </div>
    </div>
  )
}
