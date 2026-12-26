import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { api, errText } from '../lib/api'
import type { Product } from '../lib/types'
import { money, parseMoney } from '../lib/format'
import { internalCode, resolveScan } from '../lib/barcode'
import { codeFits, LABEL_CSS, LABEL_SIZES, labelHtml, labelPrefs, printLabels, saveLabelPrefs, type LabelItem, type LabelPrefs } from '../lib/label'
import { beep, useScanner } from '../lib/scanner'
import { useShop } from '../session'
import { ProductsHeader } from '../components/ProductsTabs'
import { Icon } from '../components/Icon'
import { Thumb } from '../components/Thumb'
import { Empty } from '../components/Empty'
import { useToast } from '../components/Toast'

interface Row { key: string; item: LabelItem; n: number; p?: Product }
const toItem = (p: Product): LabelItem => ({ name: p.name, sub: [p.size, p.color].filter(Boolean).join(', '), price: p.sell_price, perKg: p.is_weighed, code: p.barcode })
const MAX = 500
const LABEL_FS = [[85, 'Kichik'], [100, "O'rtacha"], [120, 'Katta']] as const

// Narx etiketkasi: tovarni tanlang yoki o'zingiz yozing, soni va o'lchamini belgilang, chiqaring
export function Labels() {
  const { shop, role } = useShop()
  const owner = role === 'owner'
  const toast = useToast()
  const loc = useLocation()
  const [items, setItems] = useState<Product[]>([])
  const [rows, setRows] = useState<Row[]>([])
  const [cur, setCur] = useState('')
  const [q, setQ] = useState('')
  const [tab, setTab] = useState<'pick' | 'own'>('pick')
  const [own, setOwn] = useState({ name: '', price: '', code: '', n: '1', save: true })
  const [pref, setPref] = useState<LabelPrefs>(labelPrefs)
  const [custom, setCustom] = useState(() => { const p = labelPrefs(); return !LABEL_SIZES.some((s) => s.w === p.w && s.h === p.h) })
  const [busy, setBusy] = useState(false)
  const took = useRef(false)

  useEffect(() => {
    api.products(shop.id).then((l) => {
      setItems(l)
      const want = (loc.state as { labels?: Record<string, number> } | null)?.labels
      if (want && !took.current) { took.current = true; setRows(l.filter((p) => want[p.id]).map((p) => ({ key: p.id, item: toItem(p), n: Math.min(MAX, Math.max(1, Math.round(want[p.id]))), p }))) }
    }).catch((e) => toast(errText(e), 'err'))
  }, [shop.id, loc.state, toast])

  const set = (x: Partial<LabelPrefs>) => { const n = { ...pref, ...x }; setPref(n); saveLabelPrefs(n) }
  const add = (p: Product) => { setRows((l) => l.some((r) => r.key === p.id) ? l.map((r) => r.key === p.id ? { ...r, n: Math.min(MAX, r.n + 1) } : r) : [...l, { key: p.id, item: toItem(p), n: 1, p }]); setCur(p.id) }
  const count = (key: string, n: number) => setRows((l) => l.map((r) => r.key === key ? { ...r, n: Math.max(0, Math.min(MAX, n)) } : r))
  useScanner((code) => { const r = resolveScan(code, items); if (r) { beep(); add(r.product) } else { beep(false); setTab('own'); setOwn((o) => ({ ...o, code })) } }, true)

  const found = useMemo(() => { const s = q.trim().toLowerCase(); return items.filter((p) => !s || p.name.toLowerCase().includes(s) || p.barcode?.includes(s)) }, [items, q])
  const total = rows.reduce((a, r) => a + r.n, 0)
  const noCode = rows.filter((r) => !r.item.code)
  const draft: LabelItem | null = tab === 'own' && (own.name || own.price) ? { name: own.name, price: parseMoney(own.price), code: own.code || '2000000000008' } : null
  const shown: LabelItem = draft ?? (rows.find((r) => r.key === cur) ?? rows[0])?.item ?? { name: 'Tovar nomi', price: 25000, code: '2000000000008' }
  const tight = pref.code && rows.some((r) => r.item.code && !codeFits(r.item.code, pref))
  const size = LABEL_FS.find((x) => x[0] === pref.fs)?.[1]
  const zoom = Math.min(1.7, 300 / (pref.w * 96 / 25.4))

  async function genCodes() {
    setBusy(true)
    try {
      const taken = new Set(items.map((p) => p.barcode).filter(Boolean) as string[])
      const next = [...rows]
      for (let i = 0; i < next.length; i++) if (!next[i].item.code) {
        const code = internalCode(taken); taken.add(code)
        const p = next[i].p ? await api.saveProduct(shop.id, { ...next[i].p!, barcode: code }) : undefined
        next[i] = { ...next[i], p, item: { ...next[i].item, code } }
      }
      setRows(next); setItems(await api.products(shop.id)); toast(`${noCode.length} ta tovarga shtrix-kod berildi`)
    } catch (e) { toast(errText(e), 'err') } finally { setBusy(false) }
  }

  async function addOwn(e: React.FormEvent) {
    e.preventDefault()
    const name = own.name.trim(), price = parseMoney(own.price), n = Math.max(1, Math.min(MAX, Number(own.n) || 1))
    if (!name) return toast('Tovar nomini yozing', 'err')
    if (!price) return toast('Narxini yozing', 'err')
    const typed = own.code.trim(), same = typed ? items.find((p) => p.barcode === typed) : undefined
    if (same) return toast(`Bu kod "${same.name}" tovarida bor. Uni ro'yxatdan tanlang.`, 'err')
    setBusy(true)
    try {
      const code = typed || internalCode(new Set(items.map((p) => p.barcode).filter(Boolean) as string[]))
      let p: Product | undefined
      if (owner && own.save) { p = await api.saveProduct(shop.id, { name, barcode: code, sell_price: price, buy_price: 0, stock: 0, min_stock: 0, unit: 'dona' }); setItems(await api.products(shop.id)) }
      const key = p?.id ?? 'q' + code
      setRows((l) => [...l, { key, n, p, item: { name, price, code } }]); setCur(key)
      setOwn({ ...own, name: '', price: '', code: '', n: '1' })
      toast(p ? "Ro'yxatga va mahsulotlarga qo'shildi" : "Ro'yxatga qo'shildi")
    } catch (x) { toast(errText(x), 'err') } finally { setBusy(false) }
  }

  return (
    <>
      <ProductsHeader sub="Tovarga yopishtiriladigan narx yorlig'i: nomi, narxi va shtrix-kodi" />
      <style>{LABEL_CSS}</style>
      <div className="lb-cols">
        <section className="card lb-src">
          <nav className="tabs" aria-label="Qanday qo'shiladi"><button className={tab === 'pick' ? 'on' : ''} onClick={() => setTab('pick')}>Ro'yxatdan</button><button className={tab === 'own' ? 'on' : ''} onClick={() => setTab('own')}>O'zim yozaman</button></nav>
          {tab === 'pick' ? <>
            <div className="search"><Icon name="search" /><input className="fld" placeholder="Nomi yoki shtrix-kod" aria-label="Tovar qidirish" value={q} onChange={(e) => setQ(e.target.value)} /></div>
            <div className="lb-list">
              {found.map((p) => { const r = rows.find((x) => x.key === p.id); return (
                <button key={p.id} className={r ? 'on' : ''} onClick={() => add(p)}>
                  <Thumb p={p} size={40} /><span><b>{p.name}</b><small className="num">{p.barcode ?? "shtrix-kodi yo'q"}</small></span><b className="num">{money(p.sell_price)}</b>{r ? <i className="num">{r.n}</i> : <i><Icon name="plus" size={14} /></i>}
                </button>) })}
              {!found.length && <Empty icon="search" title={items.length ? 'Topilmadi' : "Hali tovar yo'q"} text={'"O\'zim yozaman" bo\'limida nomi va narxini yozib ham chiqarsa bo\'ladi.'} />}
            </div>
          </> : (
            <form className="lb-own" onSubmit={addOwn}>
              <label className="lb">Tovar nomi<input className="fld" value={own.name} onChange={(e) => setOwn({ ...own, name: e.target.value })} placeholder="Masalan: Eveline krem" /></label>
              <div className="grid2">
                <label className="lb">Narxi, so'm<input className="fld num" inputMode="numeric" value={own.price} onChange={(e) => setOwn({ ...own, price: e.target.value.replace(/\D/g, '') ? money(parseMoney(e.target.value)) : '' })} placeholder="25 000" /></label>
                <label className="lb">Nechta<input className="fld num" inputMode="numeric" value={own.n} onChange={(e) => setOwn({ ...own, n: e.target.value.replace(/\D/g, '') })} /></label>
              </div>
              <label className="lb">Shtrix-kod<input className="fld num" data-scan="1" value={own.code} onChange={(e) => setOwn({ ...own, code: e.target.value.replace(/[^\x20-\x7e]/g, '').slice(0, 20) })} placeholder="Skanerlang yoki bo'sh qoldiring" /><small className="muted">Bo'sh qolsa, dastur o'zi yangi kod beradi.</small></label>
              {owner && <label className="sw-row"><span className="sw"><input type="checkbox" checked={own.save} onChange={(e) => setOwn({ ...own, save: e.target.checked })} /><i /></span><span><b>Mahsulotlarga ham qo'shilsin</b><small>Shunda kassada skanerlaganda nomi va narxi chiqadi.</small></span></label>}
              <button className="btn big wide" disabled={busy}><Icon name="plus" />Ro'yxatga qo'shish</button>
            </form>
          )}
        </section>

        <section className="card lb-out">
          <div className="lb-stage"><div className="lb-paper" style={{ zoom }} dangerouslySetInnerHTML={{ __html: labelHtml(shown, shop.name, pref) }} /><small className="muted num">{pref.w} × {pref.h} mm</small></div>
          {noCode.length > 0 && pref.code && <div className="banner"><Icon name="alert" /><span style={{ flex: 1 }}>{noCode.length} ta tovarda shtrix-kod yo'q.</span>{owner && <button className="btn sec" style={{ minHeight: 38 }} disabled={busy} onClick={genCodes}>Kod berish</button>}</div>}
          {tight && <div className="banner"><Icon name="alert" /><span>Bu o'lchamga shtrix-kod zich tushadi, skaner o'qimasligi mumkin. Kattaroq qog'oz tanlang.</span></div>}
          {rows.length ? <div className="lb-rows">
            {rows.map((r) => (
              <div key={r.key} className={r.key === cur ? 'on' : ''} onClick={() => { setCur(r.key); setTab('pick') }}>
                <span><b>{r.item.name}</b><small className="num">{money(r.item.price)} so'm</small></span>
                <button className="qb" aria-label={r.item.name + ' kamaytirish'} onClick={(e) => { e.stopPropagation(); if (r.n <= 1) setRows(rows.filter((x) => x.key !== r.key)); else count(r.key, r.n - 1) }}><Icon name={r.n <= 1 ? 'trash' : 'minus'} size={14} /></button>
                <input className="num" aria-label={r.item.name + ' soni'} inputMode="numeric" value={r.n || ''} onClick={(e) => e.stopPropagation()} onChange={(e) => count(r.key, Number(e.target.value.replace(/\D/g, '')))} />
                <button className="qb" aria-label={r.item.name + " ko'paytirish"} onClick={(e) => { e.stopPropagation(); count(r.key, r.n + 1) }}><Icon name="plus" size={14} /></button>
              </div>
            ))}
          </div> : <p className="lb-hint">Ro'yxatdan tovarni bosing yoki skanerlang. Tanlaganlaringiz shu yerda yig'iladi.</p>}
          <button className={'btn ok big wide lb-go' + (total ? ' has' : '')} disabled={!total || busy} onClick={() => void printLabels(rows.filter((r) => r.n > 0), shop.name, pref)}><Icon name="printer" />{total ? `${total} ta etiketka chiqarish` : 'Etiketka chiqarish'}</button>
          <details className="lb-opt"><summary><span>Qog'oz va ko'rinishi</span><b className="num">{pref.w} × {pref.h} mm{size ? ', ' + size.toLowerCase() : ''}</b><Icon name="chev" size={16} /></summary><div className="lb-set">
            <div className="lb">Qog'oz o'lchami
              <div className="row" style={{ gap: 6 }}>
                {LABEL_SIZES.map((s) => <button key={s.w + 'x' + s.h} type="button" className={'chip' + (!custom && pref.w === s.w && pref.h === s.h ? ' on' : '')} onClick={() => { setCustom(false); set(s) }}>{s.w} × {s.h}</button>)}
                <button type="button" className={'chip' + (custom ? ' on' : '')} onClick={() => setCustom(true)}>Boshqa</button>
              </div>
            </div>
            {custom && <div className="grid2">{(['w', 'h'] as const).map((k) => <label key={k} className="lb">{k === 'w' ? 'Eni, mm' : "Bo'yi, mm"}<input className="fld num" type="number" min={15} max={110} defaultValue={pref[k]} onChange={(e) => { const v = Number(e.target.value); if (v >= 15 && v <= 110) set({ [k]: v }) }} /></label>)}</div>}
            <div className="lb">Harflar<div className="row" style={{ gap: 6 }}>{LABEL_FS.map(([v, t]) => <button key={v} type="button" className={'chip' + (pref.fs === v ? ' on' : '')} onClick={() => set({ fs: v })}>{t}</button>)}</div></div>
            <div className="row" style={{ gap: 6 }}>
              {([['shop', "Do'kon nomi"], ['name', 'Tovar nomi'], ['price', 'Narxi'], ['cur', "so'm"], ['code', 'Shtrix-kod']] as const).map(([k, t]) => <button key={k} type="button" aria-pressed={pref[k]} className={'chip lb-tg' + (pref[k] ? ' sel' : '')} onClick={() => set({ [k]: !pref[k] })}>{pref[k] && <Icon name="check" size={14} />}{t}</button>)}
            </div>
          </div></details>
        </section>
      </div>
    </>
  )
}
