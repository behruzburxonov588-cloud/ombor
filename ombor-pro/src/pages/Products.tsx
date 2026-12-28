import { DateField, BAD_DATE } from '../components/DateField'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useKept } from '../lib/kept'
import { useWebState } from '../online/notify'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { api, errText } from '../lib/api'
import type { Contact, Product } from '../lib/types'
import { barcodeSvg, ean13Check, internalCode, isEan13 } from '../lib/barcode'
import { stockState } from './Stock'
import { Sheet } from '../components/Sheet'
import { money, parseMoney, parseNum, qty, UNITS, unitLabel } from '../lib/format'
import { USD_TYPES, usdSell, usdBuy, sellSom, buySom, fmtUsd, parseUsd } from '../lib/usd'
import { MoneyInput, type Cur } from '../components/MoneyInput'
import { useKind, fieldOn, catInfo, describe, expiryState, expiryText, packSize } from '../lib/kind'
import { useShop } from '../session'
import { canDo } from '../net/types'
import { Icon } from '../components/Icon'
import { ask } from '../components/Ask'
import { Thumb } from '../components/Thumb'
import { ProductsHeader } from '../components/ProductsTabs'
import { PhotoPicker } from '../components/PhotoPicker'
import { useToast } from '../components/Toast'
import { ProductHistory } from '../components/ProductHistory'
import { Picker, Chips } from '../components/Picker'
import { Empty } from '../components/Empty'
import { canFind, findPhoto } from '../lib/tovar-rasm'
import { useFresh } from '../lib/fresh'
import { WebItemTab } from '../online/Goods'

const blank: Product = { id: '', name: '', barcode: null, category: null, unit: 'dona', is_weighed: false, buy_price: 0, sell_price: 0, stock: 0, min_stock: 0, photo_url: null, size: null, color: null, attrs: {}, expires_on: null }

export function Products() {
  const { shop, can } = useShop()
  const toast = useToast()
  const [items, setItems] = useState<Product[]>([])
  const [q, setQ] = useKept(shop.id + 'tovar-q', '')
  const [onlyLow, setOnlyLow] = useKept(shop.id + 'tovar-kam', false), [arch, setArch] = useState(false)
  const kind = useKind()
  const [cat, setCat] = useKept(shop.id + 'tovar-tur', '')
  const [onlyExp, setOnlyExp] = useKept(shop.id + 'tovar-muddat', false)
  const [pick, setPick] = useState(false), [edit, setEdit] = useState<Product | null>(null)
  const [sel, setSel] = useState<Set<string>>(new Set())
  const noPhoto = items.filter((p) => !p.photo_url && canFind(p.barcode))
  const [find, setFind] = useState<{ at: number; of: number; got: number } | null>(null)
  async function findAll() {
    const list = noPhoto; let got = 0, fails = 0
    for (let i = 0; i < list.length && fails < 3; i++) {
      setFind({ at: i + 1, of: list.length, got })
      try {
        const r = await findPhoto(shop.id, list[i].barcode!); fails = 0
        // Orada narx o'zgargan bo'lishi mumkin: tovarning eng yangi holatiga faqat rasm qo'shiladi
        const cur = r && (await api.products(shop.id)).find((p) => p.id === list[i].id)
        if (r && cur) { await api.saveProduct(shop.id, { id: cur.id, photo_url: r.url }); got++ }
      } catch { fails++ }
      await new Promise((ok) => setTimeout(ok, 700))
    }
    setFind(null); load()
    toast(fails >= 3 ? "Rasm bazasi javob bermayapti. Keyinroq urinib ko'ring." : got ? `${got} ta tovarga rasm topildi` : "Bu kodlar bo'yicha rasm topilmadi. O'zingiz suratga olib qo'ying.", got ? 'ok' : 'err')
  }
  const load = () => api.products(shop.id).then(setItems).catch((e) => toast(errText(e), 'err'))
  useEffect(() => { load() }, [shop.id])
  useFresh(() => { api.products(shop.id).then(setItems).catch(() => {}) })
  // Savdoda topilmagan kod bilan kelinsa: yangi mahsulot oynasi kod bilan ochiladi
  const loc = useLocation(), nav = useNavigate()
  useEffect(() => {
    const code = (loc.state as { newBarcode?: string } | null)?.newBarcode
    if (code && owner) { setEdit({ ...blank, barcode: code }); nav('.', { replace: true, state: null }) }
  }, [loc.state])

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase()
    return items.filter((p) => (!s || (p.name + (p.size ? ' ' + p.size : '')).toLowerCase().includes(s.replace(/(\d)\.(\d)/g, '$1,$2')) || p.barcode === s || Object.values(p.attrs ?? {}).some((v) => String(v).toLowerCase().includes(s)))
      && (!onlyLow || p.stock <= p.min_stock) && (!cat || p.category === cat) && (!onlyExp || (expiryState(p.expires_on)?.tone ?? 'ok') !== 'ok'))
  }, [items, q, onlyLow, cat, onlyExp])
  const low = items.filter((p) => p.stock <= p.min_stock).length
  const expSoon = kind.expiry ? items.filter((p) => p.stock > 0 && (expiryState(p.expires_on)?.tone ?? 'ok') !== 'ok').length : 0
  // Saralash, ko'rinish va sahifalash
  const [sort, setSort] = useKept(shop.id + 'tovar-saralash', 'name'), [view, setView] = useState<'card' | 'table'>(() => (localStorage.getItem('ombor-prod-view') as 'card' | 'table') || (window.innerWidth < 861 ? 'card' : 'table')), [page, setPage] = useKept(shop.id + 'tovar-sahifa', 0), first = useRef(true)
  const PER = 50
  const list = useMemo(() => { const v = (p: Product) => sort === 'price' ? -p.sell_price : sort === 'stock' ? p.stock : -(p.stock * p.sell_price); return [...shown].sort((a, b) => sort === 'name' ? a.name.localeCompare(b.name) || String(a.size).localeCompare(String(b.size), undefined, { numeric: true }) : v(a) - v(b)) }, [shown, sort])
  const pages = Math.max(1, Math.ceil(list.length / PER)), pg = Math.min(page, pages - 1), rows = list.slice(pg * PER, pg * PER + PER)
  useEffect(() => { if (first.current) first.current = false; else setPage(0) }, [q, onlyLow, cat, onlyExp, sort])
  const flip = (id: string) => { const n = new Set(sel); if (n.has(id)) n.delete(id); else n.add(id); setSel(n) }
  const [bulk, setBulk] = useState(false), [bBusy, setBBusy] = useState(false)
  async function each(f: (id: string) => Promise<unknown>, ok: string) {
    setBBusy(true); let n = 0
    try { for (const id of sel) { await f(id); n++ } toast(`${n} ta tovar: ${ok}`); setSel(new Set()); setBulk(false) } catch (e) { toast(`${n} ta bajarildi. ${errText(e)}`, 'err') } finally { setBBusy(false); load() }
  }
  const web = useWebState()
  async function toWeb() {
    setBBusy(true)
    try { const ids = [...sel], n = await api.web.publish(shop.id, ids, true); toast(n < ids.length ? `${n} ta tovar internetga qo'yildi. ${ids.length - n} tasida sotuv narxi yo'q` : `${n} ta tovar internetga qo'yildi`); setSel(new Set()) } catch (e) { toast(errText(e), 'err') } finally { setBBusy(false) }
  }
  const usedCats = kind.cats.filter((c) => items.some((p) => p.category === c.id))
  const owner = can('price'), buy = can('buy')

  return (
    <>
      <ProductsHeader sub={`${items.length} ta mahsulot${low ? `, ${low} tasi kam qolgan` : ''}`} />
      <div className="toolbar prt">
        <div className="grow search"><Icon name="search" /><input className="fld" placeholder="Nomi yoki shtrix-kod" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Qidirish" /></div>
        <button className={'chip only-lg' + (onlyLow ? ' on' : '')} style={{ minHeight: 48 }} onClick={() => setOnlyLow(!onlyLow)} aria-pressed={onlyLow}>Kam qolganlar{low ? ` (${low})` : ''}</button>
        {kind.expiry && <button className={'chip only-lg' + (onlyExp ? ' on' : '') + (expSoon ? ' warn' : '')} style={{ minHeight: 48 }} onClick={() => setOnlyExp(!onlyExp)} aria-pressed={onlyExp}>Muddati yaqin{expSoon ? ` (${expSoon})` : ''}</button>}
        {owner && <button className="btn sec" style={{ minHeight: 48 }} onClick={() => setEdit(blank)}><Icon name="plus" size={18} />Yangi</button>}
        {owner && <button className="btn sec pr-ar" aria-label="Arxiv" title="Arxivdagi tovarlar" onClick={() => setArch(true)}><Icon name="folder" size={18} /><span>Arxiv</span></button>}
      </div>
      {items.length > 0 && (
        <div className={'cat-row' + (usedCats.length ? '' : ' only-sm')} role="tablist" aria-label="Kategoriyalar">
          <button className={'chip' + (!cat ? ' on' : '')} role="tab" aria-selected={!cat} onClick={() => setCat('')}>Hammasi <small className="num">{items.length}</small></button>
          {/* Telefonda filtrlar shu qatorda turadi, tovarlar yuqoriroq ko'rinsin */}
          <button className={'chip only-sm' + (onlyLow ? ' on' : '')} onClick={() => setOnlyLow(!onlyLow)} aria-pressed={onlyLow}>Kam qolgan{low ? ` (${low})` : ''}</button>
          {kind.expiry && <button className={'chip only-sm' + (onlyExp ? ' on' : '') + (expSoon ? ' warn' : '')} onClick={() => setOnlyExp(!onlyExp)} aria-pressed={onlyExp}>Muddati yaqin{expSoon ? ` (${expSoon})` : ''}</button>}
          {usedCats.map((c) => <button key={c.id} role="tab" aria-selected={cat === c.id} className={'chip' + (cat === c.id ? ' on' : '')} onClick={() => setCat(c.id)}>{c.label} <small className="num">{items.filter((p) => p.category === c.id).length}</small></button>)}
        </div>
      )}
      {owner && (find || noPhoto.length > 0) && <div className="ph-find"><Icon name="image" size={18} /><span>{find ? `Rasm qidirilmoqda: ${find.at} / ${find.of}, topildi ${find.got}` : `${noPhoto.length} ta tovarning o'z rasmi yo'q`}</span><button className="btn sec" disabled={!!find} onClick={findAll}>Shtrix-kod bo'yicha topish</button></div>}
      <div className="pr-bar"><span className="muted num">{list.length} ta</span><Picker value={sort} title="Saralash" ariaLabel="Saralash" onChange={setSort} options={[{ value: 'name', label: "Nomi bo'yicha" }, { value: 'stock', label: 'Kam qolgani oldin' }, { value: 'price', label: 'Qimmati oldin' }, { value: 'sum', label: "Eng ko'p pul turgani" }]} />
        {view === 'card' && <button className="btn sec" aria-pressed={pick} onClick={() => { setPick(!pick); setSel(new Set()) }}>{pick ? 'Bekor' : 'Tanlash'}</button>}
        <div className="seg2 only-lg" role="group" aria-label="Ko'rinish">{(['card', 'table'] as const).map((v) => <button key={v} className={view === v ? 'on' : ''} aria-pressed={view === v} aria-label={v === 'card' ? 'Kartochkalar' : 'Jadval'} title={v === 'card' ? 'Kartochkalar' : 'Jadval'} onClick={() => { setView(v); localStorage.setItem('ombor-prod-view', v) }}><Icon name={v === 'card' ? 'grid' : 'list'} size={18} /></button>)}</div></div>
      {sel.size > 0 && <div className="blk" role="region" aria-label="Tanlangan tovarlar"><b className="num">{sel.size} ta tanlandi</b><button className="btn sec" onClick={() => nav('/mahsulotlar/etiketka', { state: { labels: Object.fromEntries([...sel].map((id) => [id, 1])) } })}><Icon name="tag" size={18} />Etiketka</button>
        {owner && web && <button className="btn sec" disabled={bBusy} onClick={toWeb}><Icon name="globe" size={18} />Internetga qo'yish</button>}{owner && <><button className="btn sec" disabled={bBusy} onClick={() => setBulk(true)}><Icon name="folder" size={18} />Kategoriya</button><button className="btn sec" disabled={bBusy} onClick={async () => await ask({ title: `${sel.size} ta tovar arxivga olinsinmi?`, text: "Kassada va ro'yxatda ko'rinmaydi. Eski cheklar va hisobotlarda qoladi, istalgan payt arxivdan qaytarasiz.", ok: 'Arxivga olish', danger: true }) && each((id) => api.archiveProduct(shop.id, id), 'arxivga olindi')}><Icon name="folder" size={18} />Arxivga</button></>}
        <button className="qb" aria-label="Tanlashni bekor qilish" onClick={() => setSel(new Set())}><Icon name="x" size={16} /></button></div>}
      {bulk && <Sheet title="Kategoriyaga o'tkazish" sub={`${sel.size} ta tovar`} onClose={() => setBulk(false)}><div className="row" style={{ gap: 8 }}>{kind.cats.map((c) => <button key={c.id} className="chip" disabled={bBusy} onClick={() => each((id) => api.saveProduct(shop.id, { id, category: c.id }), c.label)}>{c.label}</button>)}{!kind.cats.length && <p className="muted">Avval Kategoriyalar bo'limida kategoriya oching.</p>}</div></Sheet>}
      {view === 'card' && shown.length > 0 ? <div className="pr-g">{rows.map((p) => { const [t, s] = stockState(p); return (
        <article key={p.id} className={'card pr-c' + (sel.has(p.id) ? ' sel' : '')}>
          {pick && <input type="checkbox" aria-label={p.name + ' tanlash'} checked={sel.has(p.id)} onChange={() => flip(p.id)} />}
          <button className="pr-o" onClick={() => (pick ? flip(p.id) : setEdit(p))}><Thumb p={p} size={-1} h={120} /><b>{p.name}</b><small>{describe(kind, p) || p.barcode || ' '}</small>
            <span className="pr-p num">{money(p.sell_price)} <small>so'm{p.unit !== 'dona' ? ' / ' + unitLabel(p.unit) : ''}</small></span>{buy && p.sell_price > 0 && <small className={'num pr-f' + (p.sell_price < p.buy_price ? ' bad' : '')}>foyda {p.sell_price < p.buy_price ? '−' : ''}{money(Math.abs(p.sell_price - p.buy_price))}</small>}
            <span className="pr-s"><span className="num">{qty(p.stock, p.unit)}</span><span className={'tag ' + t}>{s}</span></span></button>
        </article>) })}</div> :
      <div className="card scroll-x">
        {!shown.length ? (items.length ? <Empty icon="search" title="Hech narsa topilmadi" text="Boshqa nom yoki shtrix-kod bilan qidirib ko'ring." /> : <Empty icon="box" title="Hali mahsulot yo'q" text="Omboringizdagi tovarlarni kiriting: nomi, soni va narxi. Kelgan har bir yuk shu yerga qo'shiladi." to="/mahsulotlar/qabul" action="Tovar qabul qilish" />) : (
          <table className="tbl stack">
            <thead><tr><th style={{ width: 40 }}><input type="checkbox" aria-label="Hammasini tanlash" checked={!!rows.length && rows.every((p) => sel.has(p.id))} onChange={(e) => setSel(e.target.checked ? new Set(rows.map((p) => p.id)) : new Set())} /></th><th>Mahsulot</th><th>Shtrix-kod</th><th>Qoldiq</th>{buy && <th style={{ textAlign: 'right' }}>Kirim narxi</th>}<th style={{ textAlign: 'right' }}>Sotuv narxi</th><th /></tr></thead>
            <tbody>
              {rows.map((p) => {
                const [st, sTxt] = stockState(p)
                return (
                  <tr key={p.id} className={edit?.id === p.id ? 'sel' : ''}>
                    <td className="c-hide"><input type="checkbox" aria-label={p.name + ' tanlash'} checked={sel.has(p.id)} onChange={() => flip(p.id)} /></td>
                    <td className="c-main">
                      <button onClick={() => setEdit(p)} title={owner ? 'Tahrirlash va tarix' : 'Tarixni ko\'rish'} style={{ display: 'flex', alignItems: 'center', gap: 12, border: 0, background: 'none', padding: 0, textAlign: 'left', cursor: 'pointer' }}>
                        <Thumb p={p} size={44} />
                        <span><b style={{ display: 'block', fontSize: 15 }}>{p.name}</b><span className="muted" style={{ fontSize: 13 }}>{describe(kind, p) || (p.is_weighed && kind.scale ? 'Kilolab sotiladi' : '')}</span>
                          {p.expires_on && <span className={'exp ' + expiryState(p.expires_on)!.tone}>{expiryText(p.expires_on)}</span>}</span>
                      </button>
                    </td>
                    <td className="num muted c-hide">{p.barcode ?? '—'}</td>
                    <td><span className="st-c"><b className="num">{qty(p.stock, p.unit)}</b><span className={'tag ' + st}>{sTxt}</span></span></td>
                    {buy && <td className="num muted c-hide" style={{ textAlign: 'right' }}>{money(p.buy_price)}</td>}
                    <td className="num" style={{ textAlign: 'right', fontWeight: 700 }}>{money(p.sell_price)}{usdSell(p) ? <span className="cur-tag">{fmtUsd(usdSell(p))}</span> : null}{p.unit !== 'dona' ? <span className="muted" style={{ fontWeight: 500 }}> / {unitLabel(p.unit)}</span> : null}</td>
                    <td className="c-end" style={{ textAlign: 'right' }}><button className="btn soft" style={{ minHeight: 36 }} onClick={() => setEdit(p)}>{owner ? <><Icon name="edit" size={16} />Tahrirlash</> : 'Tarix'}</button></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>}
      {pages > 1 && <nav className="pgn" aria-label="Sahifalar"><button className="btn sec" disabled={!pg} onClick={() => { setPage(pg - 1); window.scrollTo(0, 0) }}>Oldingi</button><span className="num">{pg + 1} / {pages}</span><button className="btn sec" disabled={pg >= pages - 1} onClick={() => { setPage(pg + 1); window.scrollTo(0, 0) }}>Keyingi</button></nav>}
      {arch && <Archive onClose={() => setArch(false)} onBack={load} />}
      {edit && <EditDrawer p={edit} all={items} owner={owner} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load() }} />}
    </>
  )
}

/** Arxiv: ro'yxatdan olingan tovarlar tarixi bilan turadi, bir bosishda qaytadi */
function Archive({ onClose, onBack }: { onClose: () => void; onBack: () => void }) {
  const { shop } = useShop(), toast = useToast(), [l, setL] = useState<Product[] | null>(null), [q, setQ] = useState(''), [busy, setBusy] = useState('')
  useEffect(() => { api.archived(shop.id).then(setL).catch((e) => { setL([]); toast(errText(e), 'err') }) }, [shop.id, toast])
  async function back(p: Product) {
    setBusy(p.id)
    try { await api.unarchive(shop.id, p.id); setL((x) => (x ?? []).filter((y) => y.id !== p.id)); toast(`${p.name} ro'yxatga qaytdi`); onBack() } catch (e) { toast(errText(e), 'err') } finally { setBusy('') }
  }
  const s = q.trim().toLowerCase(), shown = (l ?? []).filter((p) => !s || p.name.toLowerCase().includes(s) || p.barcode === s)
  return (
    <Sheet title="Arxiv" sub="Kassada ko'rinmaydigan tovarlar. Tarixi va hisobotlari saqlangan" onClose={onClose}>
      {(l?.length ?? 0) > 6 && <span className="search"><Icon name="search" /><input className="fld" placeholder="Nomi yoki shtrix-kod" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Arxivdan qidirish" /></span>}
      {!l ? <div className="skel" style={{ height: 120 }} /> : !shown.length ? <Empty icon="folder" title={l.length ? 'Topilmadi' : "Arxiv bo'sh"} text={l.length ? undefined : "Endi sotmaydigan tovarni ochib, «Arxivga» ni bossangiz, shu yerga o'tadi."} />
        : <div className="ar-l">{shown.map((p) => <div className="hm-r" key={p.id}><Thumb p={p} size={40} /><span className="hm-n"><b>{p.name}</b><small className="num">{qty(p.stock, p.unit)}, {money(p.sell_price)} so'm</small></span><button className="btn soft" disabled={busy === p.id} onClick={() => back(p)}><Icon name="undo" size={16} />Qaytarish</button></div>)}</div>}
    </Sheet>
  )
}

function EditDrawer({ p, all, owner, onClose, onSaved }: { p: Product; all: Product[]; owner: boolean; onClose: () => void; onSaved: () => void }) {
  const { shop, can, branches } = useShop(), buy = can('buy')
  const kind = useKind()
  const isNew = !p.id
  const [more, setMore] = useState(() => { try { return !!localStorage.getItem('ombor-tovar-kop') } catch { return false } }), [also, setAlso] = useState<string[]>([]), others = branches.filter((b) => b.shop.id !== shop.id && canDo(b, 'price'))
  const [tab, setTab] = useState<'edit' | 'web' | 'history'>(owner ? 'edit' : 'history')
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
  const [seek, setSeek] = useState(false), [busy, setBusy] = useState(false)
  const [whTxt, setWhTxt] = useState(p.wholesale_price ? money(p.wholesale_price) : ''), [supId, setSupId] = useState(p.supplier_id ?? ''), [sups, setSups] = useState<Contact[]>([])
  useEffect(() => { if (owner) api.contacts(shop.id, 'supplier').then(setSups).catch(() => {}) }, [shop.id, owner])
  const code = (f.barcode ?? '').trim(), twin = code ? all.find((x) => x.id !== p.id && x.barcode === code) : undefined
  const badEan = /^\d{13}$/.test(code) && !isEan13(code), badTxt = !!code && !/^[\x20-\x7e]{1,40}$/.test(code)
  async function seekPhoto() {
    setSeek(true)
    try {
      const r = await findPhoto(shop.id, f.barcode!)
      if (r) { setF((x) => ({ ...x, photo_url: r.url, name: x.name || r.name })); toast('Rasm topildi') } else toast("Bu kod bo'yicha rasm topilmadi. Suratga olib qo'ying.", 'err')
    } catch (e) { toast(errText(e), 'err') } finally { setSeek(false) }
  }
  const set = (k: string, v: string | null) => setF({ ...f, [k]: v })
  const info = catInfo(kind, f.category)
  const profit = somSell - somBuy

  async function save() {
    if (!f.name.trim()) return toast('Nomini kiriting', 'err')
    if (busy) return
    if (twin) return toast(`Bu shtrix-kod "${twin.name}" da bor`, 'err')
    if (badTxt) return toast("Shtrix-kodda faqat raqam va lotin harflari bo'lsin", 'err')
    if (badEan && code !== p.barcode) return toast("13 xonali kod xato: oxirgi raqami to'g'ri kelmayapti", 'err')
    if (usd && !rate) return toast("Avval Sozlamalarda dollar kursini kiriting", 'err')
    if (kind.expiry && f.exp === BAD_DATE) return setMore(true), toast("Yaroqlilik muddatini to'liq yozing, masalan 31.12.2027", 'err')
    if (!(somSell > 0)) return toast('Sotuv narxini yozing', 'err')
    const isNum = (v: string) => !v.trim() || /^\d+([.,]\d+)?$/.test(v.replace(/\s/g, ''))
    if ((f.stockTxt !== qty(p.stock) && !isNum(f.stockTxt)) || (f.minTxt !== qty(p.min_stock) && !isNum(f.minTxt))) return toast("Qoldiqni musbat son bilan yozing, masalan 12 yoki 2,5", 'err')
    setBusy(true)
    try {
      const np = await api.saveProduct(shop.id, { ...(isNew ? {} : { id: p.id }), name: f.name.trim(), barcode: code || null, wholesale_price: parseMoney(whTxt), supplier_id: supId || null, unit: f.unit, ...(buy ? { buy_price: somBuy } : {}), sell_price: somSell,
        // Qoldiq o'zgartirilmagan bo'lsa yuborilmaydi: shu orada sotilgani yo'qolmasin
        ...(isNew || f.stockTxt !== qty(p.stock) ? { stock: parseNum(f.stockTxt) } : {}), min_stock: parseNum(f.minTxt), size: (kind.pack && f.size ? packSize(f.size) : f.size) || null, color: f.color || null, photo_url: f.photo_url,
        category: f.category || null, expires_on: kind.expiry ? f.exp || null : p.expires_on ?? null,
        attrs: Object.fromEntries(Object.entries({ ...f.attrs, usd_buy: usd && nm(f.buy) ? String(nm(f.buy)) : '', usd_sell: usd ? String(nm(f.sell)) : '' }).map(([k, v]) => [k, String(v ?? '').trim()]).filter(([, v]) => v && v !== '0')) })
      // Yangi tovar tanlangan filiallar ro'yxatiga ham ochiladi, qoldig'i 0 bo'ladi
      const miss: string[] = []
      for (const b of also) await api.net.copyCatalog(shop.id, b, [np.id]).catch(() => miss.push(others.find((x) => x.shop.id === b)?.shop.name ?? ''))
      if (miss.length) toast(`Saqlandi, lekin ${miss.join(', ')} ro'yxatiga qo'shilmadi`, 'err'); else toast('Saqlandi')
      onSaved()
    } catch (e) { toast(errText(e), 'err') } finally { setBusy(false) }
  }
  async function archive() {
    if (!await ask({ title: `"${p.name}" arxivga olinsinmi?`, text: `${p.stock > 0 ? `Omborda hali ${qty(p.stock, p.unit)} bor. ` : ''}Kassada ko'rinmaydi, tarixi saqlanadi. Istalgan payt arxivdan qaytarasiz.`, ok: 'Arxivga olish', danger: true })) return
    try { await api.archiveProduct(shop.id, p.id); toast('Arxivga olindi'); onSaved() } catch (e) { toast(errText(e), 'err') }
  }

  return (
    <div className="overlay" onClick={onClose}>
      <div className="drawer" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Mahsulotni tahrirlash">
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}><h2>{isNew ? 'Yangi mahsulot' : p.name}</h2><button className="qb" aria-label="Yopish" onClick={onClose}><Icon name="x" size={16} /></button></div>
        {!isNew && <div className="muted num">Hozirgi qoldiq: <b style={{ color: 'var(--ink)' }}>{qty(p.stock, p.unit)}</b>{!!p.reserved && `, shundan ${qty(p.reserved, p.unit)} onlayn buyurtmaga band`}</div>}
        {owner && !isNew && <nav className="tabs" aria-label="Mahsulot bo'limlari"><button className={tab === 'edit' ? 'on' : ''} onClick={() => setTab('edit')}>Tahrirlash</button><button className={tab === 'web' ? 'on' : ''} onClick={() => setTab('web')}>Onlayn</button><button className={tab === 'history' ? 'on' : ''} onClick={() => setTab('history')}>Tarix</button></nav>}
        {tab === 'web' ? <WebItemTab p={p} onSaved={onSaved} /> : tab === 'history' ? <ProductHistory shopId={shop.id} p={p} showBuy={can('buy')} /> : <>
        <h3 className="pf-h">Asosiy</h3>
        <div className="row" style={{ alignItems: 'center', flexWrap: 'nowrap' }}>
          <PhotoPicker url={f.photo_url} name={f.name} onChange={(u) => set('photo_url', u)} />
          <label className="lb" style={{ flex: 1 }}>Nomi<input className="fld" value={f.name} onChange={(e) => set('name', e.target.value)} placeholder={'Masalan: ' + info.example} /></label>
        </div>
        {canFind(f.barcode) && !f.photo_url && <button type="button" className="btn sec" disabled={seek} onClick={seekPhoto}><Icon name="image" size={18} />{seek ? 'Qidirilmoqda…' : "Rasmini shtrix-kod bo'yicha topish"}</button>}
        <div className="grid2">
          {kind.cats.length > 0 && (
          <div className="lb">Kategoriya<Picker value={f.category ?? ''} title="Kategoriya" onChange={(v) => { const ci = catInfo(kind, v); setF({ ...f, category: v, unit: isNew ? ci.unit : f.unit }) }} options={kind.cats.map((c) => ({ value: c.id, label: c.label }))} /></div>
        )}
          <div className="lb">Birlik<Picker value={f.unit} title="Birlik" onChange={(v) => set('unit', v)} options={UNITS.filter((u) => kind.units.includes(u.id) || u.id === f.unit).map((u) => ({ value: u.id, label: u.label }))} /></div>
          <div className="lb">Shtrix-kod<span className="bc-r"><input className="fld num" data-scan="1" aria-label="Shtrix-kod" aria-invalid={!!twin || badEan || badTxt} value={f.barcode ?? ''} placeholder="Skanerlang yoki yozing" onChange={(e) => set('barcode', e.target.value)} />{!code && <button type="button" className="btn sec" onClick={() => set('barcode', internalCode(new Set(all.map((x) => x.barcode ?? ''))))}><Icon name="barcode" size={18} />Yaratish</button>}</span></div>
          {code && <div className="span2 bc-p">{twin ? <span className="bad">Bu kod "{twin.name}" da bor. Boshqasini yozing.</span> : badTxt ? <span className="bad">Faqat raqam va lotin harflari bo'lsin.</span> : <><i dangerouslySetInnerHTML={{ __html: barcodeSvg(code, 36) }} /><small className="num">{code}, {isEan13(code) ? 'EAN-13' : 'CODE128'}</small>{badEan && <span className="bad">13 xonali kodning oxirgi raqami {ean13Check(code.slice(0, 12))} bo'lishi kerak. Qayta skanerlang.</span>}</>}</div>}
          {buy && <><label className="lb">Kirim narxi<MoneyInput ariaLabel="Kirim narxi" value={f.buy} onChange={(v) => set('buy', v)} cur={f.cur} onCur={setCur} usd={canUsd} rate={rate} /></label></>}
          <label className="lb">Sotuv narxi{f.unit !== 'dona' ? `, 1 ${unitLabel(f.unit)}` : ''}<MoneyInput ariaLabel="Sotuv narxi" value={f.sell} onChange={(v) => set('sell', v)} cur={f.cur} onCur={setCur} usd={canUsd} rate={rate} sell /></label>
          {usd && <div className="span2 muted num" style={{ fontSize: 13 }}>{rate ? <>Kurs 1 $ = {money(rate)} so'm. Kassada narxi: <b style={{ color: 'var(--ink)' }}>{money(somSell)} so'm</b></> : "Dollar kursi kiritilmagan: Sozlamalar → Do'kon"}</div>}
          {buy && somSell > 0 && <div className={'pf-gain span2 num' + (profit < 0 ? ' bad' : '')}><Icon name={profit < 0 ? 'down' : 'up'} size={18} /><span>1 {unitLabel(f.unit)} dan foyda</span><b>{profit < 0 ? '−' : ''}{money(Math.abs(profit))} so'm{somBuy > 0 ? `, ${Math.round(profit / somBuy * 100)}%` : ''}</b></div>}
          <label className="lb">Qoldiq<input className="fld num" inputMode="decimal" value={f.stockTxt} onChange={(e) => set('stockTxt', e.target.value)} /></label>
          {!kind.pack && (info.variants || f.size) && <label className="lb">{kind.variant}<input className="fld" list="sz-list" value={f.size ?? ''} onChange={(e) => set('size', kind.variant === "O'lcham" ? e.target.value.toUpperCase() : e.target.value)} placeholder={'masalan: ' + (kind.sizes[0]?.list[3] ?? '')} /><datalist id="sz-list">{kind.sizes.flatMap((x) => x.list).filter((v, i, a) => a.indexOf(v) === i).map((z) => <option key={z} value={z} />)}</datalist></label>}
          {(kind.colors || f.color) && <label className="lb">Rang<input className="fld" value={f.color ?? ''} onChange={(e) => set('color', e.target.value)} placeholder="masalan: oq" /></label>}
          {isNew && others.length > 0 && <div className="lb span2">Yana qaysi filiallarda bo'lsin<div className="seg-chips tm-c">{others.map((b) => { const y = also.includes(b.shop.id); return <button type="button" key={b.shop.id} className={'chip' + (y ? ' on' : '')} aria-pressed={y} onClick={() => setAlso(y ? also.filter((x) => x !== b.shop.id) : [...also, b.shop.id])}>{y && <Icon name="check" size={15} />}{b.shop.name}</button> })}</div><small className="muted">Bu yerdagi son faqat {shop.name} omboriga yoziladi. Boshqa filialda tovar 0 dona bo'lib ochiladi.</small></div>}
        </div>
        <button type="button" className={'pf-more' + (more ? ' on' : '')} aria-expanded={more} onClick={(e) => { const el = e.currentTarget; if (!more) setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60); setMore(!more); try { localStorage.setItem('ombor-tovar-kop', more ? '' : '1') } catch { /* */ } }}><span><b>Qo'shimcha</b><small>{['ulgurji narx', 'yetkazib beruvchi', 'eng kam qoldiq', kind.expiry && 'muddati', kind.pack && 'hajmi', 'izoh'].filter(Boolean).join(', ')}</small></span><Icon name="chev" size={20} /></button>
        {more && <div className="pf-x2"><div className="grid2">
          <label className="lb">Ulgurji narx, so'm<input className="fld num" inputMode="numeric" placeholder="Shart emas" value={whTxt} onChange={(e) => setWhTxt(e.target.value.replace(/\D/g, '') ? money(parseMoney(e.target.value)) : '')} /></label>
          <div className="lb">Yetkazib beruvchi<Picker value={supId} title="Yetkazib beruvchi" onChange={setSupId} options={[{ value: '', label: 'Tanlanmagan', tone: 'muted' }, ...sups.map((x) => ({ value: x.id, label: x.name }))]} /></div>
          <label className="lb">Eng kam qoldiq<input className="fld num" inputMode="decimal" value={f.minTxt} onChange={(e) => set('minTxt', e.target.value)} /></label>
          {kind.pack && <div className="lb span2"><span>Hajmi yoki og'irligi <span className="muted" style={{ fontWeight: 500 }}>(idishda yozilgani: 1,5 l, 500 g)</span></span><span className="vol-c">{[...new Set([...(kind.sizes.find((x) => x.list.includes(f.size ?? '')) ?? kind.sizes[f.unit === 'kg' || info.unit === 'kg' ? 1 : 0]).list])].map((z) => <button type="button" key={z} className={f.size === z ? 'on' : ''} aria-pressed={f.size === z} onClick={() => setF({ ...f, size: f.size === z ? null : z, unit: f.size !== z && ['litr', 'kg', 'gramm'].includes(f.unit) ? 'dona' : f.unit })}>{f.size === z && <Icon name="check" size={16} stroke={3} />}{z}</button>)}<input className="fld" aria-label="Boshqa hajm" placeholder="Boshqa: 0,75 l" value={kind.sizes.some((x) => x.list.includes(f.size ?? '')) ? '' : f.size ?? ''} onChange={(e) => set('size', e.target.value)} onBlur={() => f.size && set('size', packSize(f.size))} /></span>
            {['litr', 'kg'].includes(f.unit) && <small className="muted">Birlik "{unitLabel(f.unit)}": o'lchab, bo'lib sotiladi. Idishda sotilsa, hajmini tanlang.</small>}</div>}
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
            {kind.expiry && <label className="lb">Yaroqlilik muddati<DateField label="Yaroqlilik muddati" value={f.exp} onChange={(v) => set('exp', v)} /></label>}
          </div>
        )}
        <label className="lb">Izoh<textarea className="fld" rows={2} maxLength={300} value={f.attrs.izoh ?? ''} placeholder="Faqat o'zingiz ko'rasiz" onChange={(e) => setF({ ...f, attrs: { ...f.attrs, izoh: e.target.value } })} /></label>
        {!isNew && <button type="button" className="btn ghost" onClick={() => setTab('web')}><Icon name="globe" size={18} />Onlayn do'kon sozlamasi</button>}
        </div>}
        <div className="row pf-f">
          {!isNew && <button className="btn danger" onClick={archive}><Icon name="folder" size={18} />Arxivga</button>}
          {!isNew && <Link className="btn sec" to="/mahsulotlar/etiketka" state={{ labels: { [p.id]: 1 } }}><Icon name="tag" size={18} />Etiketka</Link>}
          <button className="btn" style={{ flex: 1 }} disabled={busy} onClick={save}>{busy ? 'Saqlanmoqda…' : 'Saqlash'}</button>
        </div>
        </>}
      </div>
    </div>
  )
}
