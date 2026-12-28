import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api, errText } from '../lib/api'
import { dateOf, formatPhone, money, phoneDigits, qty } from '../lib/format'
import { v3On } from '../lib/plan'
import { logoData } from '../lib/photo'
import { useShop } from '../session'
import { ask } from '../components/Ask'
import { DatePick } from '../components/DateField'
import { Empty } from '../components/Empty'
import { Icon } from '../components/Icon'
import { PageHead } from '../components/PageHead'
import { PhotoPicker } from '../components/PhotoPicker'
import { Picker } from '../components/Picker'
import { Sheet } from '../components/Sheet'
import { Thumb } from '../components/Thumb'
import { useToast } from '../components/Toast'
import { wayTo } from '../lib/slippy'
import { Overview, stockText, stockTone } from './Board'
import { BranchMap } from './BranchMap'
import { BranchFace, KIND_IC, useGo } from './Switch'
import { KINDS, type Branch, type BranchData, type BranchKind, type StaffMan, type StockNet } from './types'

const MapPick = lazy(() => import('../shop/MapPick').then((m) => ({ default: m.MapPick })))
type Tab = 'royxat' | 'korsatkich' | 'xarita' | 'qoldiq'
const TABS: [Tab, string][] = [['royxat', "Ro'yxat"], ['korsatkich', "Ko'rsatkichlar"], ['xarita', 'Xarita'], ['qoldiq', 'Qoldiqlar']]

export function Branches() {
  const { shop, role, root, reload } = useShop(), toast = useToast(), [sp, setSp] = useSearchParams(), tab = (sp.get('b') as Tab | null) ?? 'royxat'
  const [d, setD] = useState<{ limit: number; rows: Branch[] } | null>(null), [err, setErr] = useState('')
  const [form, setForm] = useState<{ b: Branch | null; map?: boolean } | null>(null), [open, setOpen] = useState<string | null>(null)
  const load = useCallback(async () => { try { setD(await api.net.branches(shop.id)); setErr('') } catch (e) { setErr(errText(e)) } }, [shop.id])
  useEffect(() => { void load() }, [load])
  const live = (d?.rows ?? []).filter((b) => !b.archived_at), old = (d?.rows ?? []).filter((b) => b.archived_at), sel = d?.rows.find((b) => b.id === open)
  const owner = role === 'owner' || live.some((b) => b.main && b.owner), full = !!d && live.length >= d.limit, v3 = v3On(shop)
  async function saved(id: string | null, msg: string) { setForm(null); toast(msg); await Promise.all([load(), reload()]); if (id) setOpen(id) }
  const start = () => !v3 ? toast("Filial ochish «Tarmoq» versiyasida ishlaydi", 'err') : full ? toast(`Tarifingizda eng ko'pi ${d!.limit} ta filial`, 'err') : setForm({ b: null })
  return (
    <>
      <PageHead title="Filiallar" back="/menyu" sub={d ? `${live.length} ta filial${d.limit < 900 && v3 ? `, ${d.limit} tagacha ochsa bo'ladi` : ''}` : undefined}>
        {owner && <button className="btn" onClick={start}><Icon name="plus" size={18} />Filial qo'shish</button>}
      </PageHead>
      {live.length > 1 && <nav className="tabs br-tabs" aria-label="Bo'limlar">{TABS.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} aria-current={tab === k ? 'page' : undefined} onClick={() => setSp(k === 'royxat' ? {} : { b: k }, { replace: true })}>{l}</button>)}</nav>}
      {err && <div className="banner err"><Icon name="alert" /><span style={{ flex: 1 }}>{err}</span><button className="btn sec" onClick={() => void load()}>Qayta yuklash</button></div>}
      {!d ? !err && <div className="skel" style={{ height: 220 }} />
        : tab === 'korsatkich' ? <Overview onEdit={setOpen} />
          : tab === 'xarita' ? <BranchMap rows={live} onOpen={(b) => setOpen(b.id)} onFix={(b) => setForm({ b, map: true })} />
            : tab === 'qoldiq' ? <StockTab rows={live} />
              : <>
                <div className="br-list card">{live.map((b) => <Row key={b.id} b={b} on={b.id === shop.id} onOpen={() => setOpen(b.id)} />)}</div>
                {live.length === 1 && <section className="card br-first"><Icon name="split" size={30} /><div><h2>Ikkinchi filial ochmoqchimisiz?</h2><p>Har filialning qoldig'i, kassasi, qarzi va xodimi alohida bo'ladi. Tovarlar ro'yxatini bittada nusxalaysiz, tovarni filialdan filialga jo'natasiz va hammasini bitta ekranda ko'rasiz.</p>{!v3 && owner && <Link className="btn" to="/sozlamalar?b=Tarif%20va%20qurilmalar">«Tarmoq» versiyasini ko'rish</Link>}</div></section>}
                {old.length > 0 && <details className="mn-more"><summary><span><b>Arxiv</b><small>{old.length} ta filial, tarixi saqlangan</small></span><Icon name="chev" size={20} /></summary><div className="br-list card">{old.map((b) => <Row key={b.id} b={b} on={false} onOpen={() => setOpen(b.id)} />)}</div></details>}
              </>}
      {sel && <Card b={sel} here={sel.id === shop.id} onClose={() => setOpen(null)} onEdit={(map) => { setOpen(null); setForm({ b: sel, map }) }} onDone={async (m) => { setOpen(null); toast(m); await Promise.all([load(), reload()]) }} many={live.length > 1} />}
      {form && <Form root={root} b={form.b} map={form.map} onClose={() => setForm(null)} onSaved={saved} />}
    </>
  )
}

const Row = ({ b, on, onOpen }: { b: Branch; on: boolean; onOpen: () => void }) => (
  <button type="button" className="br-r" onClick={onOpen}><BranchFace h={b} size={48} /><span className="br-rn"><b>{b.name}{b.main && <em className="tag info">Asosiy filial</em>}{on && <em className="tag ok">Hozir ochiq</em>}</b><small>{[KINDS[b.kind], b.address, b.manager].filter(Boolean).join(', ')}</small></span>{b.archived_at ? <span className="tag bad">Arxivda</span> : b.closed && <span className="tag warn">Vaqtincha yopiq</span>}<Icon name="chev" size={18} /></button>
)

function Card({ b, here, many, onClose, onEdit, onDone }: { b: Branch; here: boolean; many: boolean; onClose: () => void; onEdit: (map?: boolean) => void; onDone: (m: string) => Promise<void> }) {
  const go = useGo(), nav = useNavigate(), toast = useToast(), [why, setWhy] = useState<string | null>(null), [busy, setBusy] = useState(false)
  async function to(s: 'close' | 'open' | 'archive' | 'restore', note?: string) {
    if (busy) return
    if (s === 'archive' && !await ask({ title: `«${b.name}» arxivga olinsinmi?`, text: "Filial ro'yxatdan yo'qoladi va unda savdo qilib bo'lmaydi. Savdolari, qarzlari va hisobotlari o'chmaydi, istalgan payt qaytarasiz.", ok: 'Arxivga olish', danger: true })) return
    setBusy(true)
    try { await api.net.branchState(b.id, s, note ?? null); await onDone({ close: 'Filial vaqtincha yopildi', open: 'Filial ochildi', archive: 'Filial arxivga olindi', restore: 'Filial arxivdan qaytarildi' }[s]) } catch (e) { toast(errText(e), 'err'); setBusy(false) }
  }
  const info: [string, React.ReactNode][] = ([
    ['Turi', KINDS[b.kind]], ["Mas'ul xodim", b.manager], ['Telefon', b.phone && <a href={'tel:+' + phoneDigits(b.phone)}>{formatPhone(b.phone)}</a>], ['Manzil', b.address], ['Ish vaqti', b.hours], ['Ochilgan sana', b.opened_on && dateOf(b.opened_on)],
    ['Holati', b.archived_at ? 'Arxivda' : b.closed ? `Vaqtincha yopiq${b.close_note ? ': ' + b.close_note : ''}` : 'Ochiq'],
  ] as [string, React.ReactNode][]).filter((x) => x[1])
  const acts: [string, string, () => void][] = b.archived_at || !b.mine ? [] : [
    ...(!here ? [['home', "Shu filialga o'tish", () => { onClose(); go(b.id, '/') }] as [string, string, () => void]] : []),
    ...(b.owner ? [['user', 'Xodim biriktirish', () => { go(b.id, '/xodimlar') }] as [string, string, () => void]] : []),
    ...(many ? [['truck', 'Tovar yuborish', () => { onClose(); nav('/otkazma?yangi=' + b.id) }] as [string, string, () => void]] : []),
    ['chart', 'Hisobot', () => { go(b.id, '/hisobot') }],
  ]
  return (
    <Sheet title={b.name} sub={b.main ? 'Asosiy filial' : undefined} onClose={onClose} foot={b.owner ? <button className="btn" onClick={() => onEdit()}><Icon name="edit" size={18} />Tahrirlash</button> : undefined}>
      {b.photo_url && <img className="br-ph" src={b.photo_url} alt={b.name} />}
      {acts.length > 0 && <div className="dbt-quick br-q">{acts.map(([ic, t, f]) => <button key={t} type="button" onClick={f}><i><Icon name={ic} /></i>{t}</button>)}</div>}
      <dl className="br-info">{info.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {b.lat != null && b.lng != null ? <a className="btn sec" href={wayTo({ lat: b.lat, lng: b.lng })} target="_blank" rel="noreferrer"><Icon name="pin" size={18} />Xaritada yo'l ko'rsatish</a> : b.owner && <button type="button" className="btn sec" onClick={() => onEdit(true)}><Icon name="pin" size={18} />Xaritada joyini belgilash</button>}
      {b.owner && (why != null ? <form className="br-why" onSubmit={(e) => { e.preventDefault(); void to('close', why.trim()) }}><label className="lb">Nega yopilyapti? (shart emas)<input className="fld" autoFocus maxLength={200} value={why} placeholder="Masalan: ta'mirlash" onChange={(e) => setWhy(e.target.value)} /></label><div className="row"><button type="button" className="btn sec" onClick={() => setWhy(null)}>Bekor</button><button className="btn danger" disabled={busy}>Vaqtincha yopish</button></div></form>
        : <div className="br-st">{b.archived_at ? <button type="button" className="btn sec" disabled={busy} onClick={() => void to('restore')}><Icon name="undo" size={18} />Arxivdan qaytarish</button> : <>
          {b.closed ? <button type="button" className="btn ok" disabled={busy} onClick={() => void to('open')}><Icon name="check" size={18} />Qayta ochish</button> : <button type="button" className="btn ghost" onClick={() => setWhy('')}><Icon name="lock" size={18} />Vaqtincha yopish</button>}
          {!b.main && <button type="button" className="btn ghost danger-t" disabled={busy} onClick={() => void to('archive')}><Icon name="folder" size={18} />Arxivga olish</button>}</>}</div>)}
    </Sheet>
  )
}

/** Soat har doim 24 soatlik ko'rinishda, qurilma tiliga bog'liq emas */
const HM = /^([01]\d|2[0-3]):[0-5]\d$/
const Hm = ({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) => <input className="fld num" inputMode="numeric" placeholder="09:00" maxLength={5} aria-label={label} aria-invalid={!HM.test(value)} value={value} onFocus={(e) => e.target.select()} onChange={(e) => { const d = e.target.value.replace(/\D/g, '').slice(0, 4); onChange(d.length > 2 ? d.slice(0, 2) + ':' + d.slice(2) : d) }} />
const HOURS = /^(\d\d:\d\d) - (\d\d:\d\d)$/
function Form({ root, b, map, onClose, onSaved }: { root: string; b: Branch | null; map?: boolean; onClose: () => void; onSaved: (id: string | null, msg: string) => Promise<void> }) {
  const { user } = useShop(), toast = useToast(), h = HOURS.exec(b?.hours ?? '')
  const [f, setF] = useState({ name: b?.name ?? '', kind: (b?.kind ?? 'dokon') as BranchKind, photo_url: b?.photo_url ?? null, logo: b?.logo ?? null, phone: b?.phone ?? '', address: b?.address ?? '', lat: b?.lat ?? null, lng: b?.lng ?? null, a: h?.[1] ?? '09:00', z: h?.[2] ?? '21:00', wt: b?.hours === '24 soat' ? 'all' : h ? 'set' : 'none', opened_on: b?.opened_on ?? '', manager_id: b?.manager_id ?? '', copy: true })
  const [men, setMen] = useState<StaffMan[]>([]), [pick, setPick] = useState(!!map), [busy, setBusy] = useState(false), op = useRef(crypto.randomUUID()), logo = useRef<HTMLInputElement>(null)
  const set = (x: Partial<typeof f>) => setF((o) => ({ ...o, ...x }))
  useEffect(() => { api.net.staff(root).then(setMen).catch(() => {}) }, [root])
  // Mas'ul faqat shu filialda ishlaydigan odam bo'ladi. Yangi filialda hozircha faqat ega bor
  const who = men.filter((x) => x.branches.some((y) => y.active && (b ? y.shop === b.id : y.role === 'owner')))
  async function save() {
    if (busy) return
    if (!f.name.trim()) return toast('Filial nomini yozing', 'err')
    if (f.wt === 'set' && !(HM.test(f.a) && HM.test(f.z))) return toast("Ish vaqtini to'liq yozing. Masalan: 09:00", 'err')
    setBusy(true)
    const d: BranchData & { name: string } = { name: f.name.trim(), kind: f.kind, photo_url: f.photo_url, logo: f.logo, phone: f.phone.trim() || null, address: f.address.trim() || null, lat: f.lat, lng: f.lng, hours: f.wt === 'all' ? '24 soat' : f.wt === 'set' ? `${f.a} - ${f.z}` : null, opened_on: f.opened_on || null, manager_id: f.manager_id || null }
    try { if (b) { await api.net.branchSave(b.id, d); await onSaved(null, 'Saqlandi') } else { const id = await api.net.branchAdd(root, { ...d, copy: f.copy }, op.current); await onSaved(id, `${d.name} ochildi`) } } catch (e) { toast(errText(e), 'err'); setBusy(false) }
  }
  if (pick) return <Sheet title="Filial qayerda?" sub="Xaritani surib, belgini filial ustiga keltiring" onClose={() => (map ? onClose() : setPick(false))}><Suspense fallback={<div className="skel" style={{ height: 320 }} />}><MapPick at={f.lat != null && f.lng != null ? { lat: f.lat, lng: f.lng } : null} say={(t) => toast(t, 'err')} onPick={async (p) => {
    if (map && b) { try { await api.net.branchSave(b.id, p); await onSaved(null, 'Joyi saqlandi') } catch (e) { toast(errText(e), 'err') } } else { set(p); setPick(false) } }} /></Suspense></Sheet>
  return (
    <Sheet title={b ? 'Filialni tahrirlash' : 'Yangi filial'} sub={b ? undefined : 'Nomi yetarli, qolganini keyin ham yozasiz'} onClose={onClose} onSubmit={save} foot={<button className="btn big" disabled={busy}>{busy ? 'Saqlanmoqda…' : b ? 'Saqlash' : 'Filial ochish'}</button>}>
      <div className="br-top"><PhotoPicker compact size={84} url={f.photo_url} name={f.name} onChange={(photo_url) => set({ photo_url })} /><label className="lb">Filial nomi<input className="fld" autoFocus={!b} value={f.name} maxLength={80} placeholder="Masalan: Chilonzor filiali" onChange={(e) => set({ name: e.target.value })} /></label></div>
      <fieldset className="br-k"><legend>Turi</legend>{(Object.keys(KINDS) as BranchKind[]).map((k) => <button key={k} type="button" aria-pressed={f.kind === k} className={f.kind === k ? 'on' : ''} onClick={() => set({ kind: k })}><Icon name={KIND_IC[k]} size={20} />{KINDS[k]}</button>)}</fieldset>
      <label className="lb">Manzil<input className="fld" value={f.address} maxLength={200} placeholder="Tuman, ko'cha, mo'ljal" onChange={(e) => set({ address: e.target.value })} /></label>
      <button type="button" className={'btn sec br-geo' + (f.lat != null ? ' set' : '')} onClick={() => setPick(true)}><Icon name={f.lat != null ? 'check' : 'pin'} size={18} />{f.lat != null ? "Xaritada belgilangan, o'zgartirish" : 'Xaritada belgilash'}</button>
      <label className="lb">Telefon<input className="fld num" inputMode="tel" value={f.phone} placeholder="+998" onChange={(e) => set({ phone: e.target.value })} /></label>
      <div className="lb">Ish vaqti<div className="seg-chips">{([['none', "Ko'rsatilmasin"], ['set', 'Soatini yozish'], ['all', '24 soat']] as const).map(([k, l]) => <button key={k} type="button" className={'chip' + (f.wt === k ? ' on' : '')} aria-pressed={f.wt === k} onClick={() => set({ wt: k })}>{l}</button>)}</div>{f.wt === 'set' && <div className="br-hr"><Hm label="Ochilish vaqti" value={f.a} onChange={(a) => set({ a })} /><span>dan</span><Hm label="Yopilish vaqti" value={f.z} onChange={(z) => set({ z })} /><span>gacha</span></div>}</div>
      <div className="lb">Mas'ul xodim<Picker value={f.manager_id} title="Mas'ul xodim" ariaLabel="Mas'ul xodim" onChange={(v) => set({ manager_id: v })} options={[{ value: '', label: 'Tanlanmagan' }, ...who.map((x) => ({ value: x.user_id, label: (x.name ?? formatPhone(x.phone)) + (x.user_id === user.id ? ' (siz)' : '') }))]} /></div>
      <div className="lb">Ochilgan sana<DatePick label="Ochilgan sana" empty value={f.opened_on} onChange={(v) => set({ opened_on: v })} /></div>
      <div className="lb">Logotip<div className="lg-r">{f.logo && <img src={f.logo} alt="" />}<button type="button" className="btn sec" onClick={() => logo.current?.click()}><Icon name="image" size={18} />{f.logo ? 'Almashtirish' : 'Rasm tanlash'}</button>{f.logo && <button type="button" className="qb" aria-label="Logotipni olib tashlash" onClick={() => set({ logo: null })}><Icon name="trash" size={16} /></button>}<input ref={logo} type="file" accept="image/*" hidden onChange={async (e) => { const x = e.target.files?.[0]; e.target.value = ''; if (x) try { set({ logo: await logoData(x) }) } catch { toast("Bu rasmni ochib bo'lmadi. JPG yoki PNG tanlang.", 'err') } }} /></div></div>
      {!b && <label className="br-copy"><input type="checkbox" checked={f.copy} onChange={(e) => set({ copy: e.target.checked })} /><span><b>Asosiy filial tovarlari ro'yxatini nusxalash</b><small>Nomi, rasmi, kodi va narxi o'tadi. Qoldiq 0 dan boshlanadi</small></span></label>}
    </Sheet>
  )
}

function StockTab({ rows }: { rows: Branch[] }) {
  const { shop, can } = useShop(), toast = useToast(), nav = useNavigate(), [d, setD] = useState<StockNet[] | null>(null), [q, setQ] = useState(''), [f, setF] = useState<'all' | 'gap' | 'low'>('all'), [n, setN] = useState(60), [copy, setCopy] = useState(false)
  const load = useCallback(() => { api.net.stock(shop.id).then(setD).catch((e) => { setD([]); toast(errText(e), 'err') }) }, [shop.id, toast])
  useEffect(load, [load])
  const s = q.trim().toLowerCase(), mine = rows.filter((b) => b.mine)
  const gap = (x: StockNet) => x.total > 0 && mine.some((b) => (x.rows.find((r) => r.shop === b.id)?.stock ?? 0) <= 0), low = (x: StockNet) => x.rows.some((r) => r.stock <= r.min)
  const l = (d ?? []).filter((x) => (!s || x.name.toLowerCase().includes(s) || x.barcode === s) && (f === 'all' || (f === 'gap' ? gap(x) : low(x))))
  return <>
    <div className="toolbar"><span className="search grow"><Icon name="search" /><input className="fld" placeholder="Tovar nomi yoki shtrix-kodi" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Tovar qidirish" /></span>
      <div className="seg-chips">{([['all', 'Hammasi', () => true], ['gap', 'Bir filialda bor, boshqasida yo\'q', gap], ['low', 'Kam qolgan', low]] as [typeof f, string, (x: StockNet) => boolean][]).map(([k, t, fn]) => <button key={k} className={'chip' + (f === k ? ' on' : '')} aria-pressed={f === k} onClick={() => setF(k)}>{t} <span className="num">{(d ?? []).filter(fn).length}</span></button>)}</div>
      {can('stock') && mine.length > 1 && <button className="btn sec" onClick={() => setCopy(true)}><Icon name="copy" size={18} />Ro'yxatni nusxalash</button>}</div>
    {!d ? <div className="skel" style={{ height: 300 }} /> : !l.length ? <div className="card"><Empty icon="box" title={d.length ? 'Topilmadi' : "Tovar yo'q"} /></div> : <div className="card br-sk">
      {l.slice(0, n).map((x) => <div key={x.key}><Thumb p={{ name: x.name, photo_url: x.photo }} size={42} /><span className="br-rn"><b>{x.name}</b><small className="num">Jami {qty(x.total, x.unit)}{x.way > 0 ? `, yo'lda ${qty(x.way, x.unit)}` : ''}</small></span>
        <ul>{mine.map((b) => { const r = x.rows.find((y) => y.shop === b.id); return <li key={b.id} className={r ? stockTone(r) : 'none'}><small>{b.name}</small><b className="num">{r ? stockText(r.stock, x.unit) : "ro'yxatda yo'q"}</b>{r && <small className="num">{money(r.sell)}</small>}</li> })}</ul>
        {can('transfer') && x.total > 0 && gap(x) && <button className="btn sec" onClick={() => { const from = x.rows.reduce((a, r) => (r.stock > a.stock ? r : a)); nav(`/otkazma?yangi=${mine.find((b) => (x.rows.find((r) => r.shop === b.id)?.stock ?? 0) <= 0)?.id}&dan=${from.shop}&tovar=${from.id}`) }}><Icon name="truck" size={18} />Jo'natish</button>}</div>)}
      {l.length > n && <button className="al-more" onClick={() => setN(n + 100)}>Yana {l.length - n} ta tovar</button>}</div>}
    {copy && <CopySheet rows={mine} onClose={() => setCopy(false)} onDone={(k) => { setCopy(false); toast(k ? `${k} ta tovar qo'shildi` : "Hamma tovar allaqachon bor"); load() }} />}
  </>
}
function CopySheet({ rows, onClose, onDone }: { rows: Branch[]; onClose: () => void; onDone: (n: number) => void }) {
  const toast = useToast(), [a, setA] = useState(rows[0].id), [b, setB] = useState(rows[1].id), [busy, setBusy] = useState(false), o = rows.map((x) => ({ value: x.id, label: x.name }))
  async function go() { if (busy || a === b) return; setBusy(true); try { onDone(await api.net.copyCatalog(a, b, null)) } catch (e) { toast(errText(e), 'err'); setBusy(false) } }
  return <Sheet title="Tovarlar ro'yxatini nusxalash" sub="Nomi, rasmi, kodi va narxi o'tadi. Qoldiq ko'chmaydi" onClose={onClose} onSubmit={go} foot={<button className="btn big" disabled={busy || a === b}>{busy ? 'Nusxalanmoqda…' : 'Nusxalash'}</button>}>
    <div className="lb">Qaysi filialdan<Picker value={a} title="Qaysi filialdan" onChange={setA} options={o} /></div><div className="lb">Qaysi filialga<Picker value={b} title="Qaysi filialga" onChange={setB} options={o} /></div>
    {a === b && <div className="banner err"><Icon name="alert" />Ikki xil filial tanlang.</div>}
    <p className="muted sh-t">Boshqa filialda allaqachon bor tovarga tegilmaydi.</p></Sheet>
}
