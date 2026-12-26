import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ContactForm } from '../components/ContactForm'
import { Icon } from '../components/Icon'
import { Stat } from '../components/Stat'
import { Empty } from '../components/Empty'
import { useToast } from '../components/Toast'
import { api, errText } from '../lib/api'
import { formatPhone, initials, matchPerson, money, phoneDigits, qty } from '../lib/format'
import type { Contact, CustomerStat, HistoryRow } from '../lib/types'
import { useShop } from '../session'
import { bonusCfg, GOLD, level, SILVER } from '../lib/bonus'

type Seg = 'all' | 'loyal' | 'new' | 'lost'
const SEGS: [Seg, string, (c: CustomerStat) => boolean][] = [
  ['all', 'Hammasi', () => true],
  ['loyal', 'Doimiy', (c) => c.visits >= 10],
  ['new', 'Yangi', (c) => c.visits <= 3],
  ['lost', 'Uzoq kelmagan', (c) => c.visits > 0 && c.last >= 30],
]
const ago = (d: number) => d >= 999 ? "hali xarid yo'q" : d === 0 ? 'bugun' : d === 1 ? 'kecha' : d < 30 ? `${d} kun oldin` : `${Math.floor(d / 30)} oy oldin`
const dm = (iso: string) => { const [d, t = ''] = iso.replace(' ', 'T').split('T'); const [, m, dd] = d.split('-'); return `${+dd}.${m} ${t.slice(0, 5)}` }

export function Customers() {
  const { shop, role, reload } = useShop()
  const toast = useToast()
  const [seg, setSeg] = useState<Seg>('all')
  const [q, setQ] = useState('')
  const [data, setData] = useState<CustomerStat[] | null>(null)
  const [err, setErr] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const [form, setForm] = useState<CustomerStat | 'new' | null>(null)
  const [bon, setBon] = useState(() => bonusCfg(shop))
  const saved = bonusCfg(shop), dirty = bon.on !== saved.on || (bon.on && (bon.base !== saved.base || bon.silver !== saved.silver || bon.gold !== saved.gold))
  const [saving, setSaving] = useState(false)
  async function saveBonus() {
    setSaving(true)
    try { await api.saveSettings(shop.id, { bonus: bon }); await reload(); toast(bon.on ? 'Bonus dasturi saqlandi' : "Bonus dasturi o'chirildi") } catch (e) { toast(errText(e), 'err') } finally { setSaving(false) }
  }
  const load = () => {
    setErr('')
    return api.v2Customers(shop.id).then(setData).catch((e) => setErr(errText(e)))
  }
  useEffect(() => { load() }, [shop.id])
  const cs = useMemo(() => data ?? [], [data])
  const open = cs.find((c) => c.id === openId) ?? null
  const list = useMemo(() => cs.filter(SEGS.find((s) => s[0] === seg)![2]).filter((c) => matchPerson(c, q)).sort((a, b) => b.spent - a.spent), [cs, seg, q])
  const now = new Date()
  const monthStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`
  const newMonth = cs.filter((c) => c.since >= monthStart).length
  const back = cs.filter((c) => c.last < 30 && c.visits > 1).length
  const totalVisits = cs.reduce((a, c) => a + c.visits, 0)
  const totalSpent = cs.reduce((a, c) => a + c.spent, 0)

  return (
    <>
      <div className="head">
        <Link className="back" to="/menyu" aria-label="Orqaga"><Icon name="back" size={22} /></Link>
        <div><h1>Mijozlar</h1><div className="sub">Kim qancha xarid qilgan va kimda qarz bor</div></div>
        <div className="head-acts"><button className="btn ok" onClick={() => setForm('new')}><Icon name="plus" size={18} />Yangi mijoz</button></div>
      </div>

      {err && <div className="banner err"><Icon name="alert" />{err}<button className="btn sec" style={{ marginLeft: 'auto' }} onClick={load}>Qayta yuklash</button></div>}

      <div className="stats">
        <Stat icon="users" label="Jami mijoz" value={cs.length} sub={`shu oy +${newMonth} yangi`} />
        <Stat icon="star" tone="teal" label="Qaytib kelganlar" value={(cs.length ? Math.round(back / cs.length * 100) : 0) + '%'} sub={`${back} kishi 30 kun ichida`} />
        <Stat icon="wallet" tone="gold" label="Mijozlardagi bonus" value={money(cs.reduce((a, c) => a + c.bonus, 0))} sub={saved.on ? "so'm, keyingi xaridda yechiladi" : "bonus dasturi o'chiq"} />
        <Stat icon="cart" label="O'rtacha xarid" value={money(totalVisits ? Math.round(totalSpent / totalVisits / 1000) * 1000 : 0)} sub="so'm bir kelganda" />
      </div>

      <section className="bonus-prog">
        <div className="bp-t"><b>Bonus dasturi</b><span>Mijoz har xariddan pulning bir qismini bonus qilib oladi va keyingi safar shu bonus bilan to'laydi. Qarzga olingan qismiga bonus yozilmaydi.</span></div>
        <label className="sw"><input type="checkbox" checked={bon.on} disabled={role !== 'owner'} aria-label="Bonus dasturini yoqish" onChange={(e) => setBon({ ...bon, on: e.target.checked })} /><i /></label>
        {bon.on && <div className="bp-lv">
          {([['base', 'Oddiy', 'boshlang\'ich'], ['silver', 'Kumush', '1,5 mln dan'], ['gold', 'Oltin', '5 mln dan']] as const).map(([k, n, h]) => (
            <div key={k} className={'lv ' + k}>
              <span className="lv-ic"><Icon name="star" size={16} /></span>
              <div><b>{n}</b><small>{h}</small></div>
              <span className="lv-p num">{role === 'owner' && <button aria-label={n + ': kamaytirish'} onClick={() => setBon({ ...bon, [k]: Math.max(0, bon[k] - 1) })}>−</button>}{bon[k]}%{role === 'owner' && <button aria-label={n + ": ko'paytirish"} onClick={() => setBon({ ...bon, [k]: Math.min(10, bon[k] + 1) })}>+</button>}</span>
            </div>
          ))}
        </div>}
        {dirty && role === 'owner' && <button className="btn" disabled={saving} onClick={saveBonus}>Saqlash</button>}
      </section>

      <section className="card" style={{ overflow: 'hidden' }}>
        <div className="toolbar" style={{ padding: '14px 16px', borderBottom: '1px solid var(--line)' }}>
          <span className="search grow"><Icon name="search" /><input className="fld" placeholder="Ism yoki telefon" value={q} onChange={(e) => setQ(e.target.value)} /></span>
          <div className="seg-chips">{SEGS.map(([k, l, f]) => <button key={k} className={'chip' + (seg === k ? ' on' : '')} onClick={() => setSeg(k)}>{l} <span className="num">{cs.filter(f).length}</span></button>)}</div>
        </div>
        <div className="scroll-x"><table className="tbl stack cust-tbl">
          <thead><tr><th>Mijoz</th><th style={{ textAlign: 'right' }}>Xaridlar</th><th style={{ textAlign: 'right' }}>Jami xarid</th><th style={{ textAlign: 'right' }}>Bonus</th><th>Oxirgi marta</th><th /></tr></thead>
          <tbody>{list.map((c) => { const l = level(c); return (
            <tr key={c.id} onClick={() => setOpenId(c.id)} style={{ cursor: 'pointer' }}>
              <td className="c-main"><span className="cu"><span className={'cu-av ' + l.id}>{initials(c.name)}</span><span><button className="cu-open" onClick={() => setOpenId(c.id)}>{c.name}</button><small className="num">{formatPhone(c.phone) || "telefon yo'q"}</small></span></span></td>
              <td className="num" data-l="xarid" style={{ textAlign: 'right' }}>{c.visits} marta</td>
              <td className="num" data-l="jami" style={{ textAlign: 'right', fontWeight: 700 }}>{money(c.spent)}</td>
              <td className="num" data-l="bonus" style={{ textAlign: 'right' }}>{c.bonus ? money(c.bonus) : <span className="muted">0</span>}</td>
              <td data-l="oxirgi"><span className={c.last >= 30 ? 'tag bad' : c.last <= 1 ? 'tag ok' : 'muted'}>{ago(c.last)}</span></td>
              <td className="c-end" style={{ textAlign: 'right' }}>{c.debt > 0 && <span className="tag bad num">qarz {money(c.debt)}</span>}</td>
            </tr>
          ) })}</tbody>
        </table></div>
        {data === null && !err && <div className="pad muted">Yuklanmoqda…</div>}
        {data !== null && cs.length === 0 && <Empty icon="users" title="Hali mijoz yo'q" text="Birinchi mijozni «Yangi mijoz» tugmasi bilan qo'shing." />}
        {cs.length > 0 && list.length === 0 && <div className="pad muted">Bunday mijoz topilmadi</div>}
      </section>

      {open && <CustDrawer c={open} shopId={shop.id} shopName={shop.name} onEdit={() => setForm(open)} onClose={() => setOpenId(null)} />}
      {form && <ContactForm id={form === 'new' ? undefined : form.id} kind="customer" onClose={() => setForm(null)} onSaved={async () => { setForm(null); await load() }} />}
    </>
  )
}

function CustDrawer({ c, shopId, shopName, onEdit, onClose }: { c: CustomerStat; shopId: string; shopName: string; onEdit: () => void; onClose: () => void }) {
  const l = level(c)
  const next = l.id === 'base' ? SILVER : l.id === 'silver' ? GOLD : 0
  const [hist, setHist] = useState<HistoryRow[] | null>(null)
  const [histErr, setHistErr] = useState('')
  useEffect(() => {
    const contact: Contact = { id: c.id, kind: 'customer', name: c.name, phone: c.phone, balance: c.debt }
    api.history(shopId, contact).then(setHist).catch((e) => setHistErr(errText(e)))
  }, [shopId, c])
  return (
    <div className="overlay" onClick={onClose}>
      <div className="drawer cust-dr" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={c.name}>
        <div className="head"><h2>{c.name}</h2><button className="qb sp" style={{ border: 0 }} aria-label="Yopish" onClick={onClose}><Icon name="x" /></button></div>
        <div className={'loy-card ' + l.id}>
          <div className="lc-top"><span>{shopName}</span><span className="lc-lv"><Icon name="star" size={14} />{l.name}</span></div>
          <div className="lc-bal"><small>Bonus hisobi</small><b className="num">{money(c.bonus)} so'm</b></div>
          <div className="lc-bot num"><span>{c.name}</span><span>{formatPhone(c.phone)}</span></div>
        </div>
        {next > 0 && <div className="lv-next">
          <div className="num"><span>{l.id === 'base' ? 'Kumush' : 'Oltin'} darajagacha</span><b>{money(Math.max(0, next - c.spent))} so'm qoldi</b></div>
          <div className="bar"><i style={{ width: Math.min(100, c.spent / next * 100) + '%' }} /></div>
        </div>}
        <div className="cd-stats num">
          <span><small>Xaridlar</small><b>{c.visits}</b></span>
          <span><small>Jami</small><b>{c.spent >= 1000000 ? qty(Math.round(c.spent / 100000) / 10) + ' mln' : money(c.spent)}</b></span>
          <span><small>O'rtacha</small><b>{c.visits ? `${money(Math.round(c.spent / c.visits / 1000))} ming` : '—'}</b></span>
          <span><small>Qarz</small><b style={{ color: c.debt ? 'var(--red)' : undefined }}>{c.debt ? money(c.debt) : "yo'q"}</b></span>
        </div>
        <div className="row cd-acts">
          {c.phone && <a className="btn sec" href={'tel:+' + phoneDigits(c.phone)}><Icon name="phone" size={18} />Qo'ng'iroq</a>}
          {c.phone && <a className="btn sec" href={'sms:+' + phoneDigits(c.phone)}><Icon name="send" size={18} />SMS</a>}
          <Link className="btn sec" to={'/qarzlar?id=' + c.id}><Icon name="handcoin" size={18} />Qarz daftari</Link>
          <button className="btn sec" onClick={onEdit}><Icon name="edit" size={18} />Tahrirlash</button>
        </div>
        <div>
          <h2 style={{ fontSize: 16, marginBottom: 8 }}>Qarz va to'lovlar</h2>
          {histErr && <div className="muted">{histErr}</div>}
          {hist === null && !histErr && <div className="muted">Yuklanmoqda…</div>}
          {hist !== null && hist.length === 0 && <div className="muted">Hali qarz yoki to'lov yo'q</div>}
          {(hist ?? []).map((r, i) => (
            <div className="cd-buy" key={i}>
              <span className="num cb-d">{dm(r.at)}</span>
              <div style={{ flex: 1, minWidth: 0 }}><div className="cb-n">{r.text}</div></div>
              <b className="num" style={{ color: r.amount < 0 ? undefined : 'var(--red)' }}>{r.amount < 0 ? '−' : '+'}{money(Math.abs(r.amount))}</b>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
