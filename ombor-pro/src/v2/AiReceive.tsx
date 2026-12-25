import { useEffect, useMemo, useState } from 'react'
import { Icon } from '../components/Icon'
import { api, errText } from '../lib/api'
import { money, parseMoney, UNITS } from '../lib/format'
import type { AiRecvItem, Contact, Product, ReceiveRow } from '../lib/types'
import { aiMode } from '../lib/ai'
import { useShop } from '../session'

// AI ajratgan kirim: foydalanuvchi tekshiradi, tuzatadi va bitta tugma bilan omborga saqlaydi
const norm = (s: string) => s.toLowerCase().replace(/[ʻʼ'`‘’]/g, "'").replace(/[^a-z0-9а-яё',.]+/gi, ' ').replace(/\s+/g, ' ').trim()
const UNIT_FIX: Record<string, string> = { kilo: 'kg', kilogramm: 'kg', 'to\'plam': 'toplam', gr: 'gramm', g: 'gramm', l: 'litr', m: 'metr', ta: 'dona' }
const unitOf = (u: string) => { const x = norm(u); const v = UNIT_FIX[x] ?? x; return UNITS.some((z) => z.id === v) ? v : 'dona' }

type Row = { name: string; qty: string; unit: string; buy: string; sell: string; pid: string | null; stock: number | null; on: boolean }

export function AiReceive({ data, onDone }: { data: { supplier?: string | null; items: AiRecvItem[] }; onDone: (msg: string) => void }) {
  const { shop, role, user } = useShop()
  const newOff = aiMode(shop, role, 'new') === 'off'
  const owner = role === 'owner'
  const [ps, setPs] = useState<Product[] | null>(null)
  const [sups, setSups] = useState<Contact[]>([])
  const [rows, setRows] = useState<Row[]>([])
  const [sup, setSup] = useState(data.supplier ?? '')
  const [paid, setPaid] = useState<'debt' | 'paid'>('debt')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    Promise.all([api.products(shop.id), api.contacts(shop.id, 'supplier').catch(() => [] as Contact[])]).then(([p, s]) => {
      setPs(p); setSups(s)
      setRows(data.items.map((it) => {
        const n = norm(it.name)
        const m = p.find((x) => norm(x.name) === n) ?? p.find((x) => norm(x.name).includes(n) || n.includes(norm(x.name)))
        return {
          name: m?.name ?? it.name, qty: String(it.qty ?? ''), unit: m?.unit ?? unitOf(it.unit ?? 'dona'),
          buy: it.buy ? money(it.buy) : m?.buy_price ? money(m.buy_price) : '',
          sell: it.sell ? money(it.sell) : m?.sell_price ? money(m.sell_price) : '',
          pid: m?.id ?? null, stock: m ? m.stock : null, on: true,
        }
      }))
    }).catch((e) => setErr(errText(e)))
  }, [shop.id])

  const set = (i: number, k: keyof Row, v: string | boolean) => setRows(rows.map((r, j) => j === i ? { ...r, [k]: v } : r))
  const act = rows.filter((r) => r.on)
  const bad = (r: Row) => !r.name.trim() || !(parseFloat(r.qty.replace(',', '.')) > 0) || !(parseMoney(r.sell) > 0)
  const total = act.reduce((a, r) => a + (parseFloat(r.qty.replace(',', '.')) || 0) * parseMoney(r.buy), 0)
  const supMatch = useMemo(() => sups.find((s) => norm(s.name) === norm(sup)) ?? null, [sups, sup])

  async function save() {
    if (!act.length) return setErr('Hech bir tovar tanlanmagan')
    if (act.some(bad)) return setErr("Sariq joylarni to'ldiring: soni va sotuv narxi kerak")
    if (newOff && act.some((r) => !r.pid)) return setErr("Yangi tovar ochish sizga o'chirilgan. «yangi» qatorlarni olib tashlang yoki tovarni Mahsulotlarda oching")
    setBusy(true); setErr('')
    try {
      let supplierId: string | null = supMatch?.id ?? null
      if (!supplierId && sup.trim()) supplierId = (await api.saveContact(shop.id, { kind: 'supplier', name: sup.trim(), phone: null })).id
      const out: ReceiveRow[] = act.map((r) => ({ product_id: r.pid, name: r.name.trim(), unit: r.unit, qty: parseFloat(r.qty.replace(',', '.')), buy: parseMoney(r.buy), sell: parseMoney(r.sell) }))
      await api.receive(shop.id, out, supplierId, supplierId && paid === 'paid' ? Math.round(total) : 0)
      await api.aiLog(shop.id, `Kirim: ${sup.trim() ? sup.trim() + ' · ' : ''}${out.length} tovar`, user.name).catch(() => {})
      onDone(`${out.length} ta tovar omborga qo'shildi` + (owner ? ` · ${money(Math.round(total))} so'm` : '') + (sup.trim() ? ` · ${sup.trim()}${owner && paid === 'debt' ? ' (qarzga)' : ''}` : ''))
    } catch (e) { setErr(errText(e)) } finally { setBusy(false) }
  }

  if (!ps) return <div className="rv-load">{err || 'Tovarlar tekshirilmoqda…'}</div>
  return (
    <div className="rv">
      <div className="rv-h"><Icon name="box" size={17} /><b>Yangi kirim</b><span className="num">{act.length} ta tovar</span></div>
      {rows.map((r, i) => (
        <div className={'rv-r' + (r.on ? '' : ' off') + (r.on && bad(r) ? ' bad' : '')} key={i}>
          <div className="rv-top">
            <label className="rv-ck"><input type="checkbox" checked={r.on} onChange={(e) => set(i, 'on', e.target.checked)} aria-label={r.name + ' qo\'shilsinmi'} /></label>
            <input className="rv-name" value={r.name} onChange={(e) => set(i, 'name', e.target.value)} aria-label="Tovar nomi" />
            {r.pid ? <span className="rv-tag old num">bor · {r.stock}</span> : <span className="rv-tag new">yangi</span>}
          </div>
          {r.on && <div className="rv-f">
            <label><small>Soni</small><span className="rv-in"><input className="num" inputMode="decimal" value={r.qty} onChange={(e) => set(i, 'qty', e.target.value)} /><em>{UNITS.find((u) => u.id === r.unit)?.label ?? r.unit}</em></span></label>
            {owner && <label><small>Kelish</small><input className="num" inputMode="numeric" value={r.buy} placeholder="0" onChange={(e) => set(i, 'buy', e.target.value.replace(/\D/g, '') ? money(parseMoney(e.target.value)) : '')} /></label>}
            <label className={!(parseMoney(r.sell) > 0) ? 'need' : ''}><small>Sotuv</small><input className="num" inputMode="numeric" value={r.sell} placeholder="yozing" onChange={(e) => set(i, 'sell', e.target.value.replace(/\D/g, '') ? money(parseMoney(e.target.value)) : '')} /></label>
          </div>}
        </div>
      ))}
      <div className="rv-sup">
        <label><small>Kimdan keldi</small><input value={sup} onChange={(e) => setSup(e.target.value)} placeholder="Ta'minotchi (ixtiyoriy)" list="rv-sups" /></label>
        <datalist id="rv-sups">{sups.map((s) => <option key={s.id} value={s.name} />)}</datalist>
        {sup.trim() && owner && <div className="rv-pay" role="radiogroup" aria-label="To'lov">{([['debt', 'Qarzga'], ['paid', "To'landi"]] as const).map(([k, l]) => <button key={k} role="radio" aria-checked={paid === k} className={paid === k ? 'on' : ''} onClick={() => setPaid(k)}>{l}</button>)}</div>}
        {sup.trim() && !supMatch && <span className="rv-hint">Yangi ta'minotchi qo'shiladi</span>}
      </div>
      {err && <div className="rv-err">{err}</div>}
      <div className="rv-f2">
        {owner && <span className="num">Jami: <b>{money(Math.round(total))} so'm</b></span>}
        <button className="btn ok" disabled={busy || !act.length} onClick={save}><Icon name="check" size={18} />{busy ? 'Saqlanmoqda…' : 'Omborga saqlash'}</button>
      </div>
    </div>
  )
}
