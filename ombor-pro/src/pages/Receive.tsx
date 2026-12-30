import { DateField, BAD_DATE } from '../components/DateField'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, errText } from '../lib/api'
import type { Contact, Product, ReceiveRow } from '../lib/types'
import { money, parseMoney, parseNum, qty, UNITS } from '../lib/format'
import { useShop } from '../session'
import { useScale } from '../lib/scale'
import { Icon } from '../components/Icon'
import { ask } from '../components/Ask'
import { Thumb } from '../components/Thumb'
import { ProductsHeader } from '../components/ProductsTabs'
import { PhotoPicker } from '../components/PhotoPicker'
import { useToast } from '../components/Toast'
import { useScanner, beep, isDesktop } from '../lib/scanner'
import { Picker, Chips } from '../components/Picker'
import { USD_TYPES, usdSell, usdBuy, sellSom, buySom, fmtUsd, parseUsd } from '../lib/usd'
import { UsdRate } from '../components/UsdRate'
import { MoneyInput, type Cur } from '../components/MoneyInput'
import { useKind, fieldOn, catInfo, describe, expiryText, guessCat, sizeRank } from '../lib/kind'
import { VolBlock } from '../components/VolBlock'

const empty = { name: '', var: '', q: '1', unit: 'dona', buy: '', sell: '', photo: null as string | null, pid: null as string | null, sz: {} as Record<string, string>, szSet: '', szx: [] as string[],
  cat: '', attrs: {} as Record<string, string>, exp: '', szp: {} as Record<string, { buy: string; sell: string }>, perPrice: false, cur: 'UZS' as 'UZS' | 'USD', vols: false, catBy: false }

export function Receive() {
  const { shop } = useShop()
  const toast = useToast()
  const nav = useNavigate()
  const kind = useKind()
  const scale = useScale(kind.scale)
  const cat0 = kind.cats[0]?.id ?? ''
  const rate = shop.usd_rate ?? 0
  const showUsd = USD_TYPES.includes(kind.type) || rate > 0
  const blank = { ...empty, cat: cat0, unit: catInfo(kind, cat0).unit, szSet: kind.sizes[0]?.id ?? '', perPrice: kind.type === 'tel', cur: (kind.type === 'tel' && rate > 0 ? 'USD' : 'UZS') as 'UZS' | 'USD' }
  const [products, setProducts] = useState<Product[]>([])
  const [suppliers, setSuppliers] = useState<Contact[]>([])
  // Qoralama: boshqa sahifaga o'tib qaytsa ham yozilganlar yo'qolmaydi
  const draftKey = 'ombor-qabul-' + shop.id
  const draft = useMemo(() => { try { return JSON.parse(localStorage.getItem(draftKey) || 'null') } catch { return null } }, [draftKey])
  const [sup, setSup] = useState<string>(draft?.sup ?? '')
  const [newSup, setNewSup] = useState<string>(draft?.newSup ?? '')
  const [paid, setPaid] = useState<string>(draft?.paid ?? '')
  const [d, setD] = useState<typeof empty>(draft?.d ? { ...blank, ...draft.d } : blank)
  const [rows, setRows] = useState<(ReceiveRow & { photo_url: string | null })[]>(draft?.rows ?? [])
  useEffect(() => {
    const dirty = rows.length || d.name || newSup || sup || paid
    // Joy yetmasa (katta rasmlar) qoralama eslab qolinmaydi, lekin yozish davom etadi
    try { if (dirty) localStorage.setItem(draftKey, JSON.stringify({ sup, newSup, paid, d, rows })); else localStorage.removeItem(draftKey) } catch { /* */ }
  }, [draftKey, sup, newSup, paid, d, rows])
  async function clearDraft() {
    if (!await ask({ title: "Yozilgan qatorlar o'chirilsinmi?", text: `${rows.length} ta qator ro'yxatdan olinadi. Ombor o'zgarmaydi.`, ok: 'Tozalash', danger: true })) return
    setRows([]); setD(blank); setSup(''); setNewSup(''); setPaid('')
  }
  const [busy, setBusy] = useState(false)
  const nameRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    api.products(shop.id).then(setProducts).catch(() => {})
    api.contacts(shop.id, 'supplier').then(setSuppliers).catch(() => {})
  }, [shop.id])

  const match = useMemo(() => {
    const s = d.name.trim().toLowerCase()
    return s ? products.find((p) => p.name.toLowerCase() === s || p.barcode === d.name.trim()) ?? null : null
  }, [d.name, products])

  function setName(v: string) {
    const s = v.trim().toLowerCase()
    const m = products.find((p) => p.name.toLowerCase() === s || p.barcode === v.trim())
    if (m) setD({ ...d, name: m.name, unit: m.unit, photo: m.photo_url, pid: m.id, var: m.color ?? '',
      ...(usdSell(m) ? { cur: 'USD' as const, buy: usdBuy(m) ? String(usdBuy(m)) : '', sell: String(usdSell(m)) } : { cur: 'UZS' as const, buy: money(m.buy_price), sell: money(m.sell_price) }),
      cat: m.category && kind.cats.some((c) => c.id === m.category) ? m.category : d.cat, attrs: { ...(m.attrs ?? {}) } })
    else {
      // Kategoriya qo'lda tanlanmagan bo'lsa, nomidan topiladi: "kola" ichimliklarga tushadi
      const c = d.catBy ? null : guessCat(kind, v)
      if (c && c !== d.cat) { const ci = catInfo(kind, c); setD({ ...d, name: v, pid: null, cat: c, unit: ci.unit, szSet: ci.cat?.szSet ?? d.szSet }) } else setD({ ...d, name: v, pid: null })
    }
  }

  function add(e?: React.FormEvent) {
    e?.preventDefault()
    if (!d.name.trim()) return toast('Nomini yozing yoki skanerlang', 'err')
    if (kind.expiry && d.exp === BAD_DATE) return toast("Yaroqlilik muddatini to'liq yozing, masalan 31.12.2027", 'err')
    const color = d.var.trim() || undefined
    const attrs = Object.fromEntries(Object.entries(d.attrs).map(([k, v]) => [k, String(v).trim()]).filter(([k, v]) => v && info.fields.some((f) => f.key === k && fieldOn(f, d.attrs))))
    const usd = d.cur === 'USD'
    if (usd && !rate) return toast("Avval dollar kursini kiriting (pastda)", 'err')
    // $ da yozilgan narx: so'mga kurs bo'yicha o'giriladi, $ narxi ham saqlanadi (kurs o'zgarsa qayta hisoblanadi)
    const conv = (bs: string, ss: string) => {
      const b = num(bs), sl = num(ss)
      return usd ? { buy: buySom(b, rate), sell: sellSom(sl, rate), usdA: { ...(b ? { usd_buy: String(b) } : {}), ...(sl ? { usd_sell: String(sl) } : {}) } } : { buy: b, sell: sl, usdA: {} }
    }
    const c0 = conv(d.buy, d.sell)
    const base = { name: d.name.trim(), unit: d.unit, buy: c0.buy, sell: c0.sell, color, photo_url: d.photo,
      category: d.cat || null, attrs: { ...attrs, ...c0.usdA }, expires_on: kind.expiry && d.exp ? d.exp : null }
    const picked = sizeList.filter((z) => parseNum(d.sz[z] ?? '') > 0)
    if (volOn) {
      const no = sizeList.find((z) => !(parseNum(d.sz[z]) > 0)); if (no) return toast(`${no}: nechta kelganini yozing`, 'err')
      const dear = sizeList.find((z) => !num(d.szp[z]?.sell ?? '')); if (dear) return toast(`${dear}: sotuv narxini yozing`, 'err')
      base.unit = 'dona'
    }
    if (sizeMode && picked.length) {
      // Har bir variant (o'lcham/xotira/hajm) alohida qoldiq va o'z narxi bilan saqlanadi
      if (d.perPrice && !volOn && picked.some((z) => !num(d.szp[z]?.sell ?? '') && !num(d.sell))) return toast(`Har bir ${kind.variant.toLowerCase()} uchun sotuv narxini yozing`, 'err')
      const lo = base.name.toLowerCase()
      const add = picked.map((z) => {
        const ex = products.find((p) => p.name.toLowerCase() === lo && (p.size ?? '') === z && (p.color ?? '') === (color ?? ''))
        const pr = d.perPrice || volOn ? d.szp[z] : undefined
        const c = volOn ? conv(pr?.buy ?? '', pr?.sell ?? '') : conv(pr?.buy || d.buy, pr?.sell || d.sell)
        return { ...base, product_id: ex?.id ?? null, size: z, qty: parseNum(d.sz[z]), buy: c.buy, sell: c.sell, attrs: { ...attrs, ...c.usdA } }
      })
      setRows([...add, ...rows])
    } else {
      if (!num(d.sell)) return toast('Sotuv narxini kiriting', 'err')
      const q = d.q.trim() ? parseNum(d.q) : 1
      if (!(q > 0)) return toast("Soni 0 dan katta bo'lsin", 'err')
      if (d.unit === 'dona' && q % 1) return toast("Donalab sotiladigan tovar soni butun bo'lsin", 'err')
      setRows([{ ...base, product_id: d.pid, qty: q, size: undefined }, ...rows])
    }
    setD({ ...blank, cat: d.cat, catBy: d.catBy, vols: d.vols, unit: d.unit, szSet: d.szSet, szx: d.szx, perPrice: d.perPrice, cur: d.cur })
    if (isDesktop()) nameRef.current?.focus()
  }

  useScanner((c) => { beep(); setName(c); nameRef.current?.focus() })

  const total = Math.round(rows.reduce((a, r) => a + r.qty * r.buy, 0)), over = (!!sup || !!newSup.trim()) && parseMoney(paid) > total

  async function saveAll(tags = false) {
    if (!rows.length || busy) return
    if (over) return toast("To'langan pul kirim summasidan ko'p", 'err')
    setBusy(true)
    try {
      let supplierId: string | null = sup || null
      if (newSup.trim()) {
        // Kirim saqlanmay qolsa, qayta bosilganda yetkazib beruvchi ikkinchi marta yaratilmaydi
        const nm = newSup.trim(), old = suppliers.find((x) => x.name.trim().toLowerCase() === nm.toLowerCase())
        const c = old ?? await api.saveContact(shop.id, { kind: 'supplier', name: nm, phone: null })
        if (!old) setSuppliers([...suppliers, c])
        supplierId = c.id; setSup(c.id); setNewSup('')
      }
      await api.receive(shop.id, rows, supplierId, supplierId ? parseMoney(paid) : 0)
      toast(`${rows.length} ta qator saqlandi`)
      localStorage.removeItem(draftKey)
      // Kelgan har bir dona uchun bitta etiketka (kiloliklarga bittadan)
      const labels: Record<string, number> = {}
      const fresh = tags ? await api.products(shop.id).catch(() => []) : []
      for (const r of tags ? rows : []) {
        const same = fresh.find((p) => p.id === r.product_id) ?? fresh.find((p) => p.name.toLowerCase() === r.name.toLowerCase() && (p.size ?? '') === (r.size ?? '') && (p.color ?? '') === (r.color ?? ''))
        if (same) labels[same.id] = (labels[same.id] ?? 0) + (r.unit === 'dona' || r.unit === 'juft' ? r.qty : 1)
      }
      setRows([]); setD(blank); setSup(''); setNewSup(''); setPaid('')
      if (tags) nav('/mahsulotlar/etiketka', { state: { labels } }); else nav('/mahsulotlar')
    } catch (e) { toast(errText(e), 'err') } finally { setBusy(false) }
  }

  const isKg = d.unit === 'kg'
  const num = (v: string) => (d.cur === 'USD' ? parseUsd(v) : parseMoney(v))
  // so'm ↔ $ almashganda yozilgan narxlar kurs bo'yicha o'giriladi
  const setCur = (c: Cur) => {
    if (c === d.cur) return
    const cv = (v: string) => { const n = num(v); if (!n || !rate) return ''; return c === 'USD' ? String(+(n / rate).toFixed(2)) : money(Math.round(n * rate)) }
    setD({ ...d, cur: c, buy: cv(d.buy), sell: cv(d.sell), szp: Object.fromEntries(Object.entries(d.szp).map(([k, v]) => [k, { buy: cv(v.buy), sell: cv(v.sell) }])) })
  }
  const info = catInfo(kind, d.cat)
  // Idishdagi tovar (1,5 l, 500 g): hajmlar alohida blokda, kiyimdagidek katta jadval emas
  const vols = !!kind.pack && (info.variants || d.vols), volOn = vols && Object.keys(d.sz).length > 0, sizeMode = kind.pack ? volOn : info.variants
  const pf = num(d.buy) > 0 && num(d.sell) > 0 && !(sizeMode && d.perPrice) ? num(d.sell) - num(d.buy) : null
  function pickCat(id: string) { const ci = catInfo(kind, id); setD({ ...d, cat: id, catBy: true, unit: ci.unit, sz: {}, szp: {}, attrs: {}, szSet: ci.cat?.szSet ?? kind.sizes[0]?.id ?? '' }) }
  const curSet = kind.sizes.find((x) => x.id === d.szSet) ?? kind.sizes[0]
  const sizeList = kind.pack ? Object.keys(d.sz).sort((a, b) => sizeRank([], a) - sizeRank([], b)) : sizeMode ? [...(curSet?.list ?? []), ...d.szx.filter((z) => !curSet?.list.includes(z))] : []
  const szSum = sizeList.reduce((a, z) => a + (parseNum(d.sz[z] ?? '') || 0), 0)
  const units = kind.units.includes(d.unit) ? kind.units : [...kind.units, d.unit]
  return (
    <>
      <ProductsHeader sub="Tovarni yozing, Qo'shish bosing, oxirida Omborga saqlang." />
      <details className="card recv-who" open={!!(sup || newSup) || undefined}><summary><Icon name="users" size={20} /><span><b>Kimdan keldi?</b><small>{suppliers.find((x) => x.id === sup)?.name || newSup || "Shart emas. Qarzga olgan bo'lsangiz yozing"}</small></span><Icon name="chev" size={18} /></summary><div className="recv-sup">
        <label className="lb" style={{ flex: '1.4 1 220px' }}>Yetkazib beruvchi
          <Picker value={sup} onChange={(v) => { setSup(v); setNewSup('') }} title="Kimdan keldi?" placeholder="Yetkazib beruvchi tanlanmagan" empty="Hali yetkazib beruvchi yo'q. Yonidagi maydonga nomini yozing"
            options={[{ value: '', label: 'Tanlanmagan', tone: 'muted' }, ...suppliers.map((x) => ({ value: x.id, label: x.name, hint: x.balance > 0 ? `qarzimiz ${money(x.balance)}` : undefined, tone: x.balance > 0 ? 'red' as const : undefined }))]} />
        </label>
        <label className="lb" style={{ flex: '1 1 200px' }}>yoki yangi yetkazib beruvchi<input className="fld" value={newSup} onChange={(e) => { setNewSup(e.target.value); setSup('') }} placeholder="Nomini yozing" /></label>
        {(sup || newSup) && <label className="lb" style={{ flex: '1 1 160px' }}>Hozir to'landi<input className="fld num" inputMode="numeric" value={paid} onChange={(e) => setPaid(e.target.value)} placeholder="0" /></label>}
      </div></details>

      <form className="card pad recv-form" onSubmit={add}>
        <div className="recv-head"><b>Tovarni yozing<span className="hide-sm"> va <kbd>Enter</kbd> bosing</span></b><span className="muted">Faqat nomi va sotuv narxi majburiy</span></div>
        {kind.cats.length > 0 && (
          <div className="cat-row" role="tablist" aria-label="Turkum">
            {kind.cats.map((c) => <button type="button" key={c.id} role="tab" aria-selected={d.cat === c.id} className={'chip' + (d.cat === c.id ? ' on' : '')} onClick={() => pickCat(c.id)}>{c.label}</button>)}
          </div>
        )}
        <div className={'recv-grid' + (volOn ? ' vols' : '')}>
          <div className="rg-pn">
          <PhotoPicker url={d.photo} name={d.name} onChange={(u) => setD({ ...d, photo: u })} size={48} compact />
          <label className="lb rg-name">Nomi yoki shtrix-kod
            <input ref={nameRef} className="fld" list="prod-names" autoFocus={isDesktop()} value={d.name} onChange={(e) => setName(e.target.value)} placeholder={"Masalan: " + info.example} />
            <datalist id="prod-names">{products.map((p) => <option key={p.id} value={p.name} />)}</datalist>
          </label>
          </div>
          {kind.colors ? <label className="lb rg-var">Rang<input className="fld" value={d.var} onChange={(e) => setD({ ...d, var: e.target.value })} placeholder="masalan: oq" /></label> : <span className="rg-var" />}
          <label className="lb rg-q">{isKg ? 'Necha kilo' : 'Soni'}
            <span style={{ display: 'flex', gap: 6 }}><input className="fld num" inputMode="decimal" disabled={szSum > 0} value={szSum > 0 ? String(szSum) : d.q} onChange={(e) => setD({ ...d, q: e.target.value })} />
              {kind.scale && isKg && scale.weight > 0 && <button type="button" className="btn soft" onClick={() => setD({ ...d, q: qty(scale.weight) })}>Tarozi</button>}</span>
          </label>
          {units.length > 1 ? <div className="lb rg-unit">Qanday sotiladi{units.length <= 3
            ? <Chips ariaLabel="Qanday sotiladi" value={d.unit} onChange={(v) => setD({ ...d, unit: v })} options={UNITS.filter((u) => units.includes(u.id)).map((u) => ({ value: u.id, label: u.label }))} />
            : <Picker ariaLabel="Qanday sotiladi" title="Qanday sotiladi" value={d.unit} onChange={(v) => setD({ ...d, unit: v })} options={UNITS.filter((u) => units.includes(u.id)).map((u) => ({ value: u.id, label: u.label }))} />}</div> : <span className="rg-unit" />}
          <label className="lb rg-buy">{isKg ? 'Kirim, 1 kg' : 'Kirim narxi'}<MoneyInput ariaLabel="Kirim narxi" value={d.buy} onChange={(v) => setD({ ...d, buy: v })} cur={d.cur} onCur={setCur} usd={showUsd} rate={rate} /></label>
          <label className="lb rg-sell">{isKg ? 'Sotuv, 1 kg' : 'Sotuv narxi'}<MoneyInput ariaLabel="Sotuv narxi" value={d.sell} onChange={(v) => setD({ ...d, sell: v })} cur={d.cur} onCur={setCur} usd={showUsd} rate={rate} sell /></label>
          <div className={'rg-prof num' + (pf == null ? ' none' : pf < 0 ? ' neg' : '')}>
            <small>{sizeMode && d.perPrice ? 'Narx har biriga alohida' : 'Bittasidan foyda'}</small>
            <b>{pf == null ? '—' : (pf < 0 ? '−' : '+') + (d.cur === 'USD' ? fmtUsd(+Math.abs(pf).toFixed(2)) : money(Math.abs(pf)) + " so'm")}</b>
            {pf != null && d.cur === 'USD' && rate > 0 && <em>≈ {money(Math.abs(pf) * rate)} so'm</em>}
            {pf != null && num(d.buy) > 0 && <em>{Math.round((pf / num(d.buy)) * 100)}% ustama</em>}
          </div>
          <button className="btn rg-add hide-sm"><Icon name="plus" size={18} />Qo'shish</button>
        </div>
        {d.cur === 'USD' && (rate > 0
          ? <div className="usd-hint num"><span className="usd-dot">$</span>Narx dollarda. Kurs: 1 $ = <b>{money(rate)}</b> so'm. Kurs o'zgarsa, so'mdagi narx o'zi yangilanadi.</div>
          : <UsdRate compact />)}
        {vols && <VolBlock sets={kind.sizes} set={d.szSet} onSet={(id) => setD({ ...d, szSet: id })} v={{ q: d.sz, pr: d.szp }} onChange={(v) => setD({ ...d, sz: v.q, szp: v.pr })} cur={d.cur} rate={rate}
          was={(z) => { const e = products.find((p) => p.name.toLowerCase() === d.name.trim().toLowerCase() && p.size === z); return e ? d.cur === 'USD' ? { buy: String(usdBuy(e) || ''), sell: String(usdSell(e) || '') } : { buy: money(e.buy_price), sell: money(e.sell_price) } : null }}
          gain={(b, s) => { const x = num(b), y = num(s); return x > 0 && y > 0 ? (y < x ? '−' : '+') + (d.cur === 'USD' ? fmtUsd(+Math.abs(y - x).toFixed(2)) : money(Math.abs(y - x))) : '' }} />}
        {kind.pack && !vols && <button type="button" className="vol-o" onClick={() => setD({ ...d, vols: true, szSet: d.unit === 'kg' ? 'vazn' : 'hajm' })}><Icon name="plus" size={16} />Idishda keldimi? Hajmini tanlang: 0,5 l, 1 l, 1 kg</button>}
        {!volOn && d.unit === 'litr' && <p className="vol-n">"Litr" birligi quyib sotiladigan narsa uchun. Kola kabi idishda kelsa, yuqorida hajmini bosing: har hajmning o'z narxi va qoldig'i bo'ladi.</p>}
        {volOn && <button className="btn vol-add hide-sm"><Icon name="plus" size={18} />Ro'yxatga qo'shish</button>}
        {sizeMode && !kind.pack && (
          <div className="sz-block">
            <div className="sz-top">
              <b>{kind.variant} va soni</b><span className="muted">Kelganlariga sonini yozing. Har biri alohida qoldiq bo'ladi.</span>
              <div className="sz-sets" role="tablist">{kind.sizes.map((x) => <button type="button" key={x.id} role="tab" aria-selected={curSet?.id === x.id} className={'chip' + (curSet?.id === x.id ? ' on' : '')} onClick={() => setD({ ...d, szSet: x.id, sz: {} })}>{x.label}</button>)}</div>
            </div>
            <div className="sz-grid">
              {sizeList.map((z) => (
                <label key={z} className={'sz' + (parseNum(d.sz[z] ?? '') > 0 ? ' on' : '')}>
                  <span>{z}</span>
                  <input className="num" inputMode="numeric" placeholder="0" value={d.sz[z] ?? ''} onChange={(e) => setD({ ...d, sz: { ...d.sz, [z]: e.target.value } })} aria-label={`${z} soni`} />
                </label>
              ))}
              <label className="sz add"><span>Boshqa</span>
                <input placeholder={'+ ' + kind.variant.toLowerCase()} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); const v = e.currentTarget.value.trim().toUpperCase(); if (v && !sizeList.includes(v)) setD({ ...d, szx: [...d.szx, v] }); e.currentTarget.value = '' } }} aria-label={`Boshqa ${kind.variant.toLowerCase()} qo'shish`} />
              </label>
            </div>
            <label className="sw-row" style={{ margin: 0 }}>
              <span className="sw"><input type="checkbox" checked={d.perPrice} onChange={(e) => setD({ ...d, perPrice: e.target.checked })} /><i /></span>
              <span><b>Har biriga alohida narx</b><small>Masalan, 4/128 va 8/256 narxi har xil bo'lsa yoqing.</small></span>
            </label>
            {d.perPrice && sizeList.some((z) => parseNum(d.sz[z] ?? '') > 0) && (
              <div className="szp">
                <div className="szp-h"><span>{kind.variant}</span><span>Kirim narxi</span><span>Sotuv narxi</span></div>
                {sizeList.filter((z) => parseNum(d.sz[z] ?? '') > 0).map((z) => (
                  <div className="szp-r" key={z}>
                    <b>{z} <small className="num">× {d.sz[z]}</small></b>
                    <MoneyInput placeholder={d.buy || '0'} value={d.szp[z]?.buy ?? ''} onChange={(v) => setD({ ...d, szp: { ...d.szp, [z]: { sell: d.szp[z]?.sell ?? '', buy: v } } })} ariaLabel={`${z} kirim narxi`} cur={d.cur} usd={false} rate={rate} />
                    <MoneyInput placeholder={d.sell || '0'} value={d.szp[z]?.sell ?? ''} onChange={(v) => setD({ ...d, szp: { ...d.szp, [z]: { buy: d.szp[z]?.buy ?? '', sell: v } } })} ariaLabel={`${z} sotuv narxi`} cur={d.cur} usd={false} rate={rate} sell />
                  </div>
                ))}
              </div>
            )}
            {szSum > 0 && <div className="sz-sum num">Jami <b>{qty(szSum, d.unit)}</b> · {sizeList.filter((z) => parseNum(d.sz[z] ?? '') > 0).length} xil. <kbd>Enter</kbd> bosing yoki "Qo'shish".</div>}
          </div>
        )}
        {(info.fields.length > 0 || kind.expiry) && (
          <div className="xf">
            {info.fields.filter((f) => fieldOn(f, d.attrs)).map((f) => (
              <label className="lb" key={f.key}><span>{f.label}{f.suffix ? <span className="muted" style={{ fontWeight: 500 }}> ({f.suffix})</span> : null}</span>
                {f.opts
                  ? <span className="xf-seg">{f.opts.map((o) => <button type="button" key={o} className={d.attrs[f.key] === o ? 'on' : ''} onClick={() => setD({ ...d, attrs: { ...d.attrs, [f.key]: d.attrs[f.key] === o ? '' : o } })}>{o}</button>)}</span>
                  : <input className={'fld' + (f.num ? ' num' : '')} inputMode={f.num ? 'decimal' : undefined} value={d.attrs[f.key] ?? ''} placeholder={f.ph} onChange={(e) => setD({ ...d, attrs: { ...d.attrs, [f.key]: e.target.value } })} />}
              </label>
            ))}
            {kind.expiry && <label className="lb">Yaroqlilik muddati<DateField label="Yaroqlilik muddati" value={d.exp} onChange={(v) => setD({ ...d, exp: v })} /></label>}
          </div>
        )}
        <button className="btn big wide only-sm"><Icon name="plus" size={18} />Qo'shish</button>
        {match && !sizeMode && <div className="banner" style={{ background: 'var(--teal-l)', color: 'var(--teal-d)' }}><Icon name="check" />"{match.name}" bazada bor. Narx o'zi to'ldirildi, faqat sonini yozing.</div>}
        
      </form>

      <section className="card" style={{ overflow: 'hidden' }}>
        {!rows.length ? <div className="empty"><Icon name="box" size={32} />Qo'shilgan qatorlar shu yerda ko'rinadi</div> : (
          <div className="scroll-x">
            <table className="tbl stack">
              <thead><tr><th style={{ width: 60 }}>Rasm</th><th>Mahsulot</th><th>Tavsif</th><th style={{ textAlign: 'right' }}>Soni</th><th style={{ textAlign: 'right' }}>Kirim</th><th style={{ textAlign: 'right' }}>Sotuv</th><th style={{ textAlign: 'right' }}>Summa</th><th /></tr></thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    <td className="c-top"><Thumb p={{ name: r.name, photo_url: r.photo_url }} /></td>
                    <td className="c-top" style={{ flex: 1 }}><b>{r.name}</b> <span className={'tag ' + (r.product_id ? 'info' : 'warn')}>{r.product_id ? "Qoldiqqa qo'shiladi" : 'Yangi'}</span></td>
                    <td className={'muted ' + (r.size || r.color || r.expires_on || Object.keys(r.attrs ?? {}).length ? '' : 'c-hide')}>{[describe(kind, { size: r.size ?? null, color: r.color ?? null, attrs: r.attrs }), r.expires_on ? 'muddat: ' + expiryText(r.expires_on) : ''].filter(Boolean).join(' · ') || '—'}</td>
                    <td className="num" style={{ textAlign: 'right', fontWeight: 700 }}>{qty(r.qty, r.unit)}</td>
                    <td className="num muted" data-l="kirim" style={{ textAlign: 'right' }}>{r.buy ? money(r.buy) : '—'}</td>
                    <td className="num" data-l="sotuv" style={{ textAlign: 'right' }}>{money(r.sell)}{r.attrs?.usd_sell ? <span className="cur-tag">{fmtUsd(+r.attrs.usd_sell)}</span> : null}</td>
                    <td className="num c-end" style={{ textAlign: 'right', fontWeight: 700 }}>{money(r.qty * r.buy)}</td>
                    <td className="c-top"><button className="qb" style={{ border: 0, color: 'var(--red)' }} aria-label="O'chirish" onClick={() => setRows(rows.filter((_, j) => j !== i))}><Icon name="x" size={16} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="recv-foot">
          <div><b className="num">{rows.length}</b> ta qator. Kirim summasi: <b className="num" style={{ fontSize: 18 }}>{money(total)} so'm</b>
            {(sup || newSup) && <span className="muted num"> · {over ? <b className="bad">to'langan pul jamidan ko'p</b> : <>qarzga yoziladi: {money(total - parseMoney(paid))}</>}</span>}</div>
          <span className="recv-btns">
          {rows.length > 0 && <button className="btn sec" onClick={clearDraft}>Tozalash</button>}
          <button className="btn sec big" disabled={!rows.length || busy} onClick={() => saveAll(true)}><Icon name="printer" /><span>Saqlab, etiketka chiqarish</span></button>
          <button className="btn ok big" disabled={!rows.length || busy} onClick={() => saveAll()}>{busy ? 'Saqlanmoqda…' : <><Icon name="check" />Omborga saqlash</>}</button>
          </span>
        </div>
        {rows.length > 0 && <div className="muted" style={{ fontSize: 13, padding: '0 20px 14px', background: 'var(--blue-ll)' }}>Qatorlar avtomatik eslab qolinadi. Boshqa sahifaga o'tib qaytsangiz ham yo'qolmaydi. Omborga faqat "Omborga saqlash" bosilganda qo'shiladi.</div>}
      </section>
    </>
  )
}
