import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, errText } from '../lib/api'
import { bonusCfg, GOLD, level, SILVER } from '../lib/bonus'
import { dateOf, formatPhone, initials, matchPerson, money, phoneDigits, qty, timeOf, tint } from '../lib/format'
import { useFresh } from '../lib/fresh'
import { PAY_NAME } from '../lib/pay'
import { v2On } from '../lib/plan'
import { useShop } from '../session'
import { ask } from '../components/Ask'
import { ContactForm } from '../components/ContactForm'
import { Empty } from '../components/Empty'
import { Icon } from '../components/Icon'
import { PageHead } from '../components/PageHead'
import { Stat } from '../components/Stat'
import { useToast } from '../components/Toast'
import { useGo } from './Switch'
import { canDo, type CustCard, type CustRow } from './types'

type Seg = 'all' | 'debt' | 'loyal' | 'new' | 'lost' | 'arch'
const SEGS: [Seg, string, (c: Row) => boolean][] = [
  ['all', 'Hammasi', () => true], ['debt', 'Qarzi bor', (c) => c.debt > 0], ['loyal', 'Doimiy', (c) => c.visits >= 10], ['new', 'Yangi', (c) => c.visits <= 3], ['lost', 'Uzoq kelmagan', (c) => c.visits > 0 && c.last >= 30], ['arch', 'Arxiv', () => true],
]
/** shop: qaysi filialdagi yozuv; at: shu odam bor filiallar nomi */
interface Row extends CustRow { shop: string; at: string[] }
const ago = (d: number) => d >= 999 ? "hali xarid yo'q" : d <= 0 ? 'bugun' : d === 1 ? 'kecha' : d < 30 ? `${d} kun oldin` : `${Math.floor(d / 30)} oy oldin`
const Face = ({ c, size = 42 }: { c: { name: string; photo_url?: string | null }; size?: number }) => <span className="dbt-av" style={{ background: tint(c.name), width: size, height: size, fontSize: size / 2.9 }}>{c.photo_url ? <img src={c.photo_url} alt="" /> : initials(c.name)}</span>

/** Bir biznes ichida bir xil telefon bitta odam hisoblanadi */
function merge(l: Row[]): Row[] {
  const m = new Map<string, Row>()
  for (const c of l) { const d = c.phone ? phoneDigits(c.phone) : '', k = d.length === 12 ? d : c.id, o = m.get(k); if (!o) m.set(k, { ...c }); else { const x = c.spent > o.spent ? c : o; m.set(k, { ...x, photo_url: o.photo_url ?? c.photo_url, visits: o.visits + c.visits, spent: o.spent + c.spent, debt: o.debt + c.debt, bonus: o.bonus + c.bonus, last: Math.min(o.last, c.last), since: o.since < c.since ? o.since : c.since, at: [...o.at, ...c.at] }) } }
  return [...m.values()]
}

export function Customers() {
  const { shop, all, branches } = useShop(), [sp, setSp] = useSearchParams()
  const [seg, setSeg] = useState<Seg>('all'), [q, setQ] = useState(''), [data, setData] = useState<Row[] | null>(null), [err, setErr] = useState(''), [form, setForm] = useState<string | null>(null)
  const v2 = v2On(shop), arch = seg === 'arch', ids = (all ? branches : branches.filter((b) => b.shop.id === shop.id)).map((b) => b.shop)
  const key = ids.map((x) => x.id).join(',')
  const load = useCallback(async (quiet?: boolean) => {
    try { const l = await Promise.all(ids.map((h) => api.net.customers(h.id, arch).then((r) => r.map((c) => ({ ...c, shop: h.id, at: [h.name] }))))); setData(merge(l.flat())); setErr('') } catch (e) { if (!quiet) setErr(errText(e)) }
  }, [key, arch])
  useEffect(() => { setData(null); void load() }, [load]); useFresh(() => load(true))
  const cs = data ?? [], open = cs.find((c) => c.id === sp.get('id')) ?? null, show = (id: string | null) => setSp(id ? { id } : {}, { replace: !id })
  const list = useMemo(() => cs.filter(SEGS.find((s) => s[0] === seg)![2]).filter((c) => matchPerson(c, q)).sort((a, b) => b.spent - a.spent || a.name.localeCompare(b.name)), [cs, seg, q])
  const m0 = new Date().toISOString().slice(0, 7), fresh = cs.filter((c) => c.since.slice(0, 7) === m0 && c.visits > 0).length, back = cs.filter((c) => c.last < 30 && c.visits > 1).length, vis = cs.reduce((a, c) => a + c.visits, 0), sum = (k: 'spent' | 'debt' | 'bonus') => cs.reduce((a, c) => a + c[k], 0)
  return (
    <>
      <PageHead title="Mijozlar" back="/menyu" sub={all ? 'Hamma filialdagi mijozlar birga' : 'Kim nima oladi, qancha xarid qilgan va kimda qarz bor'}>{!all && <button className="btn" onClick={() => setForm('')}><Icon name="plus" size={18} />Yangi mijoz</button>}</PageHead>
      {err && <div className="banner err"><Icon name="alert" /><span style={{ flex: 1 }}>{err}</span><button className="btn sec" onClick={() => void load()}>Qayta yuklash</button></div>}
      {!arch && <div className="stats">
        <Stat icon="users" label="Jami mijoz" value={cs.length} sub={fresh ? `shu oy ${fresh} ta yangi` : 'shu oy yangisi yo\'q'} />
        <Stat icon="star" tone="teal" label="Qaytib kelganlar" value={back} sub="oxirgi 30 kunda" />
        <Stat icon="cart" label="O'rtacha xarid" value={money(vis ? Math.round(sum('spent') / vis) : 0)} sub="so'm, bir kelganda" />
        <Stat icon="handcoin" tone={sum('debt') > 0 ? 'red' : 'teal'} label="Mijozlar qarzi" value={money(sum('debt'))} sub={`${cs.filter((c) => c.debt > 0).length} ta mijozda`} />
      </div>}
      {v2 && !all && !arch && <Bonus total={sum('bonus')} />}
      <div className="toolbar dbt-bar"><span className="search grow"><Icon name="search" /><input className="fld" placeholder="Ism yoki telefon" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Mijoz qidirish" /></span>
        <div className="seg-chips">{SEGS.map(([k, l, f]) => <button key={k} className={'chip' + (seg === k ? ' on' : '')} aria-pressed={seg === k} onClick={() => setSeg(k)}>{l}{!arch && k !== 'arch' && <span className="num"> {cs.filter(f).length}</span>}</button>)}</div></div>
      {!data ? !err && <div className="skel" style={{ height: 260 }} /> : !list.length ? <div className="card"><Empty icon="users" title={arch ? 'Arxiv bo\'sh' : cs.length ? 'Bunday mijoz topilmadi' : "Hali mijoz yo'q"} text={cs.length || arch ? undefined : 'Mijozni shu yerda qo\'shing yoki kassada qarzga sotayotganda yozing.'} /></div>
        : <section className="card tm-l">{list.map((c) => <button key={c.id} type="button" className="tm-r cs-r" onClick={() => show(c.id)}><Face c={c} /><span className="mv-n"><b>{c.name}</b><small className="num">{formatPhone(c.phone) || "telefon yo'q"}{all && c.at.length ? `, ${c.at.join(', ')}` : ''}</small></span>
          <span className="cs-n num"><b>{money(c.spent)}</b><small>{c.visits} ta xarid, {ago(c.last)}</small></span>{c.debt > 0 && <span className="tag bad num">qarz {money(c.debt)}</span>}<Icon name="chev" size={18} /></button>)}</section>}
      {open && <Card key={open.id} c={open} arch={arch} onClose={() => show(null)} onEdit={() => setForm(open.id)} onDone={() => { show(null); void load() }} />}
      {form !== null && <ContactForm id={form || undefined} kind="customer" onClose={() => setForm(null)} onSaved={async (c) => { setForm(null); await load(); if (!form) show(c.id) }} />}
    </>
  )
}

function Bonus({ total }: { total: number }) {
  const { shop, role, reload } = useShop(), toast = useToast(), saved = bonusCfg(shop), [bon, setBon] = useState(saved), [busy, setBusy] = useState(false), own = role === 'owner'
  const dirty = bon.on !== saved.on || (bon.on && (bon.base !== saved.base || bon.silver !== saved.silver || bon.gold !== saved.gold))
  async function save() { setBusy(true); try { await api.saveSettings(shop.id, { bonus: bon }); await reload(); toast(bon.on ? 'Bonus dasturi saqlandi' : "Bonus dasturi o'chirildi") } catch (e) { toast(errText(e), 'err') } finally { setBusy(false) } }
  return <section className="bonus-prog">
    <div className="bp-t"><b>Bonus dasturi</b><span>Mijoz har xariddan bonus yig'adi va keyingi safar shu bilan to'laydi. Qarzga olingan qismiga yozilmaydi.{total > 0 ? ` Hozir mijozlarda ${money(total)} so'm bonus bor.` : ''}</span></div>
    <label className="sw"><input type="checkbox" checked={bon.on} disabled={!own} aria-label="Bonus dasturini yoqish" onChange={(e) => setBon({ ...bon, on: e.target.checked })} /><i /></label>
    {bon.on && <div className="bp-lv">{([['base', 'Oddiy', "boshlang'ich"], ['silver', 'Kumush', '1,5 mln dan'], ['gold', 'Oltin', '5 mln dan']] as const).map(([k, n, h]) => <div key={k} className={'lv ' + k}><span className="lv-ic"><Icon name="star" size={16} /></span><div><b>{n}</b><small>{h}</small></div>
      <span className="lv-p num">{own && <button aria-label={n + ': kamaytirish'} onClick={() => setBon({ ...bon, [k]: Math.max(0, bon[k] - 1) })}>−</button>}{bon[k]}%{own && <button aria-label={n + ": ko'paytirish"} onClick={() => setBon({ ...bon, [k]: Math.min(10, bon[k] + 1) })}>+</button>}</span></div>)}</div>}
    {dirty && own && <button className="btn" disabled={busy} onClick={save}>Saqlash</button>}
  </section>
}

type Tab = 'sales' | 'pays' | 'fav' | 'at'
function Card({ c, arch, onClose, onEdit, onDone }: { c: Row; arch: boolean; onClose: () => void; onEdit: () => void; onDone: () => void }) {
  const { shop, all, branches } = useShop(), toast = useToast(), go = useGo(), [d, setD] = useState<CustCard | null>(null), [err, setErr] = useState(''), [tab, setTab] = useState<Tab>('sales'), l = level(c), v2 = v2On(shop) && bonusCfg(shop).on
  const debt = canDo(branches.find((b) => b.shop.id === c.shop), 'debt'), next = l.id === 'base' ? SILVER : l.id === 'silver' ? GOLD : 0
  useEffect(() => { api.net.customer(c.shop, c.id).then(setD).catch((e) => setErr(errText(e))) }, [c.shop, c.id, c.spent, c.debt])
  useEffect(() => { const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h) }, [onClose])
  async function put() {
    if (!arch && !await ask({ title: `${c.name} arxivga olinsinmi?`, text: "Ro'yxatda va kassada chiqmaydi. Xaridlari va to'lovlari saqlanib qoladi, istalgan payt qaytarasiz.", ok: 'Arxivlash' })) return
    try { await api.net.customerArchive(c.shop, c.id, !arch); toast(arch ? 'Mijoz arxivdan qaytdi' : 'Mijoz arxivlandi'); onDone() } catch (e) { toast(errText(e), 'err') }
  }
  const many = (d?.branches.length ?? 0) > 1, TABS: [Tab, string][] = [['sales', 'Xaridlar'], ...(debt ? [['pays', "To'lovlar"] as [Tab, string]] : []), ['fav', "Ko'p oladi"], ...(many ? [['at', 'Filiallar'] as [Tab, string]] : [])]
  // Umumiy ko'rinishda pul olinmaydi: avval mijozning o'z filialiga o'tiladi
  const book = (ic: string, t: string, pay = '') => { const to = `/qarzlar?id=${c.id}${pay}`; return all ? <button onClick={() => go(c.shop, to)}><i><Icon name={ic} /></i>{t}</button> : <Link to={to}><i><Icon name={ic} /></i>{t}</Link> }
  return (
    <div className="overlay dbt-over" onMouseDown={onClose}><aside className="drawer dbt-dr" role="dialog" aria-label={c.name} onMouseDown={(e) => e.stopPropagation()}>
      <div className="dbt-top"><button className="back" onClick={onClose} aria-label="Orqaga"><Icon name="back" size={22} /></button>{!all && <button className="btn ghost" onClick={onEdit}><Icon name="edit" size={18} />Tahrirlash</button>}</div>
      <div className="dbt-who"><Face c={c} size={64} /><div><h2>{c.name}</h2><span className="num">{formatPhone(c.phone) || 'Telefon yozilmagan'}</span>{c.address && <span>{c.address}</span>}</div></div>
      {c.note && <p className="dbt-note">{c.note}</p>}
      <div className="cd-stats num"><span><small>Xaridlar</small><b>{c.visits}</b></span><span><small>Jami xarid</small><b>{money(c.spent)}</b></span><span><small>Oxirgi marta</small><b>{ago(c.last)}</b></span><span><small>Qarzi</small><b className={c.debt > 0 ? 'red' : ''}>{c.debt > 0 ? money(c.debt) : "yo'q"}</b></span></div>
      <div className="dbt-quick">{debt && c.debt > 0 && book('cash', "To'lov olish", '&tolov=1')}{debt && book('handcoin', 'Qarz daftari')}{c.phone && <a href={'tel:+' + phoneDigits(c.phone)}><i><Icon name="phone" /></i>Qo'ng'iroq</a>}{debt && <button onClick={put}><i><Icon name="folder" /></i>{arch ? 'Qaytarish' : 'Arxivlash'}</button>}</div>
      {v2 && <div className="cs-b"><Icon name="star" size={18} /><span><b>{l.name} mijoz, {money(c.bonus)} so'm bonus</b>{next > 0 && <small className="num">Keyingi darajagacha {money(Math.max(0, next - c.spent))} so'm xarid qoldi</small>}</span></div>}
      <nav className="tabs dbt-tabs" aria-label="Bo'limlar">{TABS.map(([k, t]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{t}</button>)}</nav>
      {err ? <div className="banner err"><Icon name="alert" />{err}</div> : !d ? <div className="skel" style={{ height: 160 }} /> : <div className="dbt-body" key={tab}>
        {tab === 'sales' && (d.sales.length ? d.sales.map((s) => <div key={s.id} className={'dbt-row' + (s.returned_at ? ' off' : '')}><div><b>{s.goods || `Chek #${s.number}`}</b><small className="num">#{s.number}, {dateOf(s.created_at)} {timeOf(s.created_at)}, {s.returned_at ? 'qaytarilgan' : PAY_NAME[s.pay_method].toLowerCase()}</small></div><span className="num"><b>{money(s.total)}</b>{s.pay_debt > 0 && !s.returned_at && <small>qarzga {money(s.pay_debt)}</small>}</span></div>) : <Empty icon="cart" title="Hali xarid yo'q" text="Kassada shu mijoz tanlansa, xaridi shu yerda yig'iladi." />)}
        {tab === 'pays' && (d.pays.length ? d.pays.map((p) => <div key={p.id} className="dbt-row"><div><b>{p.kind === 'pay' ? "To'lov" : p.kind === 'refund' ? 'Ortiqcha pul qaytarildi' : "To'lov bekor qilindi"}{p.kind === 'pay' ? (p.method === 'card' ? ', karta' : ', naqd') : ''}</b><small className="num">{dateOf(p.created_at)} {timeOf(p.created_at)}{p.note ? `, ${p.note}` : ''}</small></div><span className="num"><b>{money(Math.abs(p.amount))}</b></span></div>) : <Empty icon="cash" title="Hali qarz to'lovi yo'q" />)}
        {tab === 'fav' && (d.fav.length ? d.fav.map((f) => <div key={f.name + f.unit} className="dbt-row"><div><b>{f.name}</b><small className="num">{f.times} marta, jami {qty(f.qty, f.unit)}</small></div><span className="num"><b>{money(f.total)}</b></span></div>) : <Empty icon="box" title="Hali xarid yo'q" />)}
        {tab === 'at' && d.branches.map((b) => <div key={b.id} className="dbt-row"><div><b>{b.name}</b><small className="num">{b.visits} ta xarid{b.last_at ? `, oxirgisi ${dateOf(b.last_at)}` : ''}</small></div><span className="num"><b>{money(b.spent)}</b>{b.debt > 0 && <small className="red">qarz {money(b.debt)}</small>}</span></div>)}
      </div>}
    </aside></div>
  )
}
