import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, errText } from '../lib/api'
import { formatPhone, initials, phoneDigits, tint } from '../lib/format'
import { useShop } from '../session'
import { ask } from '../components/Ask'
import { Empty } from '../components/Empty'
import { Icon } from '../components/Icon'
import { PageHead } from '../components/PageHead'
import { Sheet } from '../components/Sheet'
import { useToast } from '../components/Toast'
import { Switch } from '../online/bits'
import { canDo, jobName, JOBS, PERMS, type Job, type Perm, type StaffMan } from './types'

type Perms = Partial<Record<Perm, boolean>>
const has = (job: Job | null, perms: Perms, k: Perm) => canDo({ role: 'seller', job, perms }, k)
const on = (m: StaffMan) => m.role === 'owner' || m.branches.some((b) => b.active)

export function Team() {
  const { shop, all, branches, can, user } = useShop(), toast = useToast(), [sp, setSp] = useSearchParams(), tab = sp.get('b') === 'ruxsat' ? 'ruxsat' : 'royxat'
  const [list, setList] = useState<StaffMan[] | null>(null), [err, setErr] = useState(''), [edit, setEdit] = useState<StaffMan | 'new' | null>(null)
  const load = useCallback(() => api.net.staff(shop.id).then((l) => { setList(l); setErr('') }).catch((e) => setErr(errText(e))), [shop.id])
  useEffect(() => { void load() }, [load])
  const l = (list ?? []).filter((m) => all || m.branches.some((b) => b.shop === shop.id)), live = l.filter(on), off = l.filter((m) => !on(m))
  async function stop(m: StaffMan) {
    if (!await ask({ title: `${m.name ?? 'Xodim'} ishdan chiqarilsinmi?`, text: "Endi do'konga kira olmaydi. Uning savdosi va yozuvlari tarixda qoladi, keyin qaytarish mumkin.", ok: 'Ishdan chiqarish', danger: true })) return
    try { await api.net.staffOff(shop.id, m.user_id); toast('Xodimning kirishi yopildi'); setEdit(null); void load() } catch (e) { toast(errText(e), 'err') }
  }
  const row = (m: StaffMan) => { const here = m.branches.find((b) => b.shop === shop.id) ?? m.branches[0], lock = m.role === 'owner' || m.user_id === user.id, act = m.branches.filter((b) => b.active)
    return <button key={m.user_id} type="button" className="tm-r" disabled={lock} onClick={() => setEdit(m)}><span className="cu-av" style={{ background: tint(m.name ?? '?'), color: '#1F2937' }}>{initials(m.name ?? '?')}</span>
      <span className="mv-n"><b>{m.name ?? 'Ismsiz'}{m.user_id === user.id ? ' (siz)' : ''}</b><small className="num">{formatPhone(m.phone)}</small></span>
      <span className="tm-b"><b>{jobName(m.role, here?.job)}</b><small>{m.role === 'owner' ? 'Hamma ruxsat' : act.length ? act.map((b) => b.name).join(', ') : 'Kirishi yopilgan'}</small></span>{!lock && <Icon name="chev" size={18} />}</button> }
  return (
    <>
      <PageHead title="Xodimlar" back="/menyu" sub="Kim qaysi filialda ishlaydi va nimaga ruxsati bor"><button className="btn" onClick={() => setEdit('new')}><Icon name="plus" size={18} />Xodim qo'shish</button></PageHead>
      <nav className="tabs"><button className={tab === 'royxat' ? 'on' : ''} onClick={() => setSp({}, { replace: true })}>Ro'yxat</button><button className={tab === 'ruxsat' ? 'on' : ''} onClick={() => setSp({ b: 'ruxsat' }, { replace: true })}>Ruxsatlar</button></nav>
      {err && <div className="banner err"><Icon name="alert" /><span style={{ flex: 1 }}>{err}</span><button className="btn sec" onClick={() => void load()}>Qayta yuklash</button></div>}
      {tab === 'royxat' ? !list ? !err && <div className="skel" style={{ height: 200 }} /> : <>
        <section className="card tm-l">{live.map(row)}{live.length < 2 && <Empty icon="users" title="Hali xodim yo'q" text="Xodim avval shu saytda o'z telefon raqami bilan ro'yxatdan o'tadi. Keyin siz uning raqamini yozib qo'shasiz." />}</section>
        {off.length > 0 && <section className="card tm-l"><h2 className="tm-h">Ishdan chiqqanlar</h2>{off.map(row)}</section>}
        {can('report') && <Link className="btn ghost" to="/faoliyat"><Icon name="clock" size={18} />Kim nima qilganini ko'rish</Link>}
      </> : <Matrix list={live} onOpen={(m) => m.role !== 'owner' && m.user_id !== user.id && setEdit(m)} />}
      {edit && <Edit m={edit === 'new' ? null : edit} many={branches.length > 1} onStop={stop} onClose={() => setEdit(null)} onDone={() => { setEdit(null); void load() }} />}
    </>
  )
}

/** Lavozimlar nimaga ruxsat berishi va kimda alohida o'zgartirilgani */
function Matrix({ list, onOpen }: { list: StaffMan[]; onOpen: (m: StaffMan) => void }) {
  const own = list.flatMap((m) => { const b = m.branches.find((x) => x.active && Object.keys(x.perms).some((k) => has(x.job, x.perms, k as Perm) !== has(x.job, {}, k as Perm))); return m.role !== 'owner' && b ? [{ m, b }] : [] })
  return <>
    <section className="card tm-m"><div className="scroll-x"><table className="tbl"><thead><tr><th>Ruxsat</th>{JOBS.map(([k, t]) => <th key={k}>{t}</th>)}</tr></thead>
      <tbody>{PERMS.map(([k, t, s]) => <tr key={k}><td><b>{t}</b><small>{s}</small></td>{JOBS.map(([j]) => { const y = has(j, {}, k); return <td key={j} className={y ? 'y' : ''}>{y ? <Icon name="check" size={18} /> : <span aria-hidden>–</span>}<span className="sr">{y ? 'bor' : "yo'q"}</span></td> })}</tr>)}</tbody></table></div></section>
    <p className="muted sh-n">Bu lavozimlarning boshlang'ich ruxsati. Har bir xodimda alohida o'zgartirish mumkin. Ruxsat bazaning o'zida tekshiriladi: yopilgan ma'lumot xodimning qurilmasiga umuman yuborilmaydi.</p>
    {own.length > 0 && <section className="card tm-l"><h2 className="tm-h">Alohida ruxsat berilganlar</h2>{own.map(({ m, b }) => <button key={m.user_id} type="button" className="tm-r" onClick={() => onOpen(m)}><span className="mv-n"><b>{m.name}</b><small>{jobName(m.role, b.job)}. {PERMS.filter(([k]) => has(b.job, b.perms, k) !== has(b.job, {}, k)).map(([k, t]) => (has(b.job, b.perms, k) ? 'qo\'shilgan: ' : 'olingan: ') + t.toLowerCase()).join('; ')}</small></span><Icon name="chev" size={18} /></button>)}</section>}
  </>
}

function Edit({ m, many, onClose, onDone, onStop }: { m: StaffMan | null; many: boolean; onClose: () => void; onDone: () => void; onStop: (m: StaffMan) => void }) {
  const { shop, branches, all } = useShop(), toast = useToast(), mine = branches.filter((b) => canDo(b, 'staff')), act = m?.branches.filter((b) => b.active) ?? []
  const first = act.find((b) => b.shop === shop.id) ?? act[0] ?? m?.branches[0]
  const [phone, setPhone] = useState('+998 '), [job, setJob] = useState<Job>(first?.job ?? 'kassir'), [perms, setPerms] = useState<Perms>(first?.perms ?? {}), [more, setMore] = useState(Object.keys(first?.perms ?? {}).length > 0)
  const [ids, setIds] = useState<string[]>(m ? act.map((b) => b.shop) : many && all ? [] : [shop.id]), [busy, setBusy] = useState(false), lock = useRef(false)
  const mixed = new Set(act.map((b) => b.job + JSON.stringify(b.perms))).size > 1
  const pick = (j: Job) => { setJob(j); setPerms({}) }
  const flip = (k: Perm, v: boolean) => setPerms((p) => { const n = { ...p, [k]: v }; if (v === has(job, {}, k)) delete n[k]; return n })
  async function save() {
    if (lock.current) return
    if (!m && phoneDigits(phone).length !== 12) return toast("Telefon raqam to'liq emas. Masalan: 90 123 45 67", 'err')
    if (!ids.length) return toast('Kamida bitta filialni tanlang', 'err')
    lock.current = true; setBusy(true)
    try { await api.net.staffSave(shop.id, { phone: m?.phone ?? phone, user: m?.user_id ?? null, job, perms, shops: ids }); toast(m ? 'Saqlandi' : "Xodim qo'shildi"); onDone() } catch (e) { toast(errText(e), 'err'); lock.current = false; setBusy(false) }
  }
  return (
    <Sheet wide title={m ? m.name ?? 'Xodim' : "Xodim qo'shish"} sub={m ? formatPhone(m.phone) : undefined} onClose={onClose} onSubmit={() => void save()} foot={<><button type="button" className="btn sec" onClick={onClose}>Bekor</button><button className="btn" disabled={busy}>{busy ? 'Saqlanmoqda…' : m && !act.length ? 'Ishga qaytarish' : 'Saqlash'}</button></>}>
      {!m && <label className="lb">Telefon raqami<input className="fld num" type="tel" inputMode="tel" autoFocus value={phone} onChange={(e) => setPhone(e.target.value)} /><small className="muted">Xodim avval shu raqam bilan saytda ro'yxatdan o'tgan bo'lishi kerak.</small></label>}
      <div className="lb">Lavozimi<div className="br-k tm-j">{JOBS.map(([k, t, s]) => <button type="button" key={k} className={job === k ? 'on' : ''} aria-pressed={job === k} onClick={() => pick(k)}><span><b>{t}</b><small>{s}</small></span></button>)}</div></div>
      {many && <div className="lb">Qaysi filiallarda ishlaydi<div className="seg-chips tm-c">{mine.map((b) => { const y = ids.includes(b.shop.id); return <button type="button" key={b.shop.id} className={'chip' + (y ? ' on' : '')} aria-pressed={y} onClick={() => setIds(y ? ids.filter((x) => x !== b.shop.id) : [...ids, b.shop.id])}>{y && <Icon name="check" size={15} />}{b.shop.name}</button> })}</div></div>}
      {mixed && <div className="banner"><Icon name="alert" />Hozir har filialda ruxsati har xil. Saqlasangiz, tanlangan filiallarning hammasida bir xil bo'ladi.</div>}
      <button type="button" className="btn ghost tm-o" aria-expanded={more} onClick={() => setMore(!more)}><Icon name="shield" size={18} />{more ? 'Ruxsatlarni yopish' : 'Ruxsatlarni alohida sozlash'}</button>
      {more && <div className="tm-p">{PERMS.map(([k, t, s]) => <Switch key={k} t={t} s={s} on={has(job, perms, k)} set={(v) => flip(k, v)} />)}</div>}
      {m && act.length > 0 && <button type="button" className="btn ghost danger-t" onClick={() => onStop(m)}><Icon name="logout" size={18} />Ishdan chiqarish</button>}
    </Sheet>
  )
}
